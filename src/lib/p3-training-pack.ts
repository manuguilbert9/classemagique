import { brotliDecompressSync } from 'node:zlib';
import { z } from 'zod';
import { privateRecord } from './p3-homework-record';
import { codes, currentWeek } from './p3-training';
import type { Classroom, Code, Week, Training, Activity } from './p3-training';

type Row = Omit<Classroom, 'palette' | 'lesson'> & {
  id: string;
  label: string;
  weeks: Week[];
  goals: string[][];
};
type Pack = { version: 1; palette: Classroom['palette']; labels: string[]; rows: Row[]; key: string };
let cache: { raw: string; pack: Pack } | undefined;

export function openTraining(raw: string, roster: { id: string }[]): Pack | undefined {
  if (!raw) return;
  try {
    const data: Pack =
      cache?.raw === raw
        ? cache.pack
        : JSON.parse(
            brotliDecompressSync(Buffer.from(raw, 'base64'), { maxOutputLength: 3000000 }).toString(
              'utf8'
            )
          );
    if (
      data.version !== 1 ||
      !/^[a-f0-9]{64}$/.test(data.key) ||
      !Array.isArray(data.palette) ||
      !Array.isArray(data.labels) ||
      !data.labels.every((l) => typeof l === 'string') ||
      data.rows.length !== roster.length ||
      !roster.every((e) => data.rows.some((row) => row.id === e.id))
    )
      return;
    if (cache?.raw !== raw) {
      for (const row of data.rows) {
        if (
          !row.label ||
          !['script', 'double', 'cap', 'cards'].includes(row.type) ||
          row.weeks.length !== 7 ||
          row.goals.length !== 7 ||
          row.goals.some((g) => !Array.isArray(g) || g.length < 3 || g.length > 4)
        )
          return;
        for (const [i, w] of row.weeks.entries()) {
          const used = new Set(w.activities.map((a) => a.code));
          if (
            w.week !== 15 + i ||
            !w.title ||
            !w.dates ||
            used.size !== w.activities.length ||
            (['F1', 'F2', 'M1', 'M2', 'O1', 'O2'] as Code[]).some((k) => !used.has(k)) ||
            w.activities.some(
              (a) => !codes.includes(a.code) || !a.title || !a.steps.length || !a.example
            )
          )
            return;
        }
      }
      cache = { raw, pack: data };
    }
    return data;
  } catch {
    return;
  }
}

// Les réglages portent sur la visibilité d'un exercice. On ne collecte ni
// réponse, ni appréciation, ni information concernant la présence de l'élève.
const shape = z.record(z.string().regex(/^(1[5-9]|2[01])$/), z.record(z.enum(codes), z.boolean()));
type Overrides = z.infer<typeof shape>;
export function settingsFor(key: string, id: string) {
  return privateRecord(key, id, 'p3Training', shape);
}

export function programFor(row: Row, teacher: boolean, today: string, requested: number | undefined) {
  const available = currentWeek(today);
  if (!teacher && !available) return 'outside' as const;
  const last = teacher ? 21 : available!;
  const week = requested === undefined ? (available ?? 15) : requested;
  if (!Number.isInteger(week) || week < 15 || week > last) return 'future' as const;
  return {
    lesson: row.weeks[week - 15],
    weeks: row.weeks.slice(0, last - 14).map(({ week, title, dates }) => ({ week, title, dates })),
  };
}

export function classroomFor(
  pack: Pack,
  row: Row,
  teacher: boolean,
  program: { lesson: Week; weeks: Training['weeks'] },
  overrides: Overrides
): Training {
  const { lesson, weeks } = program;
  const visibility = overrides[lesson.week] || {};
  const visible = (a: Activity) => visibility[a.code] ?? !a.reserve;
  const activities = teacher
    ? lesson.activities
    : lesson.activities.filter(visible).map((a) => {
        // Les conditions d'ouverture restent dans l'aperçu du professeur.
        if (!a.reserve) return a;
        const { condition, reserve, ...task } = a;
        return task;
      });
  const allowed = new Set(pack.labels);
  const include = (v: unknown) => {
    if (typeof v === 'string') allowed.add(v);
    else if (v && typeof v === 'object') Object.values(v).forEach(include);
  };
  include(weeks);
  include(activities);
  const colors = Object.fromEntries(Object.entries(row.colors || {}).filter(([s]) => allowed.has(s)));
  return {
    weeks,
    lesson: { ...lesson, activities },
    type: row.type,
    oneLine: row.oneLine,
    mathFirst: row.mathFirst,
    colors,
    palette: pack.palette,
    ...(teacher
      ? {
          roster: pack.rows
            .map(({ id, label }) => ({ id, label }))
            .sort((a, b) => a.label.localeCompare(b.label, 'fr')),
          goals: row.goals[lesson.week - 15],
          preview: row.id,
          hidden: activities.filter((a) => !visible(a)).map((a) => a.code),
        }
      : {}),
  };
}
