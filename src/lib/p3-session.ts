import { createHmac, timingSafeEqual } from 'node:crypto';

// La sélection privée est liée à une connexion validée par le serveur.
// L'identifiant local du navigateur ne suffit pas à la demander.
export const SESSION_MAX_AGE = 7 * 24 * 60 * 60;
export const SESSION_COOKIE = '__session';

function signature(key: string, id: string, expires: number) {
  return createHmac('sha256', key).update(JSON.stringify(['p3', id, expires])).digest('hex');
}

export function sessionFor(key: string, id: string, now: number) {
  const expires = now + SESSION_MAX_AGE * 1000;
  return String(expires) + '.' + signature(key, id, expires);
}

export function sessionIsCurrent(key: string, id: string, cookie: string | undefined, now: number) {
  if (!cookie || !/^\d{13}\.[a-f0-9]{64}$/.test(cookie)) return false;
  const [stamp, mac] = cookie.split('.');
  const expires = Number(stamp);
  if (now >= expires) return false;
  return timingSafeEqual(Buffer.from(mac, 'hex'), Buffer.from(signature(key, id, expires), 'hex'));
}
