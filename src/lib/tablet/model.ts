import type { Classroom } from '@/lib/p3-training';
import type { Student } from '@/services/students';
import { inP3, canOpen, type P3Selection } from '@/lib/p3-selection';
import { parisDate } from '@/lib/homework-period';
import { getProgressiveExercise } from '@/lib/progressive-exercises';
import { getSkillBySlug } from '@/lib/skills';

export const PROTOCOL = 1;
export const PROFILE_KEY = 'classemagique.tablette.v1';
export type TabletStudent = Pick<Student, 'id' | 'name' | 'nuggets' | 'hasCustomSchedule' |
  'levels' | 'misEnAvant' | 'misEnAvantUpdatedAt' | 'misEnAvantSource'>;
export type Snapshot = {
  protocol: number;
  received: number;
  expires: number;
  day: string;
  student: TabletStudent;
  period: P3Selection | null;
  completed: string[];
  training: 'outside' | 'unknown' | Classroom[];
};

// Une liste positive. Aucun code, portrait, dossier de suivi, destinataire de message
// ou renseignement sur un autre compte ne fait partie de la synchronisation.
export function schoolProfile(student: Student, featured: string[], period: Snapshot['period']): TabletStudent {
  const relevant = (slug: string) => !!getSkillBySlug(slug) && canOpen(period, slug);
  return {
    id: student.id, name: student.name, nuggets: student.nuggets || 0,
    hasCustomSchedule: !!student.hasCustomSchedule,
    levels: Object.fromEntries(Object.entries(student.levels ?? {}).filter(([slug]) => relevant(slug))),
    misEnAvant: featured.filter(relevant),
    misEnAvantUpdatedAt: student.misEnAvantUpdatedAt,
    misEnAvantSource: student.misEnAvantSource,
  };
}

export function validSnapshot(s: Snapshot | null, id: string | null, now: number): s is Snapshot {
  return !!s && s.protocol === PROTOCOL && !!id && s.student?.id === id && !!s.student.name
    && Array.isArray(s.student.misEnAvant) && Array.isArray(s.completed)
    && s.received <= now + 300000 && now < s.expires && s.expires <= s.received + 7 * 86400000
    && s.day === parisDate(new Date(s.received))
    && inP3(parisDate(new Date(now))) === (s.period !== null)
    && (s.period === null ? s.training === 'outside' :
      s.period?.activities?.length === 0 && (s.training === 'unknown' ||
        (Array.isArray(s.training) && s.training.length > 0 && s.training.length <= 7 &&
          s.training.every((w,i) => w?.lesson?.week === i+15 && Array.isArray(w.lesson.activities)
            && !('goals' in w || 'roster' in w || 'hidden' in w || 'preview' in w)
            && !w.lesson.activities.some(a => a.reserve)
            && Date.parse(s.day) >= Date.UTC(2027,0,4+7*i)))));
}

// Ne jamais étendre la sélection d'une période avec la liste de la précédente.
export function readSnapshot(device: string, id: string | null) {
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
    if (!device || saved?.device !== device || (id && saved.snapshot?.student?.id !== id)) return null;
    const value: Snapshot = saved.snapshot;
    return validSnapshot(value, id || value?.student?.id, Date.now()) ? value : null;
  } catch { return null; }
}

export function saveSnapshot(device: string, snapshot: Snapshot) {
  try {
    const json = JSON.stringify({device, snapshot});
    localStorage.setItem(PROFILE_KEY, json);
    return localStorage.getItem(PROFILE_KEY) === json;
  } catch { return false; }
}

export function runsInClassroom(slug: string, period: Snapshot['period']) {
  if (!getSkillBySlug(slug) || !canOpen(period, slug)) return false;
  return !!getProgressiveExercise(slug) || slug === 'keyboard-copy' ||
    (!!period && ['coded-path','mental-calculation','place-value-table','composition-somme','reperer-nom'].includes(slug));
}

export function doneToday(s: Snapshot, sessionDays: {skill: string; completedAt?: number}[]) {
  const day = parisDate();
  const result = new Set(s.day === day ? s.completed : []);
  for (const item of sessionDays) {
    if (item.completedAt && parisDate(new Date(item.completedAt)) === day) result.add(item.skill);
  }
  return result;
}
