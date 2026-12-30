import { z } from 'zod';

// Aucune liste nominative dans le dépôt. Seules les modalités prévues pour
// cette période peuvent figurer dans le fichier de configuration privé.
export const P3_START = '2027-01-04';
export const P3_END = '2027-02-19';
export function inP3(date: string) {
  if (date < P3_START || date > P3_END || !/^\d{4}-\d\d-\d\d$/.test(date)) return false;
  const parsed = new Date(date);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

const standard = z.enum([
  'writing-notebook', 'deux-actions', 'phrase-image', 'comparer-collections',
  'detective-phrase', 'preuves-texte', 'accord-reparer', 'chronologie-coherente',
]);
const settings = z.object({
  activities: z.array(standard),
  noun: z.enum(['la', 'groupes']).optional(),
  pronoun: z.enum(['il', 'elle', 'personnages']).optional(),
  places: z.enum(['dizaines', 'vers-80', 'centaines', 'zeros']).optional(),
  sums: z.enum(['bande', 'dix', 'dix-70', 'passage-centaine', 'rangs', 'petits-ajouts']).optional(),
  operation: z.enum(['petits', 'dizaine']).optional(),
  change: z.enum(['complement', 'achats', 'mixte']).optional(),
  money: z.enum(['euros', 'vingt-centimes', 'cent-centimes', 'prix']).optional(),
  path: z.enum(['un', 'progressif', 'deux', 'trois', 'trois-quatre', 'quatre']).optional(),
}).strict();
export type P3Selection = z.infer<typeof settings>;
export const EMPTY_SELECTION: P3Selection = { activities: [] };
const config = z.object({
  teacher: z.string().min(1),
  sessionKey: z.string().min(32),
  rows: z.array(z.object({ id: z.string().min(1), selection: settings }).strict()).min(1),
}).strict().refine(c => new Set([c.teacher, ...c.rows.map(r => r.id)]).size === c.rows.length + 1);

export type P3Config = z.infer<typeof config>;
export function parseP3Config(raw: string | undefined): P3Config | null {
  if (!raw) return null;
  try {
    return config.parse(JSON.parse(raw));
  } catch {
    // Ne jamais écrire dans les journaux la configuration ou son contenu.
    return null;
  }
}

// Correspondance par identifiant exact. Aucune déduction à partir du groupe,
// des anciens niveaux, du prénom ou des résultats.
export function resolveP3(c: P3Config | null, id: string): P3Selection | null {
  if (c && id === c.teacher) return null;
  return c?.rows.find(row => row.id === id)?.selection ?? EMPTY_SELECTION;
}

export function p3Slugs(p: P3Selection): string[] {
  const result = new Set<string>(p.activities);
  if (p.noun) result.add('reperer-nom');
  if (p.pronoun) result.add('referent-pronom');
  if (p.places) result.add('place-value-table');
  if (p.sums) result.add('mental-calculation');
  if (p.operation) result.add('choisir-operation');
  if (p.change) result.add('change-making');
  if (p.money) result.add('composition-somme');
  if (p.path) result.add('coded-path');
  return [...result];
}

export type PeriodAccess = P3Selection | null | undefined;
export function canOpen(access: PeriodAccess, slug: string, homeworkDate?: string | null) {
  if (access === null) return true; // compte enseignant authentifié
  if (!access || !p3Slugs(access).includes(slug)) return false;
  return homeworkDate === undefined ||
    (slug !== 'writing-notebook' && !!homeworkDate && inP3(homeworkDate));
}

type DatedAssignment = {
  date: string;
  assignment: { francais: string | null; maths: string | null; plan?: import('./homework-plan').HomeworkPlan | null };
};

// Les anciens plans, les dictées Dyna-Mots et les consignes libres ne
// constituent pas une affectation P3. Ne rien modifier dans les archives.
export function p3Homework(items: DatedAssignment[], p: P3Selection): DatedAssignment[] {
  return items.flatMap(({ date, assignment }) => {
    if (!inP3(date) || assignment.plan) return [];
    const keep = (slug: string | null) => slug && canOpen(p, slug, date) ? slug : null;
    const francais = keep(assignment.francais);
    const maths = keep(assignment.maths);
    return francais || maths ? [{ date, assignment: { francais, maths } }] : [];
  });
}
