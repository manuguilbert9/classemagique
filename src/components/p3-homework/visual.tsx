'use client';

import { Fragment, useState, type ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Calculation } from '@/lib/p3-homework';
import { Text } from './text';
import { Bill, Complement, Deal, Receipt, Stock } from './shop';

const count = (n:number) => Array.from({length:n},(_,i)=>i);
const ink = ['#626772','#197141','#AE2331','#145CA7'];
function Row({children}:{children:ReactNode}) {
  return <div className="p3-row">{children}</div>;
}

function Blocks({value}:{value:number}) {
  const h=Math.floor(value/100),t=Math.floor(value/10)%10,u=value%10;
  return <div className="p3-blocks" role="img" aria-label={[h && h+' plaques de cent',t && t+' barres de dix',u && u+' unités'].filter(Boolean).join(', ')}>
    {h>0 && <span>{count(h).map(i=><i key={i} className="p3-square"/>)}</span>}
    {t>0 && <span>{count(t).map(i=><i key={i} className="p3-bar"/>)}</span>}
    {u>0 && <span className="p3-units">{count(u).map(i=><i key={i}/>)}</span>}
  </div>;
}
function WithBlocks({initial,delta,step,hide}:{initial:number;delta:number;step:number;hide:boolean}) {
  const [join,setJoin] = useState(false);
  const x = initial + (step>0 && delta===20 ? 10 : 0);
  const y = delta===20 ? 10 : delta;
  return <>
    <Row><Blocks value={join? x+y : x}/>{!join && !!y &&
      <><strong>{hide?'?':'+'}</strong><Blocks value={y}/></>}</Row>
    {y>0 && !hide && <button type="button" className="p3-subtle" onClick={()=>setJoin(!join)}>
      <Text s={join ? 'Séparer' : 'Réunir le matériel'}/></button>}
  </>;
}

function Dots({size,boxes=false}:{size:number;boxes?:boolean}) {
  return <span className={'p3-dots'+(boxes?' p3-cubes':'')} role="img" aria-label={String(size)+(boxes?' cubes':' points')}>
    {count(size).map(i=><i key={i}/>)}</span>;
}
function Counter({label,children}:{label:string;children:ReactNode}) {
  const [marked,setMarked] = useState(false);
  return <button type="button" className="p3-counter" aria-pressed={marked} aria-label={label} onClick={()=>setMarked(!marked)}>{children}</button>;
}
function money(n:number) {
  return n>=100 ? (n/100)+' €' : n+' c';
}
function time(t:number) {
  return Math.floor(t/60)+' h '+String(t%60).padStart(2,'0');
}
export function ClockFace({at}:{at:number}) {
  const short=(at%720)*.5,long=(at%60)*6;
  return <svg className="p3-clock" viewBox="0 0 160 160" role="img"
    aria-label={'Petite aiguille '+(at%60 ? 'entre '+Math.floor(at/60)+' et '+(Math.floor(at/60)+1) : 'sur '+Math.floor(at/60))+', grande aiguille sur '+(at%60/5 || 12)}>
    <circle cx="80" cy="80" r="77" fill="white" stroke="#284461" strokeWidth="3"/>
    {count(60).map(i=><line key={i} x1={80} x2={80} y1={6} y2={i%5===0?13:9} stroke="#284461" strokeWidth={i%5===0?2:1} transform={'rotate('+i*6+' 80 80)'}/>)}
    {count(12).map(i=><text key={i} x={80+56*Math.sin(i*Math.PI/6)} y={85-56*Math.cos(i*Math.PI/6)}
       fill="#142D49" textAnchor="middle" fontSize="16" fontWeight="bold">{i||12}</text>)}
    <path d="M80 80V48" stroke="#172F48" strokeWidth={7} strokeLinecap="round" transform={'rotate('+short+' 80 80)'}/>
    <path d="M80 80V34" stroke="#A62936" strokeWidth={3} strokeLinecap="round" transform={'rotate('+long+' 80 80)'}/>
    <circle cx={80} cy={80} r={5} fill="#172F48"/>
  </svg>;
}

function Product({item,step}:{item:Calculation;step:number}) {
  const v=item.visual;
  if (v.kind!=='product') return null;
  const row = (op:string,n:number|string|undefined,style='',ghost=false) => {
    const digits=String(n??'').padStart(3,' ').split('');
    return <div className={'p3-product-line '+style}>
      <span>{op}</span>{digits.map((s,i)=><span key={i} style={{color:ink[i+1]}} className={ghost?'p3-box':''}>{s}</span>)}</div>;
  };
  return <div className="p3-product">
    {row('',v.value)}
    {row('×',v.by)}
    {item.steps.map((q,i)=>{
      const wrong=v.wrong && i===1 && i===step;
      return <Fragment key={i}>{row(i===1?'+':'',i<step?q.answer:wrong?v.value:undefined,
        (i!==1?'p3-product-rule ':'')+(i===step?'p3-current-line':''),i>=step)}</Fragment>;
    })}
  </div>;
}

export function Visual({item,step,large=false}:{item:Calculation;step:number;large?:boolean}) {
  const v=item.visual;
  switch (v.kind) {
    case 'stock':return <Stock counts={v.counts}/>;
    case 'deal':return <Deal v={v} step={step}/>;
    case 'complement':return <Complement v={v}/>;
    case 'receipt':return <Receipt v={v}/>;
    case 'orderBill':return <Bill v={v}/>;
    case 'blocks':return <WithBlocks key={step} initial={v.value} delta={v.delta} step={step} hide={!!v.signFirst && !step}/>;
    case 'sets':
      return <div className={'p3-sets p3-'+v.layout+(large?' p3-large':'')}>
        {v.groups.map((size,i)=><Fragment key={i}>
          {i!==0 && v.layout==='plus' && <b>+</b>}
          {v.layout==='bags' ? <Counter label={'Paquet '+(i+1)+', '+size+' points'}><Dots size={size}/></Counter> :
            <Dots size={size} boxes={large}/>}
        </Fragment>)}</div>;
    case 'hidden':return <Row><Dots size={v.visible} boxes/><b>+</b><span className="p3-cover">?</span><b>= {v.total}</b></Row>;
    case 'fill':return <div className="p3-grid20" role="img" aria-label={v.value+' cartes sur '+v.target+' places'}>
      {count(v.target).map(i=><i key={i} className={i<v.value?'filled':''}/>)}</div>;
    case 'cards':return <Row><strong className="p3-token">{v.value}</strong>
      <b>{v.signFirst && !step?'?':v.delta<0?'−':'+'}</b>
      <span className="p3-cards" role="img" aria-label={Math.abs(v.delta)+' cartes'}>{count(Math.abs(v.delta)).map(i=><i key={i}/>)}</span>
    </Row>;
    case 'place':return <div className="p3-place">
      <Row>{['Milliers','Centaines','Dizaines','Unités'].map((name,i)=>{
        const digit = Number(String(v.value).padStart(4,'0')[i]);
        return <span key={name} className={v.mark===digit?'outlined':''} style={{borderTopColor:ink[i]}}>
          <small><Text s={name}/></small>
          <b style={{color:ink[i]}}>{v.hideNumber?(digit?digit*10**(3-i):'–'):digit}</b></span>;
      })}</Row>{v.delta && <strong>+ {v.delta}</strong>}</div>;
    case 'path':return <Row>{v.boxes.map((s,i)=><Fragment key={i}>{i>0 && <ArrowRight size={20} aria-hidden/>}
      <strong className="p3-token">{s}</strong></Fragment>)}</Row>;
    case 'cash':return <Row>{v.piles.map((pile,j)=><Fragment key={j}>
      {j>0 && v.operator && <b>{v.operator}</b>}
      <div className={'p3-purse'+(pile.length?'':' price')}>
        <strong><Text s={v.labels[j]}/></strong>
        {!!pile.length && <Row>{pile.map((c,i)=><Counter key={i} label={money(c)}>
          <span className={c>=500?'p3-bill':'p3-coin'}>{money(c)}</span></Counter>)}</Row>}
      </div>
    </Fragment>)}</Row>;
    case 'clock':return <div className="p3-clocks">{v.times.map((t,i)=><Fragment key={i}>{i!==0 && <ArrowRight aria-hidden/>}<ClockFace at={t}/></Fragment>)}</div>;
    case 'intervals':return <>{count(v.times.length/2).map(i=><Row key={i}>
      {v.times.length>2 && <b>{i?'B':'A'}</b>}<span>{time(v.times[2*i])}</span><ArrowRight aria-hidden/><span>{time(v.times[2*i+1])}</span>
    </Row>)}</>;
    case 'product':return <Product item={item} step={step}/>;
    case 'band':return <>{v.euros && <strong>{v.start} € + {v.add} €</strong>}<div className="p3-band">{count(21).map(i=><span key={i} className={i===v.start?'here':''}>{i}</span>)}</div></>;
  }
}
