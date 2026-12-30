'use client';

import { skills } from '@/lib/skills';
import { getProgressiveExercise } from '@/lib/progressive-exercises';
import { p3Slugs, type P3Selection } from '@/lib/p3-selection';
import { ExerciseCard } from './exercise-card';
import { NotebookToolCard } from './notebook-tool-card';

const descriptions: Record<string, string> = {
  'reperer-nom': 'Choisis le nom.',
  'mental-calculation': 'Écris le résultat du calcul.',
  'place-value-table': 'Place chaque chiffre dans sa colonne.',
  'coded-path': 'Conduis le pion au drapeau.',
  'change-making': 'Complète le prix pour retrouver la somme donnée.',
  'composition-somme': 'Prépare la somme demandée.',
  'referent-pronom': 'Retrouve de qui on parle.',
};

export function PeriodActivities({ selection, today, completed }: {
  selection: P3Selection;
  today: string[];
  completed: Set<string>;
}) {
  const allowed = p3Slugs(selection);
  const items = skills.filter(skill => allowed.includes(skill.slug));
  const groups = [
    { title: 'Aujourd’hui', items: items.filter(item => !item.isTool && today.includes(item.slug)) },
    { title: 'Français', items: items.filter(item => !item.isTool && !today.includes(item.slug) && !isMaths(item.category)) },
    { title: 'Mathématiques', items: items.filter(item => !item.isTool && !today.includes(item.slug) && isMaths(item.category)) },
  ];
  if (!items.length) return <div role="status" className="rounded-2xl bg-card p-6 text-center">
    <h2 className="font-headline text-2xl">Tes activités ne sont pas encore disponibles.</h2>
    <p className="mt-2">Demande à ton enseignant de vérifier ta sélection.</p>
  </div>;

  return <>
    {groups.filter(group => group.items.length > 0).map(group => (
      <section key={group.title}>
        <h2 className="mb-3 font-headline text-2xl font-bold">{group.title}</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {group.items.map(skill => (
            <ExerciseCard key={skill.slug} skill={{ ...skill,
              description: descriptions[skill.slug] ?? getProgressiveExercise(skill.slug)?.description ?? '',
            }} done={completed.has(skill.slug)} hideLevel />
          ))}
        </div>
      </section>
    ))}
    {items.filter(skill => skill.isTool).map(tool => <NotebookToolCard key={tool.slug} skill={tool} />)}
  </>;
}

function isMaths(category: string) {
  return ['Nombres et calcul', 'Grandeurs et mesures', 'Espace et géométrie', 'Problèmes'].includes(category);
}
