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
  const key = JSON.stringify([day, id, student?.name, attempt]);
  const [resolved, setResolved] = useState<{key: string; access: PeriodAccess | 'reconnect'}>();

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
    currentPeriodSelection(id).then(access => {
      if (!cancelled) setResolved({ key, access });
    }).catch(() => {
      if (cancelled) return;
      setResolved({ key, access: EMPTY_SELECTION });
      retry = window.setTimeout(() => setAttempt(n => n + 1), 30000);
    });
    return () => { cancelled = true; window.clearTimeout(retry); };
  }, [day, id, isLoading, key]);

  // Aucune image du catalogue précédent pendant le changement de compte.
  const access = !isLoading && resolved?.key === key ? resolved.access : undefined;
  if (pathname.startsWith('/teacher/')) return <PeriodContext.Provider value={null}>{children}</PeriodContext.Provider>;
  if (access === 'reconnect') {
    return <main className="mx-auto max-w-xl space-y-5 p-8 text-center">
      <h1 className="font-headline text-3xl">Reconnecte-toi pour retrouver tes activités.</h1>
      <a href="/" className="inline-block rounded-xl bg-primary px-6 py-4 font-bold text-primary-foreground"
        onClick={() => setStudent(null)}>Revenir à la connexion</a>
    </main>;
  }
  return <PeriodContext.Provider value={access}>{children}</PeriodContext.Provider>;
}
