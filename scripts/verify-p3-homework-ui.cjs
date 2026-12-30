// Lancer après le build. État de test isolé, sans authentification ni accès à Firebase.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const esbuild=require('esbuild');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
const out=path.join(root,'.next','test-p3-homework');
const services={
  'next/link':'export default function Link({href,children}){return <a href={href}>{children}</a>}',
  '@/context/user-context':`import {createContext} from 'react';
    const id=location.search.slice(1);
    export const UserContext=createContext({student:{id,name:id==='teacher'?'M. Manu':id,groupId:'g'},isLoading:false});`,
  '@/services/students':`export const getStudents=async()=>['paper','choice','screen'].map(id=>({id,name:id,groupId:'g'}));`,
  '@/services/homework':`export async function getHomeworkForStudent(){throw Error('ancienne fiche inattendue')}
    export async function getHomeworkResultsForUser(){return []}`,
  '@/services/homework-feedback':`export async function getHomeworkFeedback(){return []}`,
  '@/components/homework-plan-card':`export const HomeworkPlanCard=()=>null;`,
  '@/services/p3-homework':`import {availableDates,P3_DATES,parisClock,emptySaved,updateSaved} from '@/lib/p3-homework';
    const progress=(id,date)=>JSON.parse(sessionStorage.getItem(id+date)||'null')||emptySaved();
    const sample=d=>({...d,reading:{title:'En classe',lines:['Il pleut.','Le sol est mouillé.']},
      words:[{text:'rose'},{text:'midi'}],maths:[4,7,9].map(n=>({example:'1 + 1 = 2',
        visual:{kind:'blocks',value:n,delta:10},steps:[{prompt:n+' + 10 = ?',choices:[String(n+1),String(n+10)],answer:String(n+10),hint:'Ajoute une dizaine.'}]}))});
    export async function getP3Check(actor,d){
      return ['paper','choice','screen'].map(id=>({id,mode:id,paper:progress(id,d).paper,resume:{reading:'—',words:'—',maths:'—'}}))
    }
    export async function getP3Desk(actor,target){
      const teacher=actor==='teacher',today=parisClock(new Date()).slice(0,10);
      const plans=(teacher?P3_DATES:target==='paper'?[]:availableDates(new Date())).map(sample);
      return {type:'double',mode:target,teacher,today,plans,palette:[],saved:Object.fromEntries(plans.map(d=>[d.date,progress(target,d.date)]))};
    }
    export async function saveP3Step(actor,target,date,change){
      if(window.offline)return null;
      const result=updateSaved({mode:target},sample({date}),progress(target,date),change,actor==='teacher');
      if(!result)throw new Error('mutation refusée');
      sessionStorage.setItem(target+date,JSON.stringify(result));return result;
    }`,
};
async function run(){
  fs.mkdirSync(out,{recursive:true});
  await esbuild.build({
    stdin:{contents:`import {createRoot} from 'react-dom/client';import Page from '@/app/devoirs/page';
      createRoot(document.querySelector('main')).render(<Page/>);`,loader:'tsx',resolveDir:root},
    outfile:path.join(out,'app.js'),bundle:true,external:['/fonts/*'],platform:'browser',jsx:'automatic',
    define:{'process.env.NODE_ENV':'"production"'},tsconfig:path.join(root,'tsconfig.json'),plugins:[{name:'fixture',setup(build){
      build.onResolve({filter:/.*/},({path})=>Object.hasOwn(services,path)?{path,namespace:'mock'}:undefined);
      build.onLoad({filter:/.*/,namespace:'mock'},({path})=>({contents:services[path],resolveDir:root,loader:'tsx'}));
    }}],
  });
  const css=[];
  function gather(dir){
    for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
      const f=path.join(dir,entry.name);
      if(entry.isDirectory())gather(f);
      else if(f.endsWith('.css'))css.push(fs.readFileSync(f,'utf8'));
    }
  }
  gather(path.join(root,'.next/static'));
  const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chrome',headless:true});
  const errors=[];
  try {
    const page=await browser.newPage({viewport:{width:360,height:800},timezoneId:'America/New_York'});
    page.setDefaultTimeout(5000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',async r=>{
      const u=new URL(r.request().url());
      if(u.host!=='classe.invalid')return r.abort();
      if(u.pathname==='/app.js')return r.fulfill({path:path.join(out,'app.js'),contentType:'text/javascript'});
      if(u.pathname==='/fonts/marelle-baton.woff2')return r.fulfill({path:path.join(root,'public/fonts/marelle-baton.woff2'),contentType:'font/woff2'});
      if(u.pathname!=='/devoirs')return r.abort();
      await r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="fr"><meta charset="utf-8"><style>'+css.join('\n')+'</style><main></main><script src="/app.js"></script></html>'});
    });
    const go=id=>page.goto('https://classe.invalid/devoirs?'+id);
    const button=name=>page.getByRole('button',{name,exact:true});
    const part=name=>page.locator('[data-part="'+name+'"]').click();
    const wait=text=>page.getByText(text,{exact:false}).first().waitFor();
    await page.clock.install({time:new Date('2027-01-05T15:59:10Z')});
    await go('screen');await wait('pour le moment');
    await page.clock.fastForward(61000);await wait('Pour jeudi 7 janvier');
    await part('words');
    await page.locator('.p3-input').fill('rose');await button('Vérifier').click();
    await page.evaluate(()=>window.offline=true);await button('Encore une fois').click();
    await wait('sauvegarde a échoué');assert.equal(await page.locator('.p3-input').inputValue(),'rose');
    await page.evaluate(()=>window.offline=false);await button('Encore une fois').click();
    await wait('Essai 2');await page.reload();await part('words');await wait('Essai 2');
    assert.equal(await page.locator('.p3-hand').innerText(),'rose');
    await button('Retour').click();await part('maths');await button('À mon tour').click();
    await button('5').click();await wait('Ajoute une dizaine.');
    await button('14').click();await button('Exercice suivant').click();await wait('2 / 3');
    await page.clock.fastForward(3*86400000);
    await go('choice');await wait('Pour lundi 11 janvier');await wait('Encore disponible');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
    await page.screenshot({path:path.join(out,'choix.png'),fullPage:true});
    await button('Je l’ai fait sur ma feuille').click();await button('Confirmer').click();
    await wait('C’est fait sur ta feuille');await page.reload();await wait('Tu as terminé.');
    assert.equal(await page.locator('[data-part]').count(),0);
    await go('paper');await wait('Tes devoirs sont sur ta feuille');
    assert.equal(await page.locator('[data-part]').count(),0);
    await page.setViewportSize({width:1060,height:910});
    await go('teacher');await button('Afficher le suivi privé').click();await wait('Fait sur feuille');
    await button('paper').click();await wait('Papier uniquement');await button('Marquer fait sur feuille').click();
    await wait('Annuler la mention');
    await page.getByLabel('Voir comme un élève').selectOption('choice');
    await page.getByLabel('Date à consulter').selectOption('2027-02-18');
    await part('reading');await button('Suite').click();await button('J’ai lu ou écouté').click();
    await wait('Revoir');assert.equal(await page.evaluate(()=>sessionStorage.getItem('choice2027-02-18')),null);
    await page.getByText('Voir le suivi ou suspendre une partie').click();
    await button('Suspendre · Maths').click();await wait('Rétablir · Maths');
    await page.screenshot({path:path.join(out,'consultation.png'),fullPage:true});
    assert.deepEqual(errors,[]);
    console.log('Ouverture, fuseau, interruption, rattrapage, feuille, simulation et vérification privée validés.');
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e.message.slice(0,900));process.exitCode=1;});
