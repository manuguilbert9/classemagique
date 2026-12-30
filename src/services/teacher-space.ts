'use server';

import { cookies } from 'next/headers';
import { doc, getDocFromServer } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { parseP3Config } from '@/lib/p3-selection';
import { SESSION_COOKIE, SESSION_MAX_AGE, sessionFor, sessionIsCurrent } from '@/lib/p3-session';
import { openTraining } from '@/lib/p3-training-pack';
import type { AccountOption, WeekInfo } from '@/lib/p3-training';
import type { Student } from './students';

type LoginResult = Pick<Student, 'id' | 'name'> | 'invalid' | 'unavailable';

// Le compte de classe et l’espace enseignant partagent la session signée.
// L’identifiant de l’enseignant vient exclusivement de la configuration privée.
export async function openTeacherSpace(code: string): Promise<LoginResult> {
  const config = parseP3Config(process.env.CLASSE_MAGIQUE_P3);
  if (!config) return 'unavailable';
  if (typeof code !== 'string' || !/^\d{4}$/.test(code)) return 'invalid';
  try {
    const record = await getDocFromServer(doc(db, 'students', config.teacher));
    const data = record.data();
    if (record.id !== config.teacher || !data || !data.name) return 'unavailable';
    if (data.code !== code) return 'invalid';
    const jar = await cookies();
    jar.set(SESSION_COOKIE, sessionFor(config.sessionKey, record.id, Date.now()), {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
      maxAge: SESSION_MAX_AGE,
    });
    return { id: record.id, name: data.name };
  } catch {
    return 'unavailable';
  }
}

export type TeacherIndex = { pupils: AccountOption[]; weeks: WeekInfo[] };

// Seulement sur demande, sans charger les devoirs, les comptes ou les résultats.
export async function teacherIndex(
  actor: string
): Promise<TeacherIndex | 'reconnect' | 'unavailable'> {
  try {
    const config = parseP3Config(process.env.CLASSE_MAGIQUE_P3);
    if (!config) return 'unavailable';
    const cookie = (await cookies()).get(SESSION_COOKIE)?.value;
    if (actor !== config.teacher || !sessionIsCurrent(config.sessionKey, actor, cookie, Date.now()))
      return 'reconnect';
    const chunks = [
      process.env.CLASSE_MAGIQUE_ATELIERS_P3_1,
      process.env.CLASSE_MAGIQUE_ATELIERS_P3_2,
      process.env.CLASSE_MAGIQUE_ATELIERS_P3_3,
    ];
    if (!chunks.every(Boolean)) return 'unavailable';
    const training = openTraining(chunks.join(''), config.rows);
    if (!training?.rows.length) return 'unavailable';
    return {
      pupils: training.rows
        .map(({ id, label }) => ({ id, label }))
        .sort((a, b) => a.label.localeCompare(b.label, 'fr')),
      weeks: training.rows[0].weeks.map(({ week, title, dates }) => ({ week, title, dates })),
    };
  } catch {
    return 'unavailable';
  }
}
