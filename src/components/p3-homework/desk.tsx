'use client';

import { useEffect, useRef, useState } from 'react';
import { BookOpen, Calculator, Check, NotebookPen, FileCheck2, ArrowLeft, ChevronRight } from 'lucide-react';
import { completed, emptySaved, labelDate, limits, parts, P3_DATES, updateSaved } from '@/lib/p3-homework';
import type { Change, Desk, LessonPart, Plan, Saved } from '@/lib/p3-homework';
import { Reread, CopyWord, Solve } from './practice';
import { ReadingStyle, Text } from './text';
import './desk.css';

export type Save = (date:string,change:Change)=>Promise<Saved|null>;
const names = {reading:'Lecture',words:'Mes mots',maths:'Maths'};
const icons = {reading:BookOpen,words:NotebookPen,maths:Calculator};
const descriptions = {reading:'Je relis ou j’écoute.',words:'Je m’entraîne trois fois.',maths:'Trois petits exercices.'};

function TeacherPanel({desk,plan,progress,write,busy}:{desk:Desk;plan:Plan;progress:Saved;write:(c:Change)=>void;busy:boolean}) {
  const d=P3_DATES.find(r=>r.date===plan.date)!;
  const paper=desk.mode!=='screen';
  return <section className="p3-teacher">
    <strong>{desk.mode==='paper'?'Papier uniquement':desk.mode==='choice'?'Un seul devoir, sur feuille ou à l’écran':'À l’écran'} · S{d.week}</strong>
    <p>{!paper && 'Les essais ci-dessous sont une simulation. '}
      {desk.mode!=='paper' && <>Ouverture le {labelDate(d.opens)} à 17 h. Accès jusqu’au {labelDate(d.until)} inclus.</>}</p>
    {paper && <div className="p3-controls">
      <button type="button" disabled={busy} onClick={()=>write({kind:'paper',value:!progress.paper})}>
        <FileCheck2 size={20} aria-hidden/>{progress.paper?'Annuler la mention « fait sur feuille »':'Marquer fait sur feuille'}</button>
      {progress.paper && <strong>Fait sur feuille</strong>}
    </div>}
    <details>
      <summary>Consulter les contenus et les réponses</summary>
      <p><b>{plan.reading.title}</b> · {plan.reading.lines.join(' ')}</p>
      {plan.reading.ask && <p>{plan.reading.ask}</p>}
      <p><b>Mots</b> · {plan.words.map(w=>w.text).join(' · ')}</p>
      {plan.maths.map((ex,i)=><p key={i}><b>{i+1}.</b> {ex.steps.map(s=>s.prompt+' → '+s.answer+(s.unit?' '+s.unit:'')).join(' · ')}</p>)}
    </details>
    {desk.mode!=='paper' && <details>
      <summary>Voir le suivi ou suspendre une partie</summary>
      <p>Les repères indiquent où reprendre. Ils ne mesurent pas la réussite. Suspends ce qui n’a pas encore été travaillé.</p>
      {parts.map(p=><div key={p} className="p3-controls">
        <span>{names[p]} · {progress[p]} / {limits(plan)[p]}</span>
        <button type="button" disabled={busy} onClick={()=>write({kind:'hold',part:p,value:!progress.held.includes(p)})}>
          {progress.held.includes(p)?'Rétablir':'Suspendre'} · {names[p]}</button>
      </div>)}
    </details>}
  </section>;
}

function Practice({desk,plan,save}:{desk:Desk;plan:Plan;save:Save}) {
  const teacher=desk.teacher;
  const [simulation,setSimulation]=useState(emptySaved);
  const [own,setOwn]=useState(desk.saved[plan.date] || emptySaved());
  const [part,setPart]=useState<LessonPart>();
  const [pos,setPos]=useState(0);
  const [busy,setBusy]=useState(false);
  const [problem,setProblem]=useState(false);
  const [paperConfirm,setPaperConfirm]=useState(false);
  const heading=useRef<HTMLHeadingElement>(null);
  const user=teacher?simulation:own;
  const done=completed(user,plan);
  const total=limits(plan);
  const closed = !teacher && (user.paper || desk.mode==='paper');
  const current = part && !user.held.includes(part) && !closed ? part : undefined;
  const copies = current==='words' ? pos%3 : 0;
  useEffect(()=>{setOwn(desk.saved[plan.date] || emptySaved());},[desk.saved,plan.date]);
  const focus=()=>requestAnimationFrame(()=>{
    const title=heading.current;
    title?.focus({preventScroll:true});
    if (title && title.getBoundingClientRect().top<0) title.scrollIntoView({block:'start'});
  });
  async function write(c:Change) {
    if (busy) return false;
    setBusy(true);
    try {
      const result=await save(plan.date,c);
      if (!result) {setProblem(true);return false;}
      setProblem(false);setOwn(result);
      return true;
    } catch {setProblem(true);return false;}
    finally {setBusy(false);}
  }
  async function advance(p:LessonPart, count:number) {
    const change:Change={kind:'advance',part:p,count};
    if (teacher) setSimulation(updateSaved(desk,plan,simulation,change,false) || simulation);
    else if (count>user[p] && !(await write(change))) return;
    if (count>=total[p]) setPart(undefined);
    else setPos(count);
    focus();
  }
  const action = {busy,finish:()=>current&&advance(current,pos+1)};
  const title = current ? names[current] : 'Pour '+labelDate(plan.date);
  const progress = current==='words' ? Math.floor(pos/3)+1 : pos+1;
  return <div className="p3-practice">
    {teacher && <TeacherPanel desk={desk} plan={plan} progress={own} write={write} busy={busy}/>}
    {problem && <div role="alert" className="p3-note"><Text s="La sauvegarde a échoué. Vérifie ta connexion puis réessaie."/></div>}
    {(!teacher || desk.mode!=='paper') && <div className="p3-panel">
      <div className="p3-heading">
        {current && <button type="button" disabled={busy} onClick={()=>{setPart(undefined);focus();}}>
          <ArrowLeft size={20} aria-hidden/><Text s="Retour"/></button>}
        <h2 tabIndex={-1} ref={heading}><Text s={title}/></h2>
        {(current==='words'||current==='maths') && <b>{progress} / {current==='words'?plan.words.length:total.maths}</b>}
      </div>
      {closed ? <div className="p3-note"><FileCheck2 aria-hidden/><Text s="C’est fait sur ta feuille. Tu as terminé."/></div> :
        current ? <div key={current+'-'+pos} className="p3-stage">
          {current==='reading' && <Reread reading={plan.reading} cards={desk.type==='cards'} {...action}/>}
          {current==='words' && <>
            <span className="p3-repeat"><Text s="Essai"/> {copies+1} / 3</span>
            <CopyWord desk={desk} word={plan.words[Math.floor(pos/3)]} repetition={copies} last={pos+1===total.words} {...action}/>
          </>}
          {current==='maths' && <Solve item={plan.maths[pos]} last={pos+1===total.maths} cards={desk.type==='cards'} {...action}/>}
        </div> : <>
          {done && <div className="p3-note" role="status"><Check aria-hidden/><Text s="Tu as terminé. Tu peux aussi revoir une activité."/></div>}
          {desk.mode==='choice' && !done && <div className="p3-paper">
            <FileCheck2 aria-hidden size={27}/>
            <div><p><Text s="Feuille ou écran, tu choisis."/></p>
              <p><Text s="Déjà fait sur ta feuille ? Tu as terminé. Rien à refaire ici."/></p></div>
            {!teacher && (!paperConfirm ?
              <button type="button" disabled={busy} onClick={()=>setPaperConfirm(true)}><Text s="Je l’ai fait sur ma feuille"/></button> :
              <div className="p3-controls">
                <button type="button" disabled={busy} onClick={()=>write({kind:'paper',value:true})}><Text s="Confirmer"/></button>
                <button type="button" disabled={busy} onClick={()=>setPaperConfirm(false)}><Text s="Annuler"/></button>
              </div>)}
          </div>}
          {desk.alternate && <p>Si tu as déjà travaillé la lecture ou les mots avec ta classe, garde seulement les maths.</p>}
          <div className="p3-menu">{parts.filter(p=>!user.held.includes(p)).map(p=>{
            const Icon=icons[p], finished=user[p]>=total[p];
            return <button type="button" key={p} data-part={p} disabled={busy}
              onClick={()=>{setPos(finished?0:user[p]);setPart(p);focus();}}>
              <Icon size={28} aria-hidden/><strong><Text s={names[p]}/></strong>
              <span><Text s={finished?'Revoir':user[p]?'Reprendre':descriptions[p]}/></span>
              {finished?<Check aria-hidden/>:<ChevronRight aria-hidden/>}
            </button>;
          })}</div>
        </>}
    </div>}
  </div>;
}

export function HomeworkDesk({desk,save,initialDate}:{desk:Desk;save:Save;initialDate?:string}) {
  const [selected,select]=useState(initialDate || '');
  const dates=desk.plans;
  const current=dates.find(d=>d.date>=desk.today) || dates.at(-1);
  const plan=dates.find(d=>d.date===selected) || current;
  const late=plan && plan.date<desk.today;
  return <ReadingStyle.Provider value={desk}>
    <div className="p3-desk" data-type={desk.type}>
      {desk.teacher && <label className="p3-date">Date à consulter
        <select value={plan?.date||''} onChange={e=>select(e.target.value)}>
          {dates.map(p=><option key={p.date} value={p.date}>{labelDate(p.date)} · S{p.week}</option>)}
        </select>
      </label>}
      {!desk.teacher && dates.length>1 && <div className="p3-controls">
        {[...dates].reverse().map(d=><button type="button" key={d.date} aria-pressed={d.date===plan?.date} onClick={()=>select(d.date)}>
          {d.date<desk.today && <><Text s="Encore disponible"/> · </>}<Text s={labelDate(d.date)}/>
        </button>)}
      </div>}
      {!desk.teacher && late && <p><Text s="Tu peux encore le faire jusqu’au"/> <Text s={labelDate(P3_DATES.find(d=>d.date===plan.date)!.until)}/>.</p>}
      {plan ? <Practice key={plan.date} desk={desk} plan={plan} save={save}/> :
        <div className="p3-panel"><Text s={desk.mode==='paper'?'Tes devoirs sont sur ta feuille. Tu n’as rien à faire sur l’écran.':'Tu n’as rien à faire ici pour le moment.'}/></div>}
    </div>
  </ReadingStyle.Provider>;
}
