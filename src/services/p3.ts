'use server';

import { cookies } from 'next/headers';
import { EMPTY_SELECTION, parseP3Config, type P3Selection } from '@/lib/p3-selection';
import { SESSION_COOKIE, sessionIsCurrent } from '@/lib/p3-session';

// Seule la ligne du compte connecté quitte le serveur. Cette sélection
// pédagogique n'a aucun effet sur les règles d'accès à la base Firestore.
export async function currentPeriodSelection(id: string | null): Promise<P3Selection | null | 'reconnect'> {
  if (!id) return EMPTY_SELECTION;
  const config = parseP3Config(process.env.CLASSE_MAGIQUE_P3);
  if (!config) return EMPTY_SELECTION;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!sessionIsCurrent(config.sessionKey, id, token, Date.now())) return 'reconnect';
  // Le catalogue historique est archivé même avant et après la période.
  if (config.teacher === id) return null;
  if (!config.rows.some(row => row.id === id)) return EMPTY_SELECTION;
  return {activities:['writing-notebook']};
}

export async function endPeriodSession() {
  (await cookies()).delete(SESSION_COOKIE);
}
