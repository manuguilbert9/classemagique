'use server';

import { cookies } from 'next/headers';
import { doc, getDocFromServer, runTransaction } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { parseP3Config } from '@/lib/p3-selection';
import { SESSION_COOKIE, sessionIsCurrent } from '@/lib/p3-session';
import { availableDates, emptySaved, homeworkPeriod, limits, parisClock, parts, P3_DATES, updateSaved } from '@/lib/p3-homework';
import type { Change, CheckRow, LoadedDesk, Saved } from '@/lib/p3-homework';
import { makeDesk, openPack, recordFor } from '@/lib/p3-homework-record';

async function authorize(actor: string, target: string, now: Date) {
  const config = parseP3Config(process.env.CLASSE_MAGIQUE_P3);
  if (!config) return 'unavailable' as const;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (typeof actor !== 'string' || typeof target !== 'string' ||
      !sessionIsCurrent(config.sessionKey,actor,token,now.getTime())) return 'reconnect' as const;
  const teacher = config.teacher === actor;
  if (!teacher && !homeworkPeriod(parisClock(now).slice(0,10))) return 'outside' as const;
  if (!teacher && target !== actor) return 'unknown' as const;
  const pack = openPack(process.env.CLASSE_MAGIQUE_DEVOIRS_P3,config.rows);
  if (!pack) return 'unavailable' as const;
  const row = pack.rows.find(r => r.id === target);
  if (!row) return 'unknown' as const;
  return {teacher,pack,row,record:recordFor(pack.key,row.id)};
}

export async function getP3Desk(actor:string, target:string):Promise<LoadedDesk> {
  const now = new Date();
  try {
    const auth = await authorize(actor,target,now);
    if (typeof auth === 'string') return auth;
    const {teacher,pack,row,record} = auth;
    if (!teacher && (row.mode==='paper' || !availableDates(now).length)) return makeDesk(pack,row,teacher,now,{});
    const result = await getDocFromServer(doc(db,'p3Homework',record.name));
    return makeDesk(pack,row,teacher,now,record.read(result.data()));
  } catch { return 'unavailable'; }
}

// Lecture seulement sur demande du compte enseignant, pour le retour en classe.
export async function getP3Check(actor:string,date:string):Promise<CheckRow[] | null> {
  try {
    const config=parseP3Config(process.env.CLASSE_MAGIQUE_P3);
    const index=P3_DATES.findIndex(d=>d.date===date);
    if (!config || config.teacher!==actor || index<0) return null;
    const verified=await authorize(actor,config.rows[0].id,new Date());
    if (typeof verified==='string' || !verified.teacher) return null;
    const {pack}=verified;
    return await Promise.all(pack.rows.map(async row=>{
      const record=recordFor(pack.key,row.id);
      const data=await getDocFromServer(doc(db,'p3Homework',record.name));
      const saved=record.read(data.data())[date] || emptySaved();
      const total=limits(row.plans[index]);
      const resume:CheckRow['resume']={reading:'',words:'',maths:''};
      for (const p of parts) {
        resume[p]=saved.held.includes(p)?'Suspendu':saved[p]===total[p]?'Fait':
          saved[p]?saved[p]+' / '+total[p]:'—';
      }
      return {id:row.id,mode:row.mode,paper:saved.paper,resume};
    }));
  } catch { return null; }
}

export async function saveP3Step(actor:string, target:string, date:string, change:Change):Promise<Saved | null> {
  try {
    const auth = await authorize(actor,target,new Date());
    if (typeof auth === 'string') return null;
    const {teacher,row,record} = auth;
    const plan = row.plans.find(p => p.date === date);
    if (!plan) return null;
    const ref = doc(db,'p3Homework',record.name);
    return await runTransaction(db, async tx => {
      if (!teacher && !availableDates(new Date()).some(d => d.date===date)) return null;
      const progress = record.read((await tx.get(ref)).data());
      const updated = updateSaved(row,plan,progress[date] || emptySaved(),change,teacher);
      if (!updated) return null;
      tx.set(ref,record.seal({...progress,[date]:updated}));
      return updated;
    });
  } catch { return null; }
}
