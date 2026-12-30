// Connexions fictives. Ces tests n'initialisent jamais Firebase.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, dependencies = {}, env = {}) {
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText;
  const module = {exports:{}};
  vm.runInNewContext(js, {
    module, exports:module.exports, console, process:{env}, Date, Buffer, Intl,
    require: name => dependencies[name] || {},
  });
  return module.exports;
}
function fixture() {
  const config = { teacher:'prof',sessionKey:'s'.repeat(64),rows:[
    {id:'test-1',selection:{activities:['phrase-image']}},
    {id:'test-2',selection:{activities:[],sums:'dix'}},
  ] };
  const env = {NODE_ENV:'production',CLASSE_MAGIQUE_P3:JSON.stringify(config)};
  const jar = new Map();
  const clock = {time: '2027-01-03T22:59:59Z'};
  const {parisDate}=load('src/lib/homework-period.ts');
  const dependencies = {
    'next/headers': {cookies: async()=>({
      get:key=>jar.get(key), set:(key,value,opts)=>jar.set(key,{value,...opts}),delete:key=>jar.delete(key),
    })},
    '@/lib/p3-selection':load('src/lib/p3-selection.ts',{zod:require('zod')}),
    '@/lib/p3-session':load('src/lib/p3-session.ts',{'node:crypto':require('node:crypto')}),
    '@/lib/p3-homework':load('src/lib/p3-homework.ts'),
    '@/lib/homework-period':{parisDate:()=>parisDate(new Date(clock.time))},
    'firebase/firestore':{collection:()=>({}),getDocs:async()=>({empty:false,docs:
      ['test-1','test-2','prof','inconnu'].map(id=>({id,data:()=>({name:id,code:'exemple'})}))
    })},
  };
  return {jar,clock,env, ...load('src/services/p3.ts',dependencies,env),...load('src/services/students.ts',dependencies,env)};
}

test('P3 · les archives restent fermées aux visiteurs même hors période',async()=>{
  const {clock,currentPeriodSelection} = fixture();
  assert.equal((await currentPeriodSelection(null)).activities.length,0);
  for(const time of ['2027-01-03T23:00:00Z','2027-02-19T22:59:59Z']){
    clock.time=time;
    assert.equal((await currentPeriodSelection(null)).activities.length,0);
  }
  clock.time='2027-02-19T23:00:00Z';
  assert.equal((await currentPeriodSelection(null)).activities.length,0);
});

test('P3 · connexion, changement de compte, enseignant, déconnexion et configuration absente',async()=>{
  const {jar,clock,env,loginStudent,currentPeriodSelection,endPeriodSession}=fixture();
  clock.time='2027-01-04T08:30:00Z';
  assert.equal(await currentPeriodSelection('test-1'),'reconnect');
  assert.equal(await loginStudent('test-1','incorrect'),null);
  assert.equal(jar.size,0);
  for(const id of ['test-1','test-2','inconnu','prof']){
    const user=await loginStudent(id,'exemple');
    assert.equal(user.id,id);
    const cookie=jar.get('__session');
    assert.ok(cookie.httpOnly && cookie.secure && cookie.sameSite==='strict');
    const result=await currentPeriodSelection(id);
    if(id==='test-1')assert.equal(result.activities.join(','),'writing-notebook');
    if(id==='test-2'){
      assert.equal(result.activities.join(','),'writing-notebook');
      assert.equal(result.sums,undefined);
      assert.equal(await currentPeriodSelection('test-1'),'reconnect');
    }
    if(id==='inconnu')assert.equal(result.activities.length,0);
    if(id==='prof')assert.equal(result,null);
  }
  await endPeriodSession();
  assert.equal(jar.size,0);
  assert.equal(await currentPeriodSelection('prof'),'reconnect');
  env.CLASSE_MAGIQUE_P3='';
  assert.equal((await currentPeriodSelection('test-1')).activities.length,0);
});
