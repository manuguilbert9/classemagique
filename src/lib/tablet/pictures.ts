import { MOTS_ILLUSTRES, urlPictogramme } from '@/data/copie/liste-imagee';
import type { Snapshot } from './model';

// Uniquement les pictogrammes publics du corpus. Aucun mot saisi, code, nom
// d'élève, photographie ou jeton d'accès ne participe à ces requêtes.
const COLLECTION = 'classemagique.tablette.pictos.v1';
export const illustrated = ['mot-image','montre-image','copie-capitales'];
const urls = [...new Set(MOTS_ILLUSTRES.map(item => urlPictogramme(item.picto)))];
export function needsPictures(s: Snapshot) {
  return !s.period && s.student.misEnAvant?.some(slug => illustrated.includes(slug));
}

export async function picturesPresent() {
  const cache = await caches.open(COLLECTION);
  const keys = new Set((await cache.keys()).map(request => request.url));
  return urls.every(url => keys.has(url));
}

async function obtain(cache: Cache, url: string) {
  if (!/^https:\/\/static\.arasaac\.org\/pictograms\/(\d+)\/\1_300\.png$/.test(url)) return false;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 12000);
  try {
    for (const size of [300,500]) {
      const response = await fetch(url.replace('_300.png','_'+size+'.png'), {
        signal:controller.signal, mode:'cors', credentials:'omit', referrerPolicy:'no-referrer', redirect:'error',
      });
      if (!response.ok || !response.headers.get('content-type')?.startsWith('image/png')) continue;
      const file = await response.blob();
      const bitmap = await createImageBitmap(file);
      bitmap.close();
      await cache.put(url, new Response(file,{headers:{'Content-Type':'image/png'}}));
      return true;
    }
  } catch { /* Reprendre seulement les images absentes à la reconnexion. */ }
  finally { window.clearTimeout(timeout); }
  return false;
}

export async function preparePictures(s: Snapshot) {
  if (!needsPictures(s)) return false;
  const cache = await caches.open(COLLECTION);
  const keys = new Set((await cache.keys()).map(request => request.url));
  const missing = urls.filter(url => !keys.has(url));
  let available = true;
  while (missing.length && navigator.onLine) {
    const results = await Promise.all(missing.splice(0,4).map(url => obtain(cache, url)));
    if (results.includes(false)) available = false;
  }
  return !missing.length && available;
}
