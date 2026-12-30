'use client';

import { useState, type ReactNode } from 'react';
import { Check, ChevronRight, RotateCcw } from 'lucide-react';
import type { Calculation, Desk, Plan, Word } from '@/lib/p3-homework';
import { sameAnswer } from '@/lib/p3-homework';
import { Text, Listen, Model } from './text';
import { Visual } from './visual';

type Advance = {busy:boolean; finish:()=>void};
function Action({busy,finish,s}:{s:string} & Advance) {
  return <button type="button" className="p3-primary" disabled={busy} onClick={finish}><Text s={s}/><ChevronRight size={21} aria-hidden/></button>;
}
function Notice({children}:{children:ReactNode}) {
  return <div role="status" className="p3-note">{children}</div>;
}

export function Reread({reading,cards,busy,finish}:{reading:Plan['reading'];cards:boolean} & Advance) {
  const [line,setLine]=useState(0);
  const [all,setAll]=useState(false);
  const single=!all && reading.lines.length>1;
  const spoken=single ? reading.lines[line] : reading.lines.join(' ');
  return <>
    <h3><Text s={reading.title}/></h3>
    <div className="p3-controls">
      <Listen s={spoken}/>
      {reading.lines.length>1 && <button type="button" onClick={()=>setAll(!all)}>
        <Text s={all?'Une phrase à la fois':'Tout le passage'}/></button>}
    </div>
    <div className={'p3-reading'+(cards?' p3-adult':'')} aria-live="polite">
      {reading.lines.map((s,i)=>!single || i===line ?
        <p key={i}><Text s={s} arcs={reading.arcs?.[i]}/></p> : null)}
    </div>
    {single && <div className="p3-controls">
      <button type="button" disabled={!line} onClick={()=>setLine(line-1)}><Text s="Précédent"/></button>
      <span>{line+1} / {reading.lines.length}</span>
      {line<reading.lines.length-1 && <button type="button" className="p3-primary" onClick={()=>setLine(line+1)}><Text s="Suite"/></button>}
    </div>}
    {(!single || line===reading.lines.length-1) && <>
      {reading.ask && <Notice><p>{reading.ask}</p><Listen s={reading.ask}/><p>Tu peux montrer, raconter ou passer.</p></Notice>}
      <Action busy={busy} finish={finish} s="J’ai lu ou écouté"/>
    </>}
  </>;
}

export function CopyWord({word,desk,repetition,busy,finish,last}:{
  word:Word;desk:Desk;repetition:number;last:boolean;
} & Advance) {
  const cards=desk.type==='cards';
  const [hidden,setHidden]=useState(false);
  const [attempt,setAttempt]=useState('');
  const [tiles,setTiles]=useState<number[]>([]);
  const [checked,setChecked]=useState(false);
  const [help,setHelp]=useState(false);
  const text=cards ? (word.given||'')+tiles.map(i=>word.pool![i]).join('') : attempt;
  const valid=sameAnswer(text,word.text);
  const hasInput=cards ? tiles.length>0 : !!attempt.trim();
  const instruction=cards?'Assemble le mot avec les cartes.':repetition===2?'Essaie de mémoire. Tu peux revoir le mot.':'Lis le mot puis recopie-le.';
  const edit=()=>{setChecked(false);setHelp(false);};
  return <>
    <h3><Text s={instruction}/></h3>
    <div className="p3-controls">
      <Listen s={word.text}/>
      <button type="button" onClick={()=>setHidden(!hidden)}><Text s={hidden?'Revoir le modèle':'Cacher le modèle'}/></button>
    </div>
    {hidden?<div className="p3-model p3-muted"><Text s="Modèle caché"/></div>:<Model word={word}/>}
    <form className="p3-answer" onSubmit={e=>{e.preventDefault();if(!hasInput)return;setChecked(true);setHidden(false);}}>
      {cards ? <>
        <div className="p3-tiles" aria-live="polite">
          {word.given && <b>{word.given}</b>}
          {word.tiles!.map((_,i)=><span key={i}>{tiles[i]===undefined?'…':word.pool![tiles[i]]}</span>)}
        </div>
        <div className="p3-controls">{word.pool!.map((s,i)=>
          <button type="button" key={i} className="p3-tile" disabled={tiles.includes(i)||tiles.length===word.tiles!.length}
            onClick={()=>{edit();setTiles([...tiles,i]);}}>{s}</button>)}
          <button type="button" disabled={!tiles.length} onClick={()=>{edit();setTiles(tiles.slice(0,-1));}}><RotateCcw size={19} aria-hidden/>Effacer</button>
        </div>
      </> : <label><Text s="Mon mot"/>
        <input key={word.text} className={'p3-input'+(desk.type==='cap'?' p3-caps':'')} autoComplete="off" autoCorrect="off"
          autoCapitalize="none" spellCheck={false} value={attempt} maxLength={70} onChange={e=>{edit();setAttempt(e.target.value);}}/>
      </label>}
      {!checked && <button type="submit" className="p3-primary" disabled={!hasInput || busy}><Text s="Vérifier"/></button>}
    </form>
    {checked && valid && <Notice><Check size={21} aria-hidden/><Text s="C’est le même mot."/></Notice>}
    {checked && !valid && <Notice>
      <Text s="Compare avec le modèle. Tu peux corriger ton essai."/>
      <button type="button" onClick={()=>{setChecked(false);setTiles([]);setAttempt('');}}><Text s="Recommencer"/></button>
      <button type="button" onClick={()=>setHelp(true)}><Text s="J’ai comparé"/></button>
    </Notice>}
    {(help || (checked && valid)) && <Action busy={busy} finish={finish} s={last?'Terminer les mots':repetition<2?'Encore une fois':'Mot suivant'}/>}
    {cards && !checked && <button type="button" className="p3-subtle" disabled={busy} onClick={finish}>Avec mes cartes ou avec quelqu’un</button>}
  </>;
}

export function Solve({item,cards,busy,finish,last}:{item:Calculation;cards:boolean;last:boolean} & Advance) {
  const [step,setStep]=useState(0);
  const [input,setInput]=useState('');
  const [checked,setChecked]=useState(false);
  const [showHint,setShowHint]=useState(false);
  const [review,setReview]=useState(false);
  const [example,setExample]=useState(!!item.example);
  const q=item.steps[step];
  const valid=sameAnswer(input,q.answer) || (!!q.unit && /^\d+$/.test(q.answer) &&
    /^\d+$/u.test(input.trim()) && Number(input)===Number(q.answer));
  const worked=review || (checked && valid);
  const end=step===item.steps.length-1;
  function next() {
    if (end) return finish();
    setStep(step+1);setInput('');setChecked(false);setShowHint(false);setReview(false);
  }
  if (example && item.example) return <>
    <h3><Text s="Exemple"/></h3>
    <div className="p3-example"><Text s={item.example}/></div>
    <Listen s={item.example}/>
    <Action busy={false} finish={()=>setExample(false)} s="À mon tour"/>
  </>;
  return <>
    <div className="p3-controls">
      {item.example && <button type="button" onClick={()=>setExample(true)}><Text s="Revoir l’exemple"/></button>}
      <Listen s={q.prompt}/>
    </div>
    <h3 aria-live="polite"><Text s={q.prompt}/></h3>
    <div className="p3-visual"><Visual item={item} step={worked && item.visual.kind==='product'?step+1:step} large={cards}/></div>
    {step>0 && item.visual.kind!=='product' && <p><Text s="Ta première réponse"/> · <b>{item.steps[0].answer} {item.steps[0].unit}</b></p>}
    {q.choices?
      <div className="p3-choices">{q.choices.map(s=>
        <button type="button" key={s} aria-pressed={input===s} disabled={busy || worked}
          onClick={()=>{setInput(s);setChecked(true);setShowHint(false);}}><Text s={s}/></button>)}</div> :
      <form className="p3-answer" onSubmit={e=>{e.preventDefault();if(input.trim())setChecked(true);}}>
        <label><Text s="Ma réponse"/>
          <span className="p3-controls"><input className="p3-input p3-number" type="text" inputMode="numeric"
            autoComplete="off" maxLength={8} value={input} readOnly={worked}
            onChange={e=>{setInput(e.target.value);setChecked(false);}}/>{q.unit && <b>{q.unit}</b>}</span>
        </label>
        {!worked && <button type="submit" className="p3-primary" disabled={busy || !input.trim()}><Text s="Vérifier"/></button>}
      </form>}
    {!worked && !showHint && !checked && <button type="button" className="p3-subtle" onClick={()=>setShowHint(true)}><Text s="Un indice"/></button>}
    {(showHint || checked) && !worked && <Notice>
      <Text s={q.hint}/><Listen s={q.hint}/>
      {checked && <button type="button" onClick={()=>setReview(true)}><Text s="Voir la réponse"/></button>}
    </Notice>}
    {worked && <>
      <Notice>{review?<Text s="À retenir"/>:<Check size={23} aria-hidden/>} <strong><Text s={q.answer}/> {q.unit}</strong></Notice>
      <Action busy={busy} finish={next} s={end?(last?'Terminer les maths':'Exercice suivant'):'Suite'}/>
    </>}
    {cards && !worked && <button type="button" className="p3-subtle" disabled={busy} onClick={next}>Avec mes objets ou avec quelqu’un</button>}
  </>;
}
