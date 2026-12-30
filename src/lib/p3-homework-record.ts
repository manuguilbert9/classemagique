import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { brotliDecompressSync } from 'node:zlib';
import { z } from 'zod';
import { P3_DATES, availableDates, emptySaved, labelDate, parisClock, parts } from './p3-homework';
import type { Desk, Format, Inks, Plan, Saved } from './p3-homework';

type Row = Format & {id:string; plans:Plan[]};
type Pack = {version:1; palette:Inks; key:string; rows:Row[]; labels:string[]};
let cache: {raw:string;pack:Pack} | undefined;
export function openPack(raw: string | undefined, roster: {id:string}[]): Pack | undefined {
  if (!raw) return;
  try {
    const pack:Pack = cache?.raw === raw ? cache.pack :
      JSON.parse(brotliDecompressSync(Buffer.from(raw, 'base64'), {maxOutputLength: 3000000}).toString('utf8'));
    if (pack.version !== 1 || !/^[a-f0-9]{64}$/.test(pack.key) || !Array.isArray(pack.labels) ||
        pack.rows.length !== roster.length || !roster.every(r => pack.rows.some(v => v.id === r.id))) return;
    if (cache?.raw !== raw) {
      for (const row of pack.rows) {
        if (!['choice','screen','paper'].includes(row.mode) || row.plans.length !== P3_DATES.length ||
          row.plans.some((p,i) => p.date !== P3_DATES[i].date || p.week !== P3_DATES[i].week ||
              !p.words.length || !p.reading.lines.length || p.maths.length!==3 || p.maths.some(m => !m.steps.length))) return;
      }
      cache = {raw,pack};
    }
    return pack;
  } catch { return; }
}

const recordShape = z.record(z.object({
  reading:z.number().int().min(0).max(1),words:z.number().int().min(0).max(15),maths:z.number().int().min(0).max(3),
  paper:z.boolean(),held:z.array(z.enum(['reading','words','maths'])).max(3),
}).strict());
type Progress = Record<string,Saved>;

// La collection historique est accessible depuis le navigateur. Ne pas y
// inscrire de nom, d'identifiant d'élève, de date ou de réponse en clair.
// Les clés et la configuration restent exclusivement dans le processus serveur.
export function recordFor(key: string, id: string) {
  return privateRecord(key,id,'p3Homework',recordShape);
}

// Un espace distinct pour les réglages des ateliers. Conserver le format
// historique des devoirs, y compris les identifiants de document.
export function privateRecord<T extends Record<string,unknown>>(key:string,id:string,
  collection:'p3Homework'|'p3Training', shape:z.ZodType<T>) {
  function derive(label:string) {
    return createHmac('sha256',Buffer.from(key,'hex')).update(JSON.stringify([collection==='p3Homework'?'p3-v1':'p3-training-v1',label,id])).digest();
  }
  const name = derive('document').toString('hex');
  const secret = derive('encryption');
  const aad = Buffer.from(collection+'/'+name);
  return {
    name,
    seal(progress:T) {
      const data = Buffer.from(JSON.stringify(shape.parse(progress)));
      if (data.length > 2048) throw new Error('Données trop longues');
      const plain = Buffer.alloc(2048,32);
      data.copy(plain);
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm',secret,iv);
      cipher.setAAD(aad);
      const content = Buffer.concat([cipher.update(plain),cipher.final()]);
      return {box:Buffer.concat([iv,cipher.getAuthTag(),content]).toString('base64')};
    },
    read(doc: unknown):T {
      if (doc === undefined) return shape.parse({});
      const {box} = z.object({box:z.string().length(2768)}).strict().parse(doc);
      const data = Buffer.from(box,'base64');
      const decipher = createDecipheriv('aes-256-gcm',secret,data.subarray(0,12));
      decipher.setAAD(aad);
      decipher.setAuthTag(data.subarray(12,28));
      const plain = Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]);
      return shape.parse(JSON.parse(plain.toString('utf8')));
    },
  };
}

function visiblePlan(plan:Plan, saved:Saved):Plan {
  return {...plan,
    reading:saved.held.includes('reading') ? {title:'',lines:[]} : plan.reading,
    words:saved.held.includes('words') ? [] : plan.words,
    maths:saved.held.includes('maths') ? [] : plan.maths,
  };
}

export function makeDesk(pack: Pack, row:Row, teacher:boolean, now:Date, history:Progress):Desk {
  const local = parisClock(now);
  const today = local.slice(0,10);
  const active = availableDates(now);
  const saved:Progress = {};
  const plans: Plan[] = [];
  if (teacher || row.mode !== 'paper') {
    for (const plan of row.plans) {
      if (!teacher && !active.some(d => d.date === plan.date)) continue;
      const state = history[plan.date] ?? emptySaved();
      if (!teacher && parts.every(p => state.held.includes(p))) continue;
      saved[plan.date] = state;
      plans.push(teacher ? plan : visiblePlan(plan,state));
    }
  }
  // Les clés du dictionnaire de couleurs peuvent contenir le texte d'une
  // lecture. Filtrer ce dictionnaire autant que les énoncés eux-mêmes.
  const allowed = new Set(pack.labels);
  const include = (x:unknown) => {
    if (typeof x === 'string') allowed.add(x);
    else if (x && typeof x === 'object') Object.values(x).forEach(include);
  };
  include(plans);
  for (const plan of plans) {
    allowed.add(labelDate(plan.date));
    allowed.add('Pour '+labelDate(plan.date));
    const last = P3_DATES.find(d => d.date===plan.date)!.until;
    allowed.add(labelDate(last));
  }
  const colors = Object.fromEntries(Object.entries(row.colors || {}).filter(([s]) => allowed.has(s)));
  return {teacher,today,plans,saved,colors,mode:row.mode,type:row.type,alternate:row.alternate,palette:pack.palette,
    next:row.mode==='paper' ? undefined : P3_DATES.find(d => local < d.opens+'T17:00')?.opens};
}
