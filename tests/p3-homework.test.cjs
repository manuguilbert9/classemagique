// Comptes et exercices fictifs, sans accès réseau.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const zlib = require('node:zlib');
const crypto = require('node:crypto');

function load(file, deps={}, env={}, time={}) {
  const js=ts.transpileModule(fs.readFileSync('src/'+file+'.ts','utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText;
  const module={exports:{}};
  class Clock extends Date {
    constructor(...args){ super(...(args.length?args:[time.now])); }
  }
  vm.runInNewContext(js, {module,exports:module.exports,Date:Clock,Intl,Buffer,process:{env},require:n=>deps[n]||{}});
  return module.exports;
}
const hw=load('lib/p3-homework');
const sess=load('lib/p3-session',{'node:crypto':crypto});
const record=load('lib/p3-homework-record',{'node:crypto':crypto,'node:zlib':zlib,zod:require('zod'),'./p3-homework':hw});
const plan=({date,week})=>({
  date,week,words:[{text:'rose'},{text:'ligne'}],reading:{title:'Relire',lines:['Lecture '+date]},
  maths:Array.from({length:3},()=>({visual:{kind:'path',boxes:['1','+1','?']},steps:[{answer:'2',prompt:'Combien ?',hint:'Avance.'}]})),
});
const pack={
  version:1,key:'7'.repeat(64),palette:[],labels:['Encore disponible'],
  rows:['screen','paper','choice'].map(mode=>({
    mode,id:mode,type:'script',plans:hw.P3_DATES.map(plan),
    colors:Object.fromEntries(hw.P3_DATES.map(d=>['Lecture '+d.date,[[8,1]]])),
  })),
};
function service(){
  const cfg={teacher:'prof',sessionKey:'s'.repeat(64),rows:pack.rows.map(({id})=>({id,selection:{activities:[]}}))};
  const env={CLASSE_MAGIQUE_P3:JSON.stringify(cfg),CLASSE_MAGIQUE_DEVOIRS_P3:zlib.brotliCompressSync(Buffer.from(JSON.stringify(pack))).toString('base64')};
  const time={now:'2027-01-05T16:00:00Z'};
  const db=new Map();
  let cookie;
  const login=id=>{cookie=sess.sessionFor(cfg.sessionKey,id,Date.parse(time.now));};
  const read=async ref=>({data:()=>db.get(ref)});
  const actions=load('services/p3-homework',{
    'next/headers':{cookies:async()=>({get:()=>({value:cookie})})},
    'firebase/firestore':{doc:(_,coll,name)=>coll+'/'+name,getDocFromServer:read,
      runTransaction:(_,fn)=>fn({get:read,set:(ref,value)=>db.set(ref,value)})},
    '@/lib/p3-selection':load('lib/p3-selection',{zod:require('zod')}),
    '@/lib/p3-homework':hw,'@/lib/p3-homework-record':record,'@/lib/p3-session':sess,
  },env,time);
  return {...actions,env,time,db,login};
}

test('13 échéances et 4 jours de souplesse, même aux changements de semaine et de mois',()=>{
  assert.equal(hw.P3_DATES.map(d=>d.date.slice(5)).join(' '),'01-07 01-11 01-14 01-18 01-21 01-25 01-28 02-01 02-04 02-08 02-11 02-15 02-18');
  assert.equal(hw.LAST_HOMEWORK_DAY,'2027-02-22');
  for(const [i,d] of hw.P3_DATES.entries()){
    const has=(date,time)=>hw.availableDates(new Date(date+'T'+time+'Z')).some(t=>t.date===d.date);
    assert.equal(new Date(d.opens).getUTCDay(),i%2?5:2);
    assert.equal(d.week,15+Math.floor(i/2));
    assert.equal(has(d.opens,'15:59:59'),false);
    assert.equal(has(d.opens,'16:00:00'),true);
    assert.equal(has(d.date,'07:00:00'),true);
    assert.equal(has(d.until,'22:59:59'),true);
    assert.equal(has(d.until,'23:00:00'),false);
  }
  assert.equal(hw.availableDates(new Date('2027-01-08T17:00:00Z')).length,2);
});
test('Une seule identité, aucune séance future, y compris dans les graphies colorées',async()=>{
  const {login,getP3Desk,saveP3Step,env,db}=service();
  assert.equal(await getP3Desk('choice','choice'),'reconnect');
  login('choice');
  const desk=await getP3Desk('choice','choice');
  assert.equal(desk.plans.length,1);
  assert.equal(desk.plans[0].date,'2027-01-07');
  assert.equal(JSON.stringify(desk).includes('Lecture 2027-01-11'),false);
  assert.equal(await getP3Desk('choice','screen'),'unknown');
  assert.equal(await getP3Desk('prof','screen'),'reconnect');
  assert.equal(await saveP3Step('choice','choice','2027-01-11',{kind:'paper',value:true}),null);
  assert.equal(db.size,0);
  env.CLASSE_MAGIQUE_DEVOIRS_P3='';
  assert.equal(await getP3Desk('choice','choice'),'unavailable');
});
test('Feuille seule, choix de la feuille, consultation et suspension par l’enseignant',async()=>{
  const {login,getP3Desk,getP3Check,saveP3Step,db}=service();
  const day='2027-01-07',paper={kind:'paper',value:true},reading={kind:'advance',part:'reading',count:1};
  login('paper');
  assert.equal(await getP3Check('prof',day),null);
  assert.equal(await getP3Check('paper',day),null);
  assert.equal((await getP3Desk('paper','paper')).plans.length,0);
  assert.equal(await saveP3Step('paper','paper',day,reading),null);
  login('screen');
  assert.equal(await saveP3Step('screen','screen',day,paper),null);
  login('choice');
  assert.equal((await saveP3Step('choice','choice',day,paper)).paper,true);
  assert.equal(await saveP3Step('choice','choice',day,reading),null);
  login('prof');
  assert.equal((await getP3Desk('prof','choice')).saved[day].paper,true);
  assert.equal((await getP3Desk('prof','paper')).plans.length,13);
  assert.equal(await saveP3Step('prof','screen',day,reading),null);
  assert.equal((await saveP3Step('prof','paper',day,paper)).paper,true);
  const hold={kind:'hold',part:'reading',value:true};
  await saveP3Step('prof','screen',day,hold);
  const privateRows=await getP3Check('prof',day);
  assert.equal(privateRows.length,3);
  assert.equal(privateRows.find(r=>r.id==='paper').paper,true);
  assert.equal(privateRows.find(r=>r.id==='screen').resume.reading,'Suspendu');
  assert.equal(JSON.stringify(privateRows).includes('Lecture 2027'),false);
  login('screen');
  assert.equal(await saveP3Step('screen','screen',day,hold),null);
  assert.equal(await saveP3Step('screen','screen',day,reading),null);
  assert.ok(!JSON.stringify(await getP3Desk('screen','screen')).includes('Lecture 2027-01-07'));
  assert.equal(db.size,3);
  for(const [ref,value] of db){
    assert.match(ref,/^p3Homework\/[a-f0-9]{64}$/);
    assert.ok(!JSON.stringify(value).includes(day));
  }
});
test('Reprise non régressive aux trois essais par mot, enregistrement atomique, date limite',async()=>{
  const {time,login,saveP3Step,getP3Desk}=service();
  login('screen');
  const next=(count,part='words')=>saveP3Step('screen','screen','2027-01-07',{kind:'advance',part,count});
  for(const n of [0,2,100,1.5])assert.equal(await next(n),null);
  for(let n=1;n<=6;n++)assert.equal((await next(n)).words,n);
  assert.equal((await next(3)).words,6);
  assert.equal(await next(7),null);
  assert.equal((await getP3Desk('screen','screen')).saved['2027-01-07'].words,6);
  time.now='2027-01-11T22:59:59Z';
  for(let n=1;n<=3;n++)assert.equal((await next(n,'maths')).maths,n);
  time.now='2027-01-11T23:00:00Z';
  assert.equal(await next(1,'reading'),null);
});
test('Accents et espaces, conservation des repères après relecture du document',()=>{
  assert.equal(hw.sameAnswer('  ELLE  joue ','elle joue'),true);
  assert.equal(hw.sameAnswer('ecole','ÉCOLE'),false);
  assert.equal(hw.sameAnswer('e\u0301cole','ÉCOLE'),true);
  const a=record.recordFor(pack.key,'screen');
  const states=Object.fromEntries(hw.P3_DATES.map(d=>[d.date,{...hw.emptySaved(),words:15,maths:3,held:hw.parts}]));
  const doc=a.seal(states);
  assert.equal(JSON.stringify(a.read(doc)),JSON.stringify(states));
});
