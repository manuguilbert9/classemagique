'use client';

import Link from 'next/link';
import { useContext, useEffect, useState, type ReactNode } from 'react';
import { usePeriod } from '@/context/period-context';
import { UserContext } from '@/context/user-context';
import { canOpen, p3Homework } from '@/lib/p3-selection';
import { getHomeworkForStudent } from '@/services/homework';
import { PageLoading } from '@/components/layout/states';

export function PeriodGate({ children, slug = '', homeworkDate }: {
  children: ReactNode;
  slug?: string;
  homeworkDate?: string | null;
}) {
  const period = usePeriod();
  const { student } = useContext(UserContext);
  const allowed = canOpen(period, slug, homeworkDate);
  const [verified, setVerified] = useState<{key: string; ok: boolean}>();
  const id = student?.id;
  const group = student?.groupId;
  const check = !!period && allowed && !!homeworkDate && !!id;
  const key = JSON.stringify([id, group, slug, homeworkDate, period]);

  useEffect(() => {
    if (!check || !period || !id) return;
    let cancelled = false;
    getHomeworkForStudent(id, group).then(items => {
      const ok = p3Homework(items, period).some(item =>
        item.date === homeworkDate && [item.assignment.francais, item.assignment.maths].includes(slug));
      if (!cancelled) setVerified({key, ok});
    }).catch(() => { if (!cancelled) setVerified({key, ok: false}); });
    return () => { cancelled = true; };
  }, [check, key, period, id, group, slug, homeworkDate]);

  if (period === undefined || (check && verified?.key !== key)) {
    return <PageLoading>Je vérifie ton activité…</PageLoading>;
  }
  if (period && (!student || !allowed || (check && !verified?.ok))) {
    const homework = homeworkDate !== undefined;
    return <main className="mx-auto max-w-xl space-y-6 p-8 text-center">
      <h1 className="font-headline text-3xl">{student ? 'Cette activité est fermée.' : 'Connecte-toi pour voir tes activités.'}</h1>
      <Link className="inline-block rounded-xl bg-primary px-6 py-4 font-bold text-primary-foreground"
        href={!student ? '/' : homework ? '/devoirs' : '/en-classe'}>
        {!student ? 'Accueil' : homework ? 'Mes devoirs' : 'Mes activités'}
      </Link>
    </main>;
  }
  return <div key={key} className="contents">{children}</div>;
}
