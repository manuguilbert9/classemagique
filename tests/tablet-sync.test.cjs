// Les services Firebase et les comptes sont simulés en mémoire.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const ts = require('typescript');
const zod = require('zod');

function load(file, deps = {}, globals = {}) {
  const js = ts.transpileModule(fs.readFileSync('src/' + file + '.ts','utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  }).outputText;
  const exports = {};
  vm.runInNewContext(js, {
    exports, Buffer, console, Date, Intl, JSON, crypto:crypto.webcrypto,
    require: name => deps[name] || {}, ...globals,
  });
  return exports;
}

const p3 = load('lib/p3-selection',{zod});
const {parisDate} = load('lib/homework-period');
const session = load('lib/p3-session',{'node:crypto':crypto});
const catalog = {getSkillBySlug: slug => ['deux-actions','phrase-image','coded-path','keyboard-copy'].includes(slug) ? {slug} : undefined};
const now = Date.parse('2027-01-08T10:00:00Z');
const day = 86400000;
function storage() {
  const data = new Map();
  return {get length(){return data.size}, key:n=>[...data.keys()][n],
    getItem:k=>data.get(k)||null, setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
}
const dateAt = time => class extends Date {
  constructor(...args){ super(...(args.length ? args : [time])); }
  static now(){return time;}
};
const selection = {activities:['deux-actions'],path:'un'};
function fixture(time=now){
  const localStorage = storage();
  const student = {
    id:'eleve-demo', name:'Démo', code:'privé', fcmToken:'privé', groupId:'privé', photoURL:'privé',
    misEnAvant:['phrase-image','deux-actions'], levels:{'coded-path':'A','phrase-image':'C'},
    schedule:[{text:'privé'}], nuggets:5,
  };
  const shared = {'@/lib/homework-period':{parisDate},'@/lib/p3-selection':p3,'@/lib/skills':catalog,
    '@/lib/progressive-exercises':{getProgressiveExercise:slug=>['deux-actions','phrase-image'].includes(slug)}};
  const model = load('lib/tablet/model',shared,{localStorage,Date:dateAt(time)});
  const config = {teacher:'adulte',sessionKey:'s'.repeat(48),rows:[{id:student.id, selection}]};
  const env = {CLASSE_MAGIQUE_P3:JSON.stringify(config)};
  const calls = [];
  const scoreStore = new Map([['students/'+student.id,{nuggets:5}]]);
  const firestore = {
    doc:(_db,c,id)=>c+'/'+id, Timestamp:{now:()=>time,fromMillis:t=>t},
    runTransaction:async(_,action)=>action({
      get:async ref=>({exists:()=>scoreStore.has(ref),data:()=>scoreStore.get(ref)}),
      set:(ref,value)=>scoreStore.set(ref,value),update:(ref,value)=>scoreStore.set(ref,{...scoreStore.get(ref),...value}),
    }),
  };
  const {persistResult} = load('services/scores-server',{'firebase/firestore':firestore,'@/lib/nuggets':{calculateNuggets:()=>3}},{Date:dateAt(time)});
  const api = load('app/api/tablette/route',{
    ...shared,zod,'next/server':{NextResponse:{json:(body,options)=>({body,...options})}},
    '@/services/students':{getStudentById:async id=>{calls.push(id);return student}},
    '@/lib/p3-session':session,'@/lib/tablet/model':model,
    '@/services/p3-training':{getTabletTraining:async id=>id===student.id ? [
      {lesson:{week:15,title:'Les objets',activities:[{code:'F1',title:'Le livre'}]}}
    ] : 'unknown'},
    '@/services/scores-server':{persistResult,getScoresForUser:async()=>[
      {skill:'deux-actions',createdAt:new Date(time).toISOString()},
      {skill:'coded-path',createdAt:new Date(time-day).toISOString()},
    ]},
  },{process:{env},Date:dateAt(time)});
  const cookie = session.sessionFor(config.sessionKey,student.id,time-1000);
  async function post(data={},token=cookie,origin='same-origin') {
    const headers = new Headers({'Content-Type':'application/json','Sec-Fetch-Site':origin});
    return api.POST({headers,cookies:{get:()=>({value:token})},text:async()=>JSON.stringify({
      action:'sync',userId:student.id,protocol:1,...data,
    })});
  }
  return {model,localStorage,post,student,calls,scoreStore,config,cookie};
}

test('Tablette · la session signée est obligatoire, y compris avant le début de la période',async()=>{
  for (const time of [now,now-12*day]){
    const f=fixture(time);
    assert.equal((await f.post({},null)).status,401);
    assert.equal((await f.post({userId:'autre'})).status,401);
    assert.equal((await f.post({},session.sessionFor(f.config.sessionKey,f.student.id,time-9*day))).status,401);
    assert.equal((await f.post({},f.cookie,'cross-site')).status,403);
    assert.equal((await f.post({userId:f.config.teacher},session.sessionFor(f.config.sessionKey,f.config.teacher,time))).status,403);
    assert.deepEqual(f.calls,[]);
  }
});

test('Tablette · projection minimale, sélection exacte et expiration de la copie',async()=>{
  const {post,student,model}=fixture();
  const response=await post();
  assert.equal(response.status,200);
  assert.match(response.headers['Cache-Control'],/no-store/);
  const {snapshot}=response.body;
  assert(!JSON.stringify(snapshot).includes('privé'));
  assert.deepEqual([...snapshot.period.activities],[]);
  assert.deepEqual([...snapshot.student.misEnAvant],[]);
  assert.deepEqual([...snapshot.completed],[]);
  assert.deepEqual(Object.keys(snapshot.student.levels),[]);
  assert(!model.runsInClassroom('coded-path',snapshot.period));
  assert.equal(snapshot.training[0].lesson.title,'Les objets');
  const valid=patch=>model.validSnapshot({...snapshot,...patch},student.id,now);
  assert(!valid({training:undefined}));
  assert(!valid({training:[{...snapshot.training[0],roster:[]}]}));
  assert(!valid({training:[{lesson:{week:15,activities:[{reserve:true}]}}]}));
  assert(!valid({training:[...snapshot.training,{lesson:{week:16,activities:[]}}]}));
  assert(!valid({period:selection}));
  assert(!model.runsInClassroom('phrase-image',snapshot.period));
  assert(model.saveSnapshot('appareil',snapshot));
  assert(model.readSnapshot('appareil',student.id));
  assert(!model.readSnapshot('autre',student.id));
  assert(!model.readSnapshot('appareil','autre'));
  assert(!model.validSnapshot(snapshot,student.id,snapshot.expires));
  assert(!model.validSnapshot(snapshot,student.id,now-2*day));
  const before=fixture(Date.parse('2027-01-03T22:30:00Z'));
  const early=(await before.post()).body.snapshot;
  assert.equal(early.period,null);
  assert(!before.model.validSnapshot(early,student.id,Date.parse('2027-01-03T23:00:01Z')));
});

test('Tablette · deux transmissions, une seule transaction utile, date et essais conservés',async()=>{
  const {post,student,scoreStore}=fixture();
  const data={sessionId:crypto.randomUUID(),userId:student.id,score:75,context:'classroom',
    skill:'deux-actions',completedAt:now-day,details:[{question:'Q1',correctAnswer:'A',userAnswer:'A',status:'corrected',mistakes:['B']}]};
  for(let i=0;i<2;i++){
    const response=await post({action:'score',data});
    assert.equal(response.status,200);
    assert.equal(response.body.sessionId,data.sessionId);
  }
  const score=scoreStore.get('scores/'+data.sessionId);
  assert.equal(score.createdAt,now-day);
  assert.equal(score.details[0].status,'corrected');
  assert.equal(score.details[0].mistakes[0],'B');
  assert.equal(scoreStore.size,2);
  assert.equal(scoreStore.get('students/'+student.id).nuggets,8);
  for(const change of [{score:101},{skill:'phrase-image'},{userId:'autre'},{context:'homework'},{completedAt:now+day},{sessionId:'sans-identifiant'}]){
    assert.equal((await post({action:'score',data:{...data,...change}})).status,422);
  }
  assert.equal(scoreStore.size,2);
});

test('Tablette · stockage saturé, reprise simultanée et isolation des résultats',async()=>{
  const localStorage=storage();
  const globals={window:{},localStorage};
  const loadQueue=()=>load('lib/result-outbox',{},globals);
  const failed=async()=>{throw new Error('test')};
  const data={userId:'a',sessionId:crypto.randomUUID(),skill:'x',score:0};
  const a=loadQueue();
  const write=localStorage.setItem;
  localStorage.setItem=()=>{throw new Error('full')};
  const lost=await a.enqueueResult(data,failed,true);
  assert(!lost.success && !lost.queued);
  localStorage.setItem=write;
  const queued=await a.enqueueResult(data,failed,true);
  assert(!queued.success && queued.queued);
  assert.equal(localStorage.length,1);
  const b=loadQueue();
  assert.equal(b.getPendingResults('a').length,0);
  assert.equal(b.getPendingResults('b',true).length,0);
  const calls=[];
  const persist=async entry=>{calls.push(entry.sessionId); return {success:true}};
  await Promise.all([b.retryResults('a',persist,true),b.retryResults('a',persist,true)]);
  assert.deepEqual(calls,[data.sessionId]);
  assert.equal(localStorage.length,0);
});

test('Tablette · la préparation du stock ne modifie aucun curseur',async()=>{
  let state;
  const firestore={doc:()=>1, runTransaction:async(_,fn)=>fn({
    get:async()=>({exists:()=>!!state,data:()=>state}),
    set:(_,data)=>{state=data},
    update:(_,patch)=>{for(const [k,v] of Object.entries(patch)){
      if (k.startsWith('cursors.')) state.cursors[k.slice(8)]=v;
      else state[k]=v;
    }},
  })};
  const bank=load('services/exercise-pool',{
    'firebase/firestore':firestore,'@/lib/school-day':{getSchoolDay:()=> '2027-01-03'},
    '@/lib/exercise-content-registry':{POOLED_GENERATORS:{test:async ({count})=>Array.from({length:count},(_,i)=>({number:i}))}},
  });
  const series=async previewOnly=>structuredClone(await bank.getPooledContent('test',3,{studentId:'demo',previewOnly}));
  const first=await series(true);
  assert.equal(Object.keys(state.cursors).length,0);
  assert.deepEqual(await series(false),first);
  assert.deepEqual(Object.values(state.cursors),[3]);
  const second=await series(true);
  assert.deepEqual(Object.values(state.cursors),[3]);
  assert.deepEqual(await series(true),second);
  assert.deepEqual(await series(false),second);
  assert.deepEqual(Object.values(state.cursors),[6]);
});
