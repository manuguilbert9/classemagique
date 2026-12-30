'use client';
import { lazy } from 'react';
import Link from 'next/link';
import { BookOpenText, ChartColumn, CalendarDays, Table2, ChevronRight } from 'lucide-react';
import { useRecords } from './records';
import { Load } from './common';

const Results = lazy(() =>
  import('../results-manager').then((m) => ({ default: m.ResultsManager }))
);
const Older = lazy(() =>
  import('../homework-manager').then((m) => ({ default: m.HomeworkManager }))
);
const Grid = lazy(() => import('../grille-de-classe').then((m) => ({ default: m.GrilleDeClasse })));

function PastResults() {
  const state = useRecords('resultats');
  return (
    <Load {...state}>
      {({ students, scores, homeworkResults, writingEntries, writingFsNodes }) => (
        <Results
          students={students}
          allScores={scores}
          allHomeworkResults={homeworkResults}
          allWritingEntries={writingEntries}
          allWritingFsNodes={writingFsNodes}
        />
      )}
    </Load>
  );
}
function OldWork({ grid }: { grid: boolean }) {
  const state = useRecords('devoirs');
  return (
    <Load {...state}>
      {({ students, groups, homework, homeworkResults }) => {
        const props = {
          students,
          groups,
          allHomework: homework,
          allHomeworkResults: homeworkResults,
        };
        // Les abonnements actualisent déjà la liste après chaque écriture.
        return grid ? <Grid {...props} onDataRefresh={() => {}} /> : <Older {...props} />;
      }}
    </Load>
  );
}

export default function Archive({
  view,
}: {
  view: 'archives' | 'resultats' | 'anciens-devoirs' | 'grille';
}) {
  if (view === 'archives')
    return (
      <nav className="tc-stack" aria-label="Ouvrir une archive">
        <Link href="/archives" className="tc-tile" prefetch={false}>
          <BookOpenText aria-hidden />
          <span>Exercices archivés</span>
          <ChevronRight size={19} aria-hidden />
        </Link>
        <a href="#resultats" className="tc-tile">
          <ChartColumn aria-hidden />
          <span>Résultats et bilans</span>
          <ChevronRight size={19} aria-hidden />
        </a>
        <a href="#anciens-devoirs" className="tc-tile">
          <CalendarDays aria-hidden />
          <span>Anciens devoirs</span>
          <ChevronRight size={19} aria-hidden />
        </a>
        <a href="#grille" className="tc-tile">
          <Table2 aria-hidden />
          <span>Ancienne grille</span>
          <ChevronRight size={19} aria-hidden />
        </a>
      </nav>
    );
  return (
    <>
      <p className="tc-footnote tc-old-label">
        Ces archives concernent les anciens exercices. <a href="#accueil">Revenir à la période 3</a>
      </p>
      <div className="tc-legacy">
        {view === 'resultats' ? <PastResults /> : <OldWork grid={view === 'grille'} />}
      </div>
    </>
  );
}
