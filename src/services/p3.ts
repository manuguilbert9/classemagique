'use server';

import { cookies } from 'next/headers';
import { parisDate } from '@/lib/homework-period';
import { EMPTY_SELECTION, inP3, parseP3Config, resolveP3, type P3Selection } from '@/lib/p3-selection';
import { SESSION_COOKIE, sessionIsCurrent } from '@/lib/p3-session';

// Seule la ligne du compte connecté quitte le serveur. Cette sélection
// pédagogique n'a aucun effet sur les règles d'accès à la base Firestore.
export async function currentPeriodSelection(id: string | null): Promise<P3Selection | null | 'reconnect'> {
  if (!inP3(parisDate())) return null;
  if (!id) return EMPTY_SELECTION;
  const config = parseP3Config(process.env.CLASSE_MAGIQUE_P3);
  if (!config) return EMPTY_SELECTION;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!sessionIsCurrent(config.sessionKey, id, token, Date.now())) return 'reconnect';
  return resolveP3(config, id);
}

export async function endPeriodSession() {
  (await cookies()).delete(SESSION_COOKIE);
}
