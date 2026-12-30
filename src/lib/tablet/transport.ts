import type { Payload, Result } from '@/lib/result-outbox';
import { PROTOCOL, type Snapshot } from './model';

export class SessionRequired extends Error {}
export class RejectedAccount extends Error {}
export class OnlineOnly extends Error {}

async function api(data: object, timeout: number) {
  if (!navigator.onLine) throw new Error('Connexion indisponible');
  const controller = new AbortController();
  const deadline = window.setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch('/api/tablette', {
      method:'POST', credentials:'same-origin', cache:'no-store', redirect:'error',
      headers:{'Content-Type':'application/json'}, signal:controller.signal,
      body: JSON.stringify({protocol: PROTOCOL, ...data}),
    });
    if (response.status === 401) throw new SessionRequired();
    if (response.status === 403) throw new RejectedAccount();
    if ([404,409,501].includes(response.status)) throw new OnlineOnly();
    if (!response.ok) throw new Error('Synchronisation interrompue');
    return await response.json();
  } finally { window.clearTimeout(deadline); }
}

export async function syncProfile(userId: string, previous?: Snapshot): Promise<Snapshot> {
  const {snapshot} = await api({action:'sync', userId, progressDay:previous?.day}, 12000);
  if (!snapshot || snapshot.student?.id !== userId || snapshot.protocol !== PROTOCOL) throw new Error('Sélection indisponible');
  if (previous?.day === snapshot.day && previous?.student.id === userId) snapshot.completed = previous.completed;
  return snapshot;
}

export async function sendResult(data: Payload): Promise<Result> {
  const response = await api({action:'score', userId:data.userId, data}, 7000);
  if (response?.success !== true || response.sessionId !== data.sessionId) throw new Error('Confirmation manquante');
  return {success:true, nuggetsEarned:response.nuggetsEarned};
}
