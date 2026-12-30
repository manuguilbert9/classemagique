'use client';

import { useEffect, useRef, useState } from 'react';
import { getP3Check, getP3Desk, saveP3Step } from '@/services/p3-homework';
import { labelDate, P3_DATES, type CheckRow, type LoadedDesk } from '@/lib/p3-homework';
import { HomeworkDesk } from './desk';

export function RemoteDesk({actor,target,windowKey,initialDate}:{actor:string;target:string;windowKey:string;initialDate?:string}) {
  const [result,setResult]=useState<LoadedDesk>();
  const [refresh,setRefresh]=useState(0);
  const revision=useRef(0);
  const counter=useRef(0);
  useEffect(()=>{
    let cancelled=false;
    const load=()=>{
      if (document.hidden || counter.current) return;
      const request=++revision.current;
      getP3Desk(actor,target).then(d=>{
        if (!cancelled && request===revision.current) setResult(d);
      }).catch(()=>{
        if (!cancelled && request===revision.current) setResult('unavailable');
      });
    };
    load();
    document.addEventListener('visibilitychange',load);
    return ()=>{cancelled=true;document.removeEventListener('visibilitychange',load);};
  },[actor,target,windowKey,refresh]);
  if (!result) return <div role="status">Je prépare tes devoirs…</div>;
  if (typeof result==='string') return <div className="p3-desk">
    <div role="status" className="p3-panel">
      {result==='reconnect'?'Déconnecte-toi puis reconnecte-toi pour ouvrir tes devoirs.':
       result==='unknown' || result==='outside'?'Aucun devoir de la période pour ce compte.':'Les devoirs sont temporairement indisponibles.'}
      <button type="button" onClick={()=>setRefresh(i=>i+1)}>Réessayer</button>
    </div>
  </div>;
  return <HomeworkDesk desk={result} initialDate={initialDate} save={async(date,change)=>{
    revision.current++;counter.current++;
    try {
      const updated=await saveP3Step(actor,target,date,change);
      if (updated) setResult(r=>r && typeof r==='object'?{...r,saved:{...r.saved,[date]:updated}}:r);
      return updated;
    } finally { counter.current--; }
  }}/>;
}
export function TeacherCheck({actor,today,pupils,select}:{
  actor:string;today:string;pupils:{name:string;id:string}[];select:(id:string,date:string)=>void;
}) {
  const [day,setDay]=useState(P3_DATES.find(p=>p.date>=today)?.date || P3_DATES[P3_DATES.length-1].date);
  const [rows,setRows]=useState<CheckRow[] | null>();
  const [busy,setBusy]=useState(false);
  const check=async()=>{
    setBusy(true);
    try { setRows(await getP3Check(actor,day)); }
    catch { setRows(null); }
    finally { setBusy(false); }
  };
  return <section className="p3-desk">
    <div className="p3-panel">
      <h2>Vérification des devoirs de P3</h2>
      <label className="p3-date">Jour de vérification
        <select value={day} disabled={busy} onChange={e=>{setDay(e.target.value);setRows(undefined);}}>
          {P3_DATES.map(p=><option key={p.date} value={p.date}>{labelDate(p.date)} · S{p.week}</option>)}
        </select>
      </label>
      <p>Suivi individuel réservé à l’enseignant. Ferme la projection avant d’afficher les prénoms.</p>
      <div className="p3-controls">
        <button type="button" disabled={busy} onClick={check}>{busy?'Chargement…':rows?'Actualiser':'Afficher le suivi privé'}</button>
        {rows && <button type="button" onClick={()=>setRows(undefined)}>Masquer</button>}
      </div>
      {rows===null && <p role="alert">Suivi indisponible. Vérifie la connexion du compte de M. Manu.</p>}
      {rows && <>
        <p>Un tiret indique qu’aucune étape n’a été enregistrée. Une feuille suffit si les deux supports sont proposés. Sélectionne le prénom pour voir le devoir.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr>{['Élève','Support','Lecture','Mots','Maths'].map(t=><th key={t} className="p-2">{t}</th>)}</tr></thead>
            <tbody>{pupils.map(p=>{
              const row=rows.find(r=>r.id===p.id);
              if (!row) return null;
              return <tr key={p.id} className="border-t">
                <td className="py-1"><button type="button" onClick={()=>select(p.id,day)}>{p.name}</button></td>
                <td className="px-2">{row.mode==='screen'?'Écran':row.mode==='paper'?'Feuille':'Au choix'}</td>
                {row.paper || row.mode==='paper' ? <td colSpan={3} className="px-2">{row.paper?'Fait sur feuille':'Sur feuille'}</td> :
                 row.mode==='choice' && Object.values(row.resume).every(s=>s==='—') ?
                   <td colSpan={3} className="px-2">Feuille possible</td> :
                   [row.resume.reading,row.resume.words,row.resume.maths].map((s,i)=><td key={i} className="px-2">{s}</td>)}
              </tr>;
            })}</tbody>
          </table>
        </div>
      </>}
    </div>
  </section>;
}
