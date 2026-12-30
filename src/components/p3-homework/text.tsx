'use client';

import { createContext, Fragment, useContext, useEffect, useState, type CSSProperties } from 'react';
import { Volume2 } from 'lucide-react';
import type { Desk, Inks, Word } from '@/lib/p3-homework';

export const ReadingStyle = createContext<Pick<Desk,'colors'|'palette'|'type'>>({palette:[],type:'script'});
type Ink = Inks[number];
function paint(ink?:Ink):CSSProperties {
  if (!ink) return {};
  const [fg,bg,border,tie] = ink;
  return {color:fg || undefined,backgroundColor:bg || undefined,
    WebkitTextStroke:border ? '0.035em #172334' : fg.toUpperCase()==='#9E9E9E' ? '0.02em #414954' : undefined,
    ...(tie ? {borderBottom:'2px solid #475569',borderRadius:'38%',whiteSpace:'pre'} : {})};
}

export function Text({s,arcs}:{s:string;arcs?:number[][]}) {
  const {colors,palette} = useContext(ReadingStyle);
  const runs = colors?.[s];
  if (!runs && !arcs) return <>{s}</>;
  let end = 0;
  const fragments = (runs || [[s.length,0]]).map(([len,index]) => {
    const start = end;
    end += len;
    return {start,end,style:paint(palette[index])};
  });
  const piece = (a:number,b:number) => fragments.map(({start,end,style}) =>
    end<=a || start>=b ? null : <span key={start} style={style}>{s.slice(Math.max(start,a),Math.min(end,b))}</span>);
  if (!arcs?.length) return <span className="p3-text">{piece(0,s.length)}</span>;
  return <span className="p3-text">{Array.from(s.matchAll(/\s+|\S+/gu),m => {
    const from = m.index!, to = from + m[0].length;
    const joins = arcs.filter(([start]) => start >= from && start < to);
    if (!joins.length) return <Fragment key={from}>{piece(from,to)}</Fragment>;
    let pos = from;
    return <span key={from} style={{whiteSpace:'nowrap'}}>{joins.map(([start,size]) => {
      const prefix = piece(pos,start);
      pos = start+size;
      return <Fragment key={start}>{prefix}<span className="p3-arc">{piece(start,pos)}</span></Fragment>;
    })}{piece(pos,to)}</span>;
  })}</span>;
}

// Peindre des portions de la même composition typographique. Fractionner la
// chaîne avant façonnage interromprait les liaisons de la cursive Marelle.
function Hand({word}:{word:Word}) {
  const {colors,palette} = useContext(ReadingStyle);
  const {cuts,text} = word;
  const runs = colors?.[text];
  let pos = 0;
  return <span className="p3-hand" aria-hidden="true">
    {!cuts || !runs ? text : <>
      <span style={{visibility:'hidden'}}>{text}</span>
      {runs.map(([size,idx],i) => {
        const a = cuts[pos];
        pos += size;
        return <span key={i} style={{...paint(palette[idx]),position:'absolute',inset:0,
          clipPath:'inset(-50% '+(pos===text.length ? -20 : 100-cuts[pos])+'% -50% '+(i===0 ? -20 : a)+'%)'}}>{text}</span>;
      })}
    </>}
  </span>;
}
export function Model({word}:{word:Word}) {
  const {type} = useContext(ReadingStyle);
  const fontSize = type==='double' ? 'min(2rem, '+(Math.min(10,55/word.text.length))+'cqi)' : 'min(2.4rem, 9.2cqi)';
  return <div className="p3-model" style={{fontSize}}><span><Text s={word.text}/></span>{type==='double' && <Hand word={word}/>}</div>;
}

export function Listen({s,alternative=false}:{s:string;alternative?:boolean}) {
  const [fallback,setFallback] = useState(false);
  useEffect(() => {
    setFallback(false);
    // Initialiser le catalogue avant le premier appui. Les productions de
    // l’élève ne sont à lire que par une voix locale.
    window.speechSynthesis?.getVoices();
    return () => { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); };
  },[s]);
  function read() {
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) return setFallback(true);
    const synth=window.speechSynthesis;
    synth.cancel();
    const voices=synth.getVoices();
    const local=voices.find(v=>v.localService && v.lang.toLowerCase().startsWith('fr'));
    if (!local) return setFallback(true);
    const spoken = s.replace(/(\d+) c\b/g,'$1 centimes').replaceAll('×',' fois ').replaceAll('−',' moins ')
      .replaceAll('+',' plus ').replaceAll('=',' égale ').replaceAll('•',', ');
    const msg = new SpeechSynthesisUtterance(spoken===spoken.toUpperCase() ? spoken.toLowerCase() : spoken);
    msg.lang='fr-FR';
    msg.voice=local;
    msg.rate=0.86;
    msg.onerror=e=>{ if (!['canceled','interrupted'].includes(e.error)) setFallback(true); };
    setFallback(false);
    synth.speak(msg);
  }
  return <div className="p3-listen">
    <button type="button" onClick={read}><Volume2 aria-hidden="true" size={21}/><Text s="Écouter"/></button>
    {fallback && <span role="status"><Text s="La voix est indisponible. Tu peux lire avec quelqu’un."/></span>}
    {alternative && fallback && <details>
      <summary><Text s="À lire à deux"/></summary>
      <strong><Text s={s}/></strong>
    </details>}
  </div>;
}
