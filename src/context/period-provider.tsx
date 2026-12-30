'use client';

import { useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { UserContext } from './user-context';
import { EMPTY_SELECTION, type PeriodAccess } from '@/lib/p3-selection';
import { currentPeriodSelection } from '@/services/p3';
import { parisDate } from '@/lib/homework-period';

import { PeriodContext } from './period-context';

export function PeriodProvider({ children }: { children: ReactNode }) {
  const { student, isLoading, setStudent } = useContext(UserContext);
  const pathname = usePathname();
  const [day, setDay] = useState('');
  const [attempt, setAttempt] = useState(0);
  const id = student?.id ?? null;
  const teacherArea = pathname.startsWith('/teacher/');
  const key = JSON.stringify([day, id, student?.name, attempt, teacherArea]);
  const [resolved, setResolved] = useState<{ key: string; access: PeriodAccess | 'reconnect' }>();

  useEffect(() => {
    const refresh = () => setDay(parisDate());
    refresh();
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  useEffect(() => {
    if (!day || isLoading) return;
    let cancelled = false;
    let retry: number | undefined;
    currentPeriodSelection(id)
      .then((access) => {
        if (!cancelled) setResolved({ key, access });
      })
      .catch(() => {
        if (cancelled) return;
        setResolved({ key, access: EMPTY_SELECTION });
        retry = window.setTimeout(() => setAttempt((n) => n + 1), 30000);
      });
    return () => {
      cancelled = true;
      window.clearTimeout(retry);
    };
  }, [day, id, isLoading, key]);

  // Si une autre fenêtre a changé de compte, ne pas continuer à montrer
  // la classe avec une ancienne autorisation après le retour sur cet onglet.
  useEffect(() => {
    if (!teacherArea || !id || isLoading || !day) return;
    let active = true;
    const recheck = () => {
      if (document.visibilityState !== 'visible') return;
      currentPeriodSelection(id)
        .then((access) => {
          if (active) setResolved({ key, access });
        })
        .catch(() => {
          if (active) setResolved({ key, access: EMPTY_SELECTION });
        });
    };
    const resume = (e: PageTransitionEvent) => {
      if (e.persisted) recheck();
    };
    window.addEventListener('pageshow', resume);
    document.addEventListener('visibilitychange', recheck);
    return () => {
      active = false;
      window.removeEventListener('pageshow', resume);
      document.removeEventListener('visibilitychange', recheck);
    };
  }, [teacherArea, day, id, key, isLoading]);

  // Aucune image du catalogue précédent pendant le changement de compte.
  const access = !isLoading && resolved?.key === key ? resolved.access : undefined;
  // L’URL ne donne aucun droit. Seule la session vérifiée du professeur vaut null.
  if (teacherArea && access === 'reconnect') {
    return <PeriodContext.Provider value={EMPTY_SELECTION}>{children}</PeriodContext.Provider>;
  }
  if (access === 'reconnect') {
    return (
      <main className="mx-auto max-w-xl space-y-5 p-8 text-center">
        <h1 className="font-headline text-3xl">Reconnecte-toi pour retrouver tes activités.</h1>
        <a
          href="/"
          className="inline-block rounded-xl bg-primary px-6 py-4 font-bold text-primary-foreground"
          onClick={() => setStudent(null)}
        >
          Revenir à la connexion
        </a>
      </main>
    );
  }
  return <PeriodContext.Provider value={access}>{children}</PeriodContext.Provider>;
}
