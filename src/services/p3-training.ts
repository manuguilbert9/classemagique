'use server';

import { cookies } from 'next/headers';
import { doc, getDocFromServer, runTransaction } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { parseP3Config } from '@/lib/p3-selection';
import { SESSION_COOKIE, sessionIsCurrent } from '@/lib/p3-session';
import { parisClock } from '@/lib/p3-homework';
import { openTraining, programFor, classroomFor, settingsFor } from '@/lib/p3-training-pack';
import type { Code, TrainingResponse } from '@/lib/p3-training';

async function access(actor: string, target: string, week: number | undefined) {
  const now = new Date();
  const config = parseP3Config(process.env.CLASSE_MAGIQUE_P3);
  if (!config) return 'unavailable' as const;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (
    typeof actor !== 'string' ||
    typeof target !== 'string' ||
    !sessionIsCurrent(config.sessionKey, actor, token, now.getTime())
  )
    return 'reconnect' as const;
  const teacher = actor === config.teacher;
  if (!teacher && actor !== target) return 'unknown' as const;
  const raw = [
    process.env.CLASSE_MAGIQUE_ATELIERS_P3_1,
    process.env.CLASSE_MAGIQUE_ATELIERS_P3_2,
    process.env.CLASSE_MAGIQUE_ATELIERS_P3_3,
  ];
  if (!raw.every(Boolean)) return 'unavailable' as const;
  const pack = openTraining(raw.join(''), config.rows);
  if (!pack) return 'unavailable' as const;
  const row = teacher && !target ? pack.rows[0] : pack.rows.find((r) => r.id === target);
  if (!row) return 'unknown' as const;
  const program = programFor(row, teacher, parisClock(now).slice(0, 10), week);
  if (typeof program === 'string') return program;
  const record = settingsFor(pack.key, row.id);
  return { teacher, program, pack, row, record, ref: doc(db, 'p3Training', record.name) };
}

export async function getTraining(
  actor: string,
  target: string,
  week?: number
): Promise<TrainingResponse> {
  try {
    const permitted = await access(actor, target, week);
    if (typeof permitted === 'string') return permitted;
    const { ref, record, teacher, program, pack, row } = permitted;
    const overrides = record.read((await getDocFromServer(ref)).data());
    return classroomFor(pack, row, teacher, program, overrides);
  } catch {
    return 'unavailable';
  }
}

export async function setTrainingVisible(
  actor: string,
  target: string,
  week: number,
  code: Code,
  visible: boolean
): Promise<boolean> {
  try {
    if (!target || !Number.isInteger(week) || typeof visible !== 'boolean') return false;
    const permitted = await access(actor, target, week);
    if (
      typeof permitted === 'string' ||
      !permitted.teacher ||
      !permitted.program.lesson.activities.some((a) => a.code === code)
    )
      return false;
    const { record, ref } = permitted;
    await runTransaction(db, async (tx) => {
      const state = record.read((await tx.get(ref)).data());
      tx.set(ref, record.seal({ ...state, [week]: { ...state[week], [code]: visible } }));
    });
    return true;
  } catch {
    return false;
  }
}

// Une seule lecture des réglages. La tablette reçoit uniquement les semaines
// déjà ouvertes de son élève, sans liste de classe ni données du professeur.
export async function getTabletTraining(actor: string) {
  try {
    const accessForStudent = await access(actor, actor, undefined);
    if (typeof accessForStudent === 'string') return accessForStudent;
    const { teacher, pack, row, program, record, ref } = accessForStudent;
    if (teacher) return 'unknown' as const;
    const overrides = record.read((await getDocFromServer(ref)).data());
    return program.weeks.map(({ week }) => {
      const current = { weeks: program.weeks, lesson: row.weeks[week - 15] };
      const { lesson, type, palette, oneLine, mathFirst, colors } = classroomFor(
        pack,
        row,
        false,
        current,
        overrides
      );
      return { lesson, type, palette, oneLine, mathFirst, colors };
    });
  } catch {
    return 'unavailable' as const;
  }
}
