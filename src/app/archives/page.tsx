'use client';

import Link from 'next/link';
import { useContext, useState } from 'react';
import { Archive, ArrowLeft, School } from 'lucide-react';
import { skills } from '@/lib/skills';
import { usePeriod } from '@/context/period-context';
import { UserContext } from '@/context/user-context';
import { PageShell } from '@/components/layout/section';
import { PageBanner, PillLink } from '@/components/layout/page-banner';
import { PageLoading, NotConnected } from '@/components/layout/states';

const catalog = skills.filter((s) => !s.isTool);
const key = (s: string) =>
  s
    .toLocaleLowerCase('fr-FR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

export default function Archives() {
  const period = usePeriod();
  const { student, isLoading } = useContext(UserContext);
  const [query, setQuery] = useState('');
  if (isLoading || period === undefined) return <PageLoading />;
  if (!student)
    return (
      <NotConnected>Utilise le compte enseignant de la classe pour consulter les archives.</NotConnected>
    );
  if (period !== null)
    return (
      <main className="p-8 text-center space-y-4">
        <h1 className="text-xl">Les archives sont réservées à l’enseignant.</h1>
        <Link
          href="/en-classe"
          className="inline-block rounded-xl bg-primary px-6 py-3 text-primary-foreground"
        >
          Mes entraînements
        </Link>
      </main>
    );
  const items = catalog.filter((s) =>
    key([s.name, s.category, s.description].join(' ')).includes(key(query.trim()))
  );
  return (
    <PageShell>
      <PageBanner
        title="Archives des exercices"
        icon={<Archive />}
        subtitle={catalog.length + ' exercices conservés pour consultation.'}
        actions={
          <>
            <PillLink icon={ArrowLeft} href="/teacher/dashboard#archives">
              Espace enseignant
            </PillLink>
            <PillLink icon={School} href="/en-classe">
              Ateliers P3
            </PillLink>
          </>
        }
      />
      <label className="block font-bold">
        Rechercher un ancien exercice
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="my-2 block w-full max-w-xl rounded-xl border p-3 font-normal"
        />
      </label>
      <p role="status">
        {items.length} sur {catalog.length} ·{' '}
        <Link className="underline" href="/story-box">
          Boîte à histoires
        </Link>
      </p>
      <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {items.map((s) => (
          <li key={s.slug}>
            <Link
              prefetch={false}
              href={'/exercise/' + s.slug}
              className="block h-full rounded-2xl border bg-card p-5 hover:border-primary"
            >
              <small>{s.category}</small>
              <h2 className="text-xl font-bold">{s.name}</h2>
              <p>{s.description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </PageShell>
  );
}
