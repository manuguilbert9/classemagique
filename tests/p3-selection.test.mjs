import test from 'node:test';
import assert from 'node:assert/strict';
import { sessionFor, sessionIsCurrent, SESSION_MAX_AGE } from '../src/lib/p3-session.ts';
import { inP3, parseP3Config, resolveP3, p3Slugs, canOpen, p3Homework } from '../src/lib/p3-selection.ts';
import { periodSums, periodPlaces, periodMoney, priceLabel, periodPaths, periodChange,
  periodNouns, periodPronoun, periodOperation, shortEvidence } from '../src/lib/p3-practice.ts';
import { findShortestPath } from '../src/lib/exercise-content/chemin-code.ts';
import { compareCollections } from '../src/lib/progressive/early-data.ts';

const selection = {activities:['writing-notebook','accord-reparer'], sums:'dix', path:'trois'};
const a = {id:'test-1', selection};
const key = 'x'.repeat(64);
const data = (...rows) => JSON.stringify({teacher:'teacher',sessionKey:key,rows});
test('P3 · bornes inclusives et dates de devoir valides', () => {
  for (const day of ['2027-01-03','2027-02-20','2027-01-32','2027-02-00','2027-02-017','2027-02-1','2027-01-15T10:00:00Z']) assert.equal(inP3(day),false);
  for (const day of ['2027-01-04','2027-01-31','2027-02-01','2027-02-19']) assert.equal(inP3(day),true);
});

test('P3 · correspondance stricte par identifiant, pas de données nominatives renvoyées', () => {
  const valid = parseP3Config(data(a));
  assert.deepEqual(resolveP3(valid,a.id),selection);
  assert.deepEqual(resolveP3(valid,'test-2'),{activities:[]});
  assert.equal(resolveP3(valid,'teacher'),null);
  for(const raw of [undefined, '', '{}', 'erreur', data(a, a), data({...a,id:'teacher'}), data({...a,name:'Exemple'}),
    data({...a,selection:{activities:['spelling']}}),data({...a,selection:{activities:['mental-calculation']}}),
    data({...a,selection:{activities:[],path:'labyrinthe'}}),data({...a,selection:{...selection,level:'C'}})]) {
    assert.deepEqual(p3Slugs(resolveP3(parseP3Config(raw),a.id)),[]);
  }
});

test('P3 · seule la session courante reçoit sa sélection', () => {
  const now=Date.parse('2027-01-05T12:00:00Z');
  const cookie=sessionFor(key,a.id,now);
  assert.equal(sessionIsCurrent(key,a.id,cookie,now+1),true);
  assert.equal(sessionIsCurrent(key,'test-2',cookie,now),false);
  assert.equal(sessionIsCurrent(key,a.id,undefined,now),false);
  assert.equal(sessionIsCurrent(key,a.id,cookie,now+SESSION_MAX_AGE*1000),false);
});

test('P3 · un lien, un outil et une ancienne affectation ne contournent pas la sélection', () => {
  assert.deepEqual(p3Slugs(selection),['writing-notebook','accord-reparer','mental-calculation','coded-path']);
  assert.equal(canOpen(null,'spelling'),true);
  assert.equal(canOpen(undefined,'accord-reparer'),false);
  assert.equal(canOpen(selection,'spelling'),false);
  assert.equal(canOpen(selection,'writing-notebook'),true);
  assert.equal(canOpen(selection,'writing-notebook','2027-01-17'),false);
  assert.equal(canOpen(selection,'mental-calculation','2026-12-17'),false);
  assert.equal(canOpen(selection,'mental-calculation',null),false);
  const assignment = {francais:'accord-reparer',maths:'calendar',orthographe:'ancienne',notes:'archives'};
  const items = [{date:'2027-01-17',assignment},{date:'2027-01-18',assignment:{...assignment,plan:{week:12}}},
    {date:'2026-12-17',assignment},{date:'2027-01-19',assignment:{...assignment,francais:'spelling'}}];
  assert.deepEqual(p3Homework(items,selection),[{date:'2027-01-17',assignment:{francais:'accord-reparer',maths:null}}]);
  assert.equal(items[0].assignment.maths,'calendar');
  assert.equal(items[0].assignment.notes,'archives');
});

test('P3 · les nombres et la correction sont indépendants du niveau historique', () => {
  for (const preset of ['bande','dix','dix-70','passage-centaine','rangs','petits-ajouts']) {
    const questions = periodSums(preset,'D');
    assert.equal(questions.length,4);
    for(const {question,answer} of questions){
      const [a,b]=question.split(' + ').map(Number);
      assert.equal(a+b,+answer);
      if (preset === 'bande') assert.ok(a>=11 && a<=17 && [2,3].includes(b) && a+b<=20);
      if (preset.startsWith('dix')) assert.ok(a+b<100 && b===10);
      if (preset === 'dix-70') assert.ok(a>=70 && a<90);
      if (preset === 'passage-centaine') assert.equal(Math.floor(a/100)+1,Math.floor(+answer/100));
      if (preset === 'rangs') assert.ok([10,100].includes(b) && a>=1000);
      if (preset === 'petits-ajouts') assert.ok(a+b<=30);
    }
  }
  for(const preset of ['dizaines','vers-80','centaines','zeros']) {
    for(const q of periodPlaces(preset,'D')){
      const {number,columns,decomposition}=JSON.parse(q.description);
      assert.deepEqual(columns,['M','C','D','U'].slice(-String(number).length));
      assert.equal(columns.map(k=>decomposition[k]).join(''),String(number));
      if(preset==='zeros') assert.ok(number>=1000 && /0/.test(String(number).slice(1,-1)));
      if(preset==='dizaines' || preset==='vers-80') assert.ok(number<100);
      if(preset==='centaines') assert.ok(number>=100 && number<1000);
    }
  }
});

test('P3 · chaque somme ou complément se compose avec la seule caisse affichée', () => {
  function realizable(coins, target) {
    const reached = new Set([0]);
    for (let i=0;i<target;i++) if (reached.has(i)) for (const coin of coins) reached.add(i+coin);
    return reached.has(target);
  }
  for(const key of ['euros','vingt-centimes','cent-centimes','prix']){
    const {coins,targets}=periodMoney(key);
    for(const target of targets) assert.ok(realizable(coins,target));
    if(key==='euros') assert.ok(coins.every(c=>c%100===0));
    if(key==='vingt-centimes') assert.deepEqual(coins,[20]);
    if(key==='cent-centimes') assert.ok(coins.every(c=>c<100));
  }
  const currency=[1,2,5,10,20,50,100,200,500,1000,2000].map(c=>({name:String(c),value:c/100,image:'fixture'}));
  for (const key of ['complement','achats','mixte']) for (const q of periodChange(key,currency)){
    const target=Math.round(q.targetAmount*100);
    assert.equal(target+Math.round(q.cost*100),q.paymentImages.reduce((s,c)=>s+Number(c.name),0));
    assert.ok(realizable(q.items.map(c=>Number(c.name)),target));
    if(Number.isInteger(q.cost))assert.ok(q.items.every(c=>c.value>=1));
  }
  assert.equal(priceLabel(2.4),'2 € 40 c');
  assert.equal(priceLabel(0.2),'20 c');
  assert.equal(priceLabel(12),'12 €');
});

test('P3 · pion, drapeau et longueur minimale de chaque code',()=>{
  const counts={un:[1,1],progressif:[1,2],deux:[2,2],trois:[3,3],'trois-quatre':[3,4],quatre:[4,4]};
  for(const [key,expected] of Object.entries(counts)) {
    const paths=periodPaths(key);
    assert.deepEqual(paths.map(p=>findShortestPath(p.grid,p.playerStart,p.keyPos).length-1),expected);
    for(const {grid} of paths) {
      assert.ok(grid.length<=3 && grid[0].length<=3);
      assert.ok(grid.flat().every(tile=>!['wall','trap'].includes(tile)));
    }
  }
});
test('P3 · séries de langue courtes, ajouts et retraits vérifiables',()=>{
  for(const item of periodNouns('la')) assert.match(item,/^LA \[[A-Z]+\]$/);
  for(let i=0;i<4;i++) {
    for(const key of ['il','elle','personnages']) {
      const q=periodPronoun(key,i);
      if(key!=='personnages')assert.equal(q.pronoun.toLowerCase(),key);
      assert.ok(q.sentences[q.evidence].includes(q.answer));
      assert.equal(q.sentences.length,2);
    }
    assert.equal(shortEvidence[i].sentences.length,2);
    const comparison=compareCollections(i,true);
    assert.ok([comparison.left,comparison.right].every(n=>[4,5].includes(n)));
    for(const key of ['petits','dizaine']) {
      const q=periodOperation(key,i);
      assert.equal(q.result,q.start+(q.sign==='+'?q.change:-q.change));
    }
  }
  assert.equal(compareCollections(0).left,2);
});
