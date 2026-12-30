import type { Score } from '../services/scores-server';

export type Payload = Omit<Score, 'id' | 'createdAt'> & {sessionId: string};
export type Result = {success: boolean; error?: string; nuggetsEarned?: number; queued?: boolean};
type Entry = {data: Payload; state: 'saving' | 'pending' | 'saved'; error?: string; tablet?: boolean};
type Persist = (data: Payload) => Promise<Result>;
const KEY = 'classemagique.result-outbox.v2.';
const entries = new Map<string, Entry>();
const active = new Map<string, Promise<Result>>();
const listeners = new Set<() => void>();

function load() {
  if (typeof window === 'undefined') return;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(KEY)) continue;
      try {
        const entry = JSON.parse(localStorage.getItem(key) || 'null') as Entry | null;
        const id = entry?.data?.sessionId;
        if (entry && id && key === KEY + id && !entries.has(id)) {
          entries.set(id, {...entry, state: 'pending'});
        }
      } catch { /* Une entrée illisible ne bloque pas les autres. */ }
    }
  } catch { /* Les résultats restent disponibles en mémoire. */ }
}

function publish(entry: Entry): boolean {
  let durable = false;
  if (typeof window !== 'undefined') {
    const key = KEY + entry.data.sessionId;
    try {
      if (entry.state === 'saved') localStorage.removeItem(key);
      else {
        const value = JSON.stringify(entry);
        localStorage.setItem(key, value);
        durable = localStorage.getItem(key) === value;
      }
    } catch {
      // Si le stockage vient de se remplir, la première écriture peut être intacte.
      try {
        const copy = JSON.parse(localStorage.getItem(key) || 'null');
        durable = !!copy && JSON.stringify(copy.data) === JSON.stringify(entry.data) && copy.tablet === entry.tablet;
      } catch { /* Mémoire seule. */ }
      if (!durable && entry.state !== 'saved') entry.error = 'Stockage indisponible. Garde cette page ouverte et réessaie.';
    }
  }
  listeners.forEach(listener => listener());
  return durable;
}

export function subscribeResults(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function getPendingResults(userId: string, tablet = false) {
  load();
  return Array.from(entries.values()).filter(e => e.data.userId === userId && !!e.tablet === tablet);
}

export async function enqueueResult(data: Omit<Payload, 'sessionId'> & {sessionId?: string}, persist: Persist, tablet = false): Promise<Result> {
  load();
  const payload = {...data, sessionId: data.sessionId || crypto.randomUUID()} as Payload;
  let entry = entries.get(payload.sessionId);
  if (!entry) {
    entry = {data: payload, state: 'pending', ...(tablet ? { tablet: true } : {})};
    entries.set(payload.sessionId, entry);
  }
  if (entry.data.userId !== payload.userId || entry.data.skill !== payload.skill || !!entry.tablet !== tablet) {
    return {success:false, error:'Cette séance appartient à une autre activité.'};
  }
  if (entry.state === 'saved') return {success:true, nuggetsEarned:0};
  return send(entry, persist);
}

function send(entry: Entry, persist: Persist): Promise<Result> {
  const id = entry.data.sessionId;
  const running = active.get(id);
  if (running) return running;
  entry.state = 'saving';
  const task = Promise.resolve().then(async () => {
    let result: Result;
    try { result = await persist(entry.data); }
    catch { result = {success:false, error:'Connexion interrompue. Réessaie pour enregistrer.'}; }
    entry.state = result.success ? 'saved' : 'pending';
    entry.error = result.error;
    active.delete(id);
    const durable = publish(entry);
    // « En attente » garantit que la séance survit à la fermeture de l’application.
    if (entry.tablet && !result.success) return { ...result, queued: durable, error: entry.error };
    return result;
  });
  active.set(id, task);
  publish(entry);
  return task;
}

export async function retryResults(userId: string, persist: Persist, tablet = false) {
  return Promise.all(getPendingResults(userId, tablet)
    .filter(e => e.state === 'pending')
    .map(e => send(e, persist)));
}
