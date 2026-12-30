// Après npm run build. Une classe fictive, aucun accès réseau ni compte réel.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const out = path.join(root, '.next', 'test-teacher');
const services = {
  'next/link':
    'export default function Link({href,prefetch,children,...rest}){return <a href={href} {...rest}>{children}</a>}',
  'next/navigation': `const router={replace:path=>location.replace(path)};
  export const useRouter=()=>router;
  export const usePathname=()=>location.pathname;`,
  '@/context/user-context': `import {createContext} from 'react';
  if(location.search==='?child')sessionStorage.child='yes';
 const student=location.search==='?visitor'?null:{id:location.search==='?child'?'child':'teacher',name:'Prof'};
  export const UserContext=createContext({student,isLoading:false,setStudent:()=>{}});`,
  '@/context/period-context':
    'export const usePeriod=()=>location.search||sessionStorage.left||sessionStorage.child?{activities:[]}:null',
  '@/context/theme-context':
    "export const useTheme=()=>({theme:'default',setTheme:async()=>window.changes.push('theme')})",
  '@/lib/firebase': 'export const db={};',
  'firebase/firestore': `
  export const collection=(_,table)=>({table}),where=(key,op,value)=>({key,value}),orderBy=()=>({}),query=(ref,clause)=>({...ref,...clause});
  export function onSnapshot({table,key,value},next){
   window.calls.push('live:'+table);window.active++;
   const books=table==='writingFsNodes'||table==='writingEntries';
   if(books&&key==='userId')window.books.push(value);
   const item=table==='writingFsNodes'?[{id:'one',name:'Mon récit',content:'<p>Le vent se lève.</p>',type:'file',userId:value,updatedAt:'2026-12-01'}]:
     table==='students'?[{id:'screen',name:'Camille'}]:[];
   next({docs:item.map(o=>({id:o.id,data:()=>o}))});return ()=>{window.active--}
  }`,
  '@/services/p3': "export async function endPeriodSession(){sessionStorage.left='1'}",
  '@/services/teacher-space': `
  import {weekRange} from '@/lib/teacher-space';
  export async function openTeacherSpace(code){return code==='4826'?{id:'teacher',name:'Prof'}:'invalid'}
  const labels=['Camille','Lou','Émile','Camélia','Omar','Charlie','Thomas','Marin','Sacha','Louise','Raphaël','Eden','Anatole','Idris','Clémence'];
  export const pupils=labels.map((label,i)=>({label,id:['screen','paper','choice'][i]||'x'+i}));
  export async function teacherIndex(){
   window.calls.push('index');
   return {pupils,weeks:Array.from({length:7},(_,i)=>({week:i+15,dates:weekRange(i+15),title:'Le jardin'}))};
  }`,
  '@/services/teacher-class': `
  import {pupils} from '@/services/teacher-space';
  export async function notebookPupils(){return pupils}
  export async function classRoster(){
   window.calls.push('roster');
   return {students:[{id:'teacher',name:'Prof'},...pupils.map(({id,label},i)=>({id,name:label,groupId:i>7?'g2':'g'}))],
    groups:[{id:'g',name:'Jardin'},{id:'g2',name:'Cour'}],p3:pupils.map(p=>p.id)};
  }
  export async function pupilCode(actor,id){window.calls.push('code:'+id);return '2468'}
  export async function saveClassGroup(a,edit){window.changes.push(['group',edit]);return 'ok'}
  export async function saveProfile(a,id,edit){window.changes.push(['account',id,edit]);return 'ok'}
  export async function editGroupArchive(){throw Error('Écriture imprévue')}
  export async function removeProfile(){throw Error('Suppression imprévue')}`,
  '@/services/p3-training': `
  const hidden=new Map();
  export async function getTraining(actor,target,week){
   window.calls.push('lesson:'+target+week);
   if(window.failRead)return 'unavailable';
   if(week===16)await new Promise(r=>setTimeout(r,200));
   const lesson={title:week===15?'Le jardin':'Semaine '+week,dates:'4 au 8 janvier',week,activities:[
    {code:'F1',title:'Comprendre une phrase',example:'Maya lit.',steps:[
     {kind:'choice',prompt:'Que fait Maya ?',choices:['Elle joue.','Elle lit.'],answer:'Elle lit.',hint:'Lis le verbe.'}]},
    {code:'F2',title:'Remettre une histoire dans l’ordre',example:'Le sol est mouillé.',steps:[]},
    {code:'M1',title:'Construire un nombre',example:'Je fais une barre.',steps:[{kind:'play',prompt:'Construis 30.',game:{kind:'build',start:29,target:30,columns:2}}]},
    {code:'M3',title:'Reculer sur la bande',condition:'Avec la bande numérique.',example:'Je recule de trois.',steps:[{kind:'play',game:{kind:'walk',start:10,amount:2}}],reserve:true},
    {code:'O1',title:'Mes mots',example:'Je lis le mot.',steps:[{kind:'word',word:{text:'elle lit',given:'elle '}}]},
    {code:'O2',title:'Mes mots',example:'Je lis le mot.',steps:[{kind:'word',word:{text:'rose'}}]},
   ]};
   return {lesson,type:'double',palette:[],oneLine:true,preview:target,hidden:hidden.get(target+week)||['M3'],
    goals:['Repérer les actions et les mettre dans l’ordre.','Faire un échange de dix unités contre une dizaine.','Mémoriser les mots de la semaine.']};
  }
  export async function setTrainingVisible(a,id,w,code,value){
    if(window.offline)return false;
    window.changes.push(['visible',id,w,code,value]);
    const v=hidden.get(id+w)||['M3'];hidden.set(id+w,value?v.filter(c=>c!==code):[...v,code]);return true
  }`,
  '@/services/p3-homework': `
  import {pupils} from '@/services/teacher-space';
  import {P3_DATES,emptySaved,updateSaved} from '@/lib/p3-homework';
  const db=new Map();
  const progress=(id,date)=>db.get(id+date)||emptySaved();
  const mode=id=>['paper','choice'].includes(id)?id:'screen';
  const sample=d=>({...d,reading:{title:'Au jardin',lines:['Il a plu cette nuit.','Près du banc, une trace de pas traverse la terre humide.'],ask:'Où vois-tu la trace ?'},
    words:[{text:'rose'},{text:'midi'},{text:'jardin'}],maths:[4,7,9].map(n=>({example:'1 + 1 = 2',
      visual:{kind:'blocks',value:n,delta:10},steps:[{prompt:n+' + 10 = ?',choices:[String(n+1),String(n+10)],answer:String(n+10),hint:'Ajoute une dizaine.'}]}))});
  export async function getP3Check(actor,d){
    window.calls.push('overview:'+d);
    return pupils.map(({id})=>({id,mode:mode(id),paper:progress(id,d).paper,resume:{reading:id==='screen'?'Fait':'—',words:'—',maths:'—'}}))
  }
  export async function getP3Desk(actor,target){
    window.calls.push('desk:'+target);
    const plans=P3_DATES.map(sample);
    return {type:'double',mode:mode(target),teacher:true,today:'2027-01-05',plans,palette:[],saved:Object.fromEntries(plans.map(d=>[d.date,progress(target,d.date)]))};
  }
  export async function saveP3Step(actor,target,date,change){
    if(window.offline)return null;
    window.changes.push(['step',target,date,change]);
    const result=updateSaved({mode:mode(target)},sample({date}),progress(target,date),change,true);
    if(!result)throw new Error('mutation refusée');
    db.set(target+date,result);return result;
  }`,
  '@/services/teacher': `
   export async function getCurrentSchoolYear(){window.calls.push('year');return '2026'}
   export async function getChatSettings(){window.calls.push('chat');return {enabled:true,days:['Lundi'],startTime:'08:00',endTime:'17:00'}}
   export async function setChatSettings(){throw Error('Écriture imprévue')}
   export async function setCurrentSchoolYear(){throw Error('Écriture imprévue')}`,
};

async function run() {
  fs.mkdirSync(out, { recursive: true });
  await esbuild.build({
    stdin: {
      contents: `import {createRoot} from 'react-dom/client';
      import Teacher from '@/app/teacher/dashboard/page';import Login from '@/app/teacher/login/page';
      createRoot(document.querySelector('#root')).render(location.pathname.endsWith('/login')?<Login/>:<Teacher/>);`,
      loader: 'tsx',
      resolveDir: root,
    },
    outfile: path.join(out, 'app.js'),
    bundle: true,
    external: ['/fonts/*'],
    platform: 'browser',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    tsconfig: path.join(root, 'tsconfig.json'),
    plugins: [
      {
        name: 'classroom',
        setup(build) {
          build.onResolve({ filter: /.*/ }, ({ path: p }) => {
            if (Object.hasOwn(services, p)) return { path: p, namespace: 'mock' };
            if (p.startsWith('@/services/') && !p.endsWith('/dictees'))
              return { path: p, namespace: 'blocked' };
          });
          build.onLoad({ filter: /.*/, namespace: 'mock' }, ({ path: p }) => ({
            contents: services[p],
            loader: 'tsx',
            resolveDir: root,
          }));
          build.onLoad({ filter: /.*/, namespace: 'blocked' }, ({ path: p }) => ({
            contents: `module.exports=new Proxy({},{get:(target,key)=>{if(key==="__esModule")return false;return ()=>{throw Error("Service inattendu "+${JSON.stringify(p)}+"."+String(key))}}})`,
          }));
        },
      },
    ],
  });
  const styles = [];
  function gather(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, entry.name);
      if (entry.isDirectory()) gather(f);
      else if (f.endsWith('.css')) styles.push(fs.readFileSync(f, 'utf8'));
    }
  }
  gather(path.join(root, '.next/static'));
  const css = styles.join('\n') + '\n' + fs.readFileSync(path.join(out, 'app.css'), 'utf8');
  const browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome',
    headless: true,
  });
  const errors = [];
  let page;
  try {
    page = await browser.newPage({
      viewport: { width: 1280, height: 840 },
      timezoneId: 'Europe/Paris',
    });
    page.setDefaultTimeout(5500);
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    await page.route('**/*', async (r) => {
      const u = new URL(r.request().url());
      if (u.host !== 'classe.invalid') return r.abort();
      if (u.pathname === '/app.js')
        return r.fulfill({ path: path.join(out, 'app.js'), contentType: 'text/javascript' });
      if (u.pathname === '/fonts/marelle-baton.woff2' || u.pathname === '/fonts/andika.ttf')
        return r.fulfill({ path: path.join(root, 'public', u.pathname) });
      if (u.pathname.startsWith('/_next/static/media/')) {
        const font = path.join(root, '.next/static/media', path.basename(u.pathname));
        if (fs.existsSync(font)) return r.fulfill({ path: font });
      }
      if (u.pathname === '/')
        return r.fulfill({ contentType: 'text/html', body: '<p>Accueil de test</p>' });
      if (!['/teacher/dashboard', '/teacher/login'].includes(u.pathname)) return r.abort();
      await r.fulfill({
        contentType: 'text/html',
        body:
          '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>' +
          css +
          '\n@font-face{font-family:AndikaTest;src:url(/fonts/andika.ttf)}:root{--font-andika:AndikaTest;--font-pangolin:AndikaTest}</style></head><body><div id="root"></div><script>window.calls=[];window.active=0;window.books=[];window.changes=[]</script><script src="/app.js"></script></body></html>',
      });
    });
    const button = (name) => page.getByRole('button', { name, exact: true });
    const wait = (txt) => page.getByText(txt, { exact: true }).first().waitFor();
    const link = (href) =>
      page
        .locator('a[href="' + href + '"]')
        .first()
        .click();
    const body = () => page.locator('body').innerText();
    const open = (sub = 'dashboard') => page.goto('https://classe.invalid/teacher/' + sub);
    const title = (name) => page.getByRole('heading', { level: 1, name, exact: true }).waitFor();
    const state = () =>
      page.evaluate(() => ({
        calls: window.calls,
        writes: window.changes,
        active: window.active,
        books: window.books,
      }));
    const home = async () => {
      await link('#accueil');
      await title('Ma classe');
      assert.equal((await state()).active, 0);
    };
    const shot = async (label) => {
      await page.evaluate(() => document.fonts.ready);
      const widths = await page.evaluate(() => [
        innerWidth,
        document.documentElement.scrollWidth,
        ...Array.from(document.querySelectorAll('.tc-dialog,.tc-overlay,.tc-stage,.tc-legacy')).map(
          (e) => [e.className, e.clientWidth, e.scrollWidth]
        ),
      ]);
      const modal = await page.locator('.tc-dialog-scroll:visible').count();
      if (modal) {
        assert.ok(
          await page.locator('.tc-dialog-scroll:visible').evaluate((e) => {
            const end = e.nextElementSibling.getBoundingClientRect();
            return (
              e.getBoundingClientRect().bottom <= end.top + 1 &&
              end.bottom <= window.innerHeight + 1 &&
              e.clientHeight > 100
            );
          }),
          label + ' · bas du formulaire'
        );
      }
      await page.screenshot({
        path: path.join(out, label + '.png'),
        fullPage: !(modal || (await page.locator('.tc-stage').count())),
        animations: 'disabled',
      });
      assert.ok(widths[1] <= widths[0] + 1, label + ' déborde ' + JSON.stringify(widths));
      for (const [cls, w, sw] of widths.slice(2))
        assert.ok(sw <= w + 1 || cls === 'tc-legacy', label + ' ' + cls + ' ' + sw + ' > ' + w);
      if (errors.length) throw Error(errors.join('\n'));
    };
    await page.clock.setFixedTime(new Date('2026-12-30T12:00:00Z'));
    await open('login?visitor');
    await title('Espace enseignant');
    await shot('connexion');
    await page.locator('#teacher-code').fill('12xx');
    assert.equal(await page.locator('#teacher-code').inputValue(), '12');
    assert.equal(await button('Ouvrir mon espace').isDisabled(), true);
    await page.locator('#teacher-code').fill('1234');
    await button('Ouvrir mon espace').click();
    await wait('Vérifie le code du compte M. Manu.');
    assert.equal(await page.locator('#teacher-code').inputValue(), '');
    await page.locator('#teacher-code').fill('4826');
    await button('Ouvrir mon espace').click();
    await title('Ma classe');
    assert.deepEqual((await state()).calls, []);
    assert.equal(await page.locator('.tc-feature').count(), 2);
    assert.equal(await page.locator('.tc-tools .tc-tile').count(), 4);
    assert.doesNotMatch(await body(), /Camille|Émile|2468/);
    await shot('accueil');
    await link('#entrainements');
    await button('Camille').waitFor();
    assert.equal(await page.locator('#tc-select-date option').count(), 7);
    assert.equal(await page.locator('#tc-select-date').inputValue(), '15');
    await shot('choix');
    await button('Camille').click();
    await wait('Le jardin');
    await shot('seance');
    const preview = () => button('Vue élève').click();
    const tryExercise = () => button('Essayer · Comprendre une phrase').click();
    const dialog = page.getByRole('dialog');
    const quit = async () => {
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
    };
    await preview();
    await dialog.waitFor();
    await shot('vue-eleve');
    assert.doesNotMatch(await dialog.innerText(), /Camille|Masqué|Enregistrer/);
    await dialog.locator('button[data-area=M]').click();
    assert.equal(await dialog.locator('[data-open=M3]').count(), 0);
    await quit();
    await tryExercise();
    await button('À mon tour').click();
    await button('Elle lit.').click();
    await button('Vérifier').click();
    await shot('essai');
    await quit();
    assert.deepEqual((await state()).writes, []);
    await button('Essayer · Reculer sur la bande').click();
    await dialog.waitFor();
    assert.doesNotMatch(await dialog.innerText(), /Avec la bande numérique/);
    await quit();
    const toggle = button('Visible pour l’élève · Reculer sur la bande');
    assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
    await page.evaluate(() => (window.offline = true));
    await toggle.click();
    await wait('Changement non enregistré. Réessaie.');
    assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
    await page.evaluate(() => (window.offline = false));
    await toggle.click();
    await wait('6 sur 6 visibles');
    await preview();
    await dialog.locator('button[data-area=M]').click();
    assert.equal(await dialog.locator('[data-open=M3]').count(), 1);
    await dialog.locator('[data-open=M3]').click();
    assert.doesNotMatch(await dialog.innerText(), /Avec la bande numérique/);
    await quit();
    await button('Semaine suivante').click();
    await button('Semaine suivante').click();
    await wait('Semaine 17');
    await page.waitForTimeout(250);
    await wait('Semaine 17');
    await page.locator('#tc-select-date').selectOption('21');
    await wait('Semaine 21');
    assert.ok(await button('Semaine suivante').isDisabled());
    await page.evaluate(() => (window.failRead = true));
    await button('Semaine précédente').click();
    await button('Réessayer').waitFor();
    await page.evaluate(() => (window.failRead = false));
    await button('Réessayer').click();
    await wait('Semaine 20');
    await home();
    await link('#devoirs');
    await wait('Au jardin');
    assert.equal(await page.locator('#tc-select-date option').count(), 13);
    assert.equal(await page.locator('#tc-select-date').inputValue(), '2027-01-07');
    assert.ok(!(await state()).calls.some((x) => x.startsWith('overview:')));
    await shot('devoir');
    await button('Essayer le devoir').click();
    await dialog.locator('[data-part=words]').click();
    await dialog.locator('.p3-input').fill('rose');
    await button('Vérifier').click();
    await button('Encore une fois').click();
    await wait('Essai 2 / 3');
    await shot('essai-devoir');
    await quit();
    assert.equal((await state()).writes.length, 1);
    await button('Suspendre · Mots').click();
    await button('Rétablir · Mots').click();
    await button('Suivi de la classe').click();
    await wait('Feuille ou écran');
    await shot('suivi');
    await page.locator('button.tc-line').filter({ hasText: 'Émile' }).click();
    await button('Marquer fait sur feuille').click();
    await wait('Fait sur feuille. Rien à refaire à l’écran.');
    await button('Annuler la mention papier').click();
    await button('Marquer fait sur feuille').waitFor();
    await page.locator('select').first().selectOption('paper');
    await wait('Sur feuille');
    assert.equal(await button('Essayer le devoir').count(), 0);
    await button('Date suivante').click();
    await wait('Au jardin');
    assert.equal(await page.locator('#tc-select-date').inputValue(), '2027-01-11');
    assert.ok(!(await state()).writes.some((x) => x[3]?.kind === 'advance'));
    console.log(
      'Accès, 7 semaines, 13 dates, essais, visibilité, suspensions, rattrapage et papier OK'
    );

    await home();
    await link('#classe');
    await page.locator('.tc-entry').first().waitFor();
    await shot('classe');
    assert.ok(!(await state()).calls.some((x) => x.startsWith('code:')));
    const search = page.getByRole('searchbox');
    await search.fill('emile');
    assert.equal(await page.locator('.tc-entry').count(), 1);
    await page.locator('.tc-entry').first().click();
    assert.ok(!(await state()).calls.some((x) => x.startsWith('code:')));
    await shot('fiche');
    await button('Voir le code').click();
    await wait('2468');
    await button('Masquer le code').click();
    assert.doesNotMatch(await body(), /2468/);
    await button('Supprimer ce compte').click();
    await button('Confirmer la suppression').waitFor();
    await button('Annuler').click();
    await button('Voir le code').waitFor();
    await dialog.getByRole('combobox', { name: 'Groupe', exact: true }).selectOption('g2');
    await button('Enregistrer').click();
    await wait('Modifications enregistrées.');
    assert.deepEqual((await state()).writes.at(-1), ['account', 'choice', { groupId: 'g2' }]);
    await button('Ajouter un élève').click();
    assert.ok(await button('Créer le compte').isDisabled());
    await quit();
    await link('#groupes');
    await button('Ajouter un groupe').waitFor();
    await page.locator('.tc-entry').first().click();
    await shot('groupe');
    await dialog.getByRole('checkbox', { name: /Camille/ }).uncheck();
    await dialog.getByRole('checkbox', { name: /Eden/ }).check();
    await button('Enregistrer').click();
    await wait('Groupe mis à jour.');
    const moves = (await state()).writes.at(-1)[1].moves;
    assert.equal(moves.length, 2);
    assert.deepEqual(moves[0], { id: 'screen', from: 'g', include: false });
    assert.equal(moves[1].include, true);
    await home();
    await link('#cahiers');
    await wait('Mon récit');
    assert.deepEqual((await state()).books, ['paper', 'paper']);
    await page.locator('.tc-pupil-select select').selectOption('screen');
    await wait('Mon récit');
    await page.getByText('Mon récit', { exact: true }).click();
    await wait('Le vent se lève.');
    assert.equal((await state()).active, 2);
    await shot('cahier');
    await home();
    await link('#archives');
    await wait('Résultats et bilans');
    await shot('archives');
    assert.equal((await state()).active, 0);
    await link('#resultats');
    await wait('Résultats par élève');
    assert.equal((await state()).active, 5);
    await link('#archives');
    await wait('Anciens devoirs');
    assert.equal((await state()).active, 0);
    await link('#anciens-devoirs');
    await wait('Calendrier des archives');
    assert.equal((await state()).active, 4);
    await link('#archives');
    await link('#grille');
    await page.locator('[role="tablist"]').first().waitFor();
    await home();
    await link('#reglages');
    await button('Messagerie des élèves').waitFor();
    assert.ok(!(await state()).calls.includes('chat'));
    await button('Messagerie des élèves').click();
    await button('Enregistrer les horaires').waitFor();
    assert.equal((await state()).calls.filter((x) => x === 'chat').length, 1);
    await shot('reglages');
    await button('Messagerie des élèves').click();
    await button('Options avancées').click();
    await button('Sauvegarder ou restaurer').click();
    await wait('Sauvegarde partielle');
    await home();
    await link('#classe');
    await page.locator('.tc-entry').first().click();
    await button('Entraînements').click();
    await wait('Le jardin');
    await page.locator('.tc-pupil-select select').selectOption('');
    await button('Camille').waitFor();
    await home();
    console.log('Comptes, groupes, cahiers filtrés, archives et réglages à la demande OK');

    for (const [width, height] of [
      [320, 680],
      [390, 844],
      [768, 1024],
      [1024, 768],
    ]) {
      await page.setViewportSize({ width, height });
      await open('login?visitor');
      await title('Espace enseignant');
      await shot('connexion-' + width);
      await open();
      await title('Ma classe');
      await shot('accueil-' + width);
      assert.deepEqual((await state()).calls, []);
      const broken = await page.locator('.tc-feature').evaluateAll(
        (cards) =>
          cards.filter((c) => {
            const icon = c.querySelector('svg').getBoundingClientRect();
            return [...c.querySelectorAll('h2,p,span')].some((s) => {
              const range = document.createRange();
              range.selectNodeContents(s);
              return [...range.getClientRects()].some(
                (r) => r.right > icon.left && r.bottom > icon.top && r.top < icon.bottom
              );
            });
          }).length
      );
      assert.equal(broken, 0, 'illustration et texte à ' + width);
      await link('#entrainements');
      await button('Camille').waitFor();
      await shot('choix-' + width);
      await button('Camille').click();
      await wait('Le jardin');
      await shot('seance-' + width);
      await preview();
      await dialog.waitFor();
      await shot('vue-' + width);
      await button('Fermer').click();
      await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Vue élève');
      await home();
      await link('#devoirs');
      await wait('Au jardin');
      await shot('devoir-' + width);
      await button('Suivi de la classe').click();
      await wait('Feuille ou écran');
      await shot('suivi-' + width);
      await button('Masquer le suivi').click();
      await wait('Au jardin');
      await home();
      await link('#classe');
      await page.locator('.tc-entry').first().waitFor();
      await shot('classe-' + width);
      await page.locator('.tc-entry').first().click();
      await button('Voir le code').waitFor();
      await shot('fiche-' + width);
      await quit();
      await link('#groupes');
      await page.locator('.tc-entry').first().click();
      await button('Supprimer ce groupe').waitFor();
      await shot('groupe-' + width);
      await dialog.locator('.tc-dialog-scroll').evaluate((e) => {
        e.scrollTop = e.scrollHeight;
      });
      assert.ok(
        await button('Supprimer ce groupe').evaluate(
          (e) =>
            e.getBoundingClientRect().bottom <=
            document.querySelector('.tc-dialog-bottom').getBoundingClientRect().top
        )
      );
      await shot('groupe-fin-' + width);
      await quit();
      await home();
      await link('#reglages');
      await button('Messagerie des élèves').click();
      await button('Enregistrer les horaires').waitFor();
      await shot('reglages-' + width);
      await button('Messagerie des élèves').click();
      await button('Options avancées').click();
      await button('Sauvegarder ou restaurer').click();
      await wait('Sauvegarde partielle');
      await shot('avance-' + width);
      await home();
      await link('#archives');
      await wait('Résultats et bilans');
      await shot('archives-' + width);
      await link('#resultats');
      await wait('Résultats par élève');
      await shot('bilans-' + width);
      await link('#archives');
      await link('#anciens-devoirs');
      await wait('Calendrier des archives');
      await shot('anciens-' + width);
      await home();
      assert.deepEqual((await state()).writes, []);
      console.log(width + ' px · 15 écrans sans débordement de page, aucun enregistrement');
    }
    await button('Déconnexion').click();
    await wait('Accueil de test');
    await open();
    await title('Espace enseignant');
    assert.equal(new URL(page.url()).pathname, '/teacher/login');
    await page.evaluate(() => sessionStorage.clear());
    await open('dashboard?child');
    await title('Espace enseignant');
    assert.equal(new URL(page.url()).pathname, '/teacher/login');
    assert.equal((await state()).calls.length, 0);
    assert.deepEqual(errors, []);
    console.log('Déconnexion et accès élève séparés OK');
  } catch (error) {
    if (page)
      await page.screenshot({ path: path.join(out, 'erreur.png'), fullPage: true }).catch(() => {});
    throw error;
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
