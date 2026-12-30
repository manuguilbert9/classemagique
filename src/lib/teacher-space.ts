import { currentWeek, type WeekInfo } from './p3-training';
import { P3_DATES, labelDate, type CheckRow, type LessonPart } from './p3-homework';

export type TeacherView =
  | 'accueil'
  | 'entrainements'
  | 'devoirs'
  | 'classe'
  | 'groupes'
  | 'cahiers'
  | 'archives'
  | 'resultats'
  | 'anciens-devoirs'
  | 'grille'
  | 'reglages';
export const views: Record<TeacherView, { title: string; back: TeacherView }> = {
  accueil: { title: 'Ma classe', back: 'accueil' },
  entrainements: { title: 'Préparer la séance', back: 'accueil' },
  devoirs: { title: 'Devoirs', back: 'accueil' },
  classe: { title: 'Élèves et groupes', back: 'accueil' },
  groupes: { title: 'Groupes', back: 'classe' },
  cahiers: { title: 'Cahiers d’écriture', back: 'accueil' },
  archives: { title: 'Archives', back: 'accueil' },
  resultats: { title: 'Résultats et bilans', back: 'archives' },
  'anciens-devoirs': { title: 'Anciens devoirs', back: 'archives' },
  grille: { title: 'Ancienne grille', back: 'archives' },
  reglages: { title: 'Réglages', back: 'accueil' },
};
export function teacherView(hash: string): TeacherView {
  const name = hash.replace(/^#/, '');
  return Object.hasOwn(views, name) ? (name as TeacherView) : 'accueil';
}

export function lessonWeek(day: string) {
  return currentWeek(day) ?? (day < '2027-01-04' ? 15 : 21);
}
export function dueDate(day: string) {
  return (P3_DATES.find((x) => x.date >= day) ?? P3_DATES[P3_DATES.length - 1]).date;
}

export function initialCapital(s: string) {
  return s.slice(0, 1).toLocaleUpperCase('fr-FR') + s.slice(1);
}
export const dueOptions = P3_DATES.map((d) => ({
  value: d.date,
  label: initialCapital(labelDate(d.date)),
}));
export function weeksForSelect(weeks: WeekInfo[]) {
  return weeks.map((w) => ({ value: String(w.week), label: 'S' + w.week + ' · ' + w.dates }));
}
export function weekRange(week: number) {
  const day = (offset: number) =>
    new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' })
      .format(new Date(Date.UTC(2027, 0, 4 + (week - 15) * 7 + offset)))
      .replace(/^1 /, '1er ');
  const start = day(0),
    end = day(4);
  return (start.split(' ')[1] === end.split(' ')[1] ? start.split(' ')[0] : start) + ' au ' + end;
}

export const partNames: Record<LessonPart, string> = {
  reading: 'Lecture',
  words: 'Mots',
  maths: 'Maths',
};
export const modes = { paper: 'Sur feuille', choice: 'Feuille ou écran', screen: 'Sur écran' };
export function sharedStatus(row: CheckRow) {
  if (row.paper) return 'Fait sur feuille';
  if (row.mode === 'paper') return 'Sur feuille';
  if (row.mode === 'choice' && Object.values(row.resume).every((s) => s === '—'))
    return 'Feuille ou écran';
  return null;
}
export function namesMatch(s: string, query: string) {
  const key = (value: string) =>
    value
      .trim()
      .toLocaleLowerCase('fr-FR')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  return key(s).includes(key(query));
}
