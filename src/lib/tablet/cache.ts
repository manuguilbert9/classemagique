const CACHE = 'classemagique.tablette.public.v1';
const shellPath = '/tablette';
const safe = (url: URL) => url.origin === location.origin && !url.search && url.pathname.startsWith('/_next/static/');

function resources(doc: Document) {
  const urls = new Set<string>();
  for (const node of doc.querySelectorAll('script[src],link[rel="stylesheet"],link[rel="preload"]')) {
    const source = node.getAttribute('src') ?? node.getAttribute('href');
    if (!source) continue;
    const url = new URL(source, location.origin);
    if (safe(url)) urls.add(url.pathname);
  }
  return urls;
}

async function download(pathname: string, type: RegExp) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(pathname, {signal: controller.signal, redirect:'error', credentials:'omit', cache:'no-store'});
    if (!response.ok || response.status !== 200 || !type.test(response.headers.get('content-type') || '')) throw new Error('Ressource indisponible');
    // La lecture complète précède l'écriture. Ne pas réutiliser les anciens en-têtes
    // de compression, Set-Cookie ou Vary des réponses d'hébergement.
    const bytes = await response.arrayBuffer();
    if (!bytes.byteLength) throw new Error('Ressource vide');
    const headers = new Headers();
    for (const header of ['content-type','content-security-policy','x-content-type-options','referrer-policy','x-frame-options']) {
      const value = response.headers.get(header);
      if (value) headers.set(header, value);
    }
    return new Response(bytes, {headers});
  } finally { window.clearTimeout(timer); }
}

let preparation: Promise<boolean> | null = null;
export function prepareClassroom() {
  if (!preparation) preparation = prepare().finally(() => { preparation = null; });
  return preparation;
}

async function prepare() {
  const registration = await navigator.serviceWorker.register('/tablette-sw.js', {
    scope:shellPath, updateViaCache:'none',
  });
  const ready = await navigator.serviceWorker.ready;
  if (!ready.active || ready.scope !== registration.scope) throw new Error('Préparation interrompue');
  const cache = await caches.open(CACHE);
  const html = await download(shellPath, /^text\/html/i);
  const text = await html.clone().text();
  const doc = new DOMParser().parseFromString(text, 'text/html');
  const assets = resources(doc);
  if (!doc.querySelector('[data-tablet-shell="1"]') || ![...assets].some(x => x.endsWith('.js')) ||
      ![...assets].some(x => x.endsWith('.css'))) throw new Error('Version incomplète');

  // Le rendu initial peut référencer des modules supplémentaires dans les données
  // publiques de démarrage de Next. Aucun téléchargement vers une origine tierce.
  const current = resources(document);
  const update = [...assets].some(path => (path.endsWith('.js') || path.endsWith('.css')) && !current.has(path));
  for (const match of text.matchAll(/(?:\/(_next)\/)?static\/(?:chunks|media)\/[a-zA-Z0-9._~-]+\.(?:js|css|woff2?|ttf)/g)) {
    const url = new URL(match[0].startsWith('/') ? match[0] : '/_next/' + match[0], location.origin);
    if (safe(url)) assets.add(url.pathname);
  }

  const handled = new Set<string>();
  async function store(path: string) {
    const type = path.endsWith('.js') ? /javascript/i : path.endsWith('.css') ? /text\/css/i : /^(font|image|application)\//i;
    const old = await cache.match(path, {ignoreVary:true});
    const response = old ?? await download(path, type);
    if (path.endsWith('.css')) {
      for (const match of (await response.clone().text()).matchAll(/url\(\s*["']?([^"')\s]+)["']?\s*\)/g)) {
        const url = new URL(match[1], location.origin + path);
        if (safe(url)) assets.add(url.pathname);
      }
    }
    if (!old) await cache.put(path, response);
    handled.add(path);
  }

  for (;;) {
    const batch = [...assets].filter(path => !handled.has(path)).slice(0, 5);
    if (!batch.length) break;
    await Promise.all(batch.map(store));
  }
  // Point de bascule atomique. Une interruption avant cette ligne laisse le
  // dernier écran complet utilisable. Ne pas remplacer un écran pendant l'exercice.
  await cache.put(shellPath, html);
  if (!update) {
    for (const entry of await cache.keys()) {
      const path = new URL(entry.url).pathname;
      if (path.startsWith('/_next/static/') && !assets.has(path)) await cache.delete(entry);
    }
  }
  return update;
}
