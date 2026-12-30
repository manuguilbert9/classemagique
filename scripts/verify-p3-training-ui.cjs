// Lancer après le build. État de test isolé, sans authentification ni accès à Firebase.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const out = path.join(root, '.next', 'test-p3-training');
const services = {
  'next/link':
    'export default function Link({href,children,...rest}){return <a href={href} {...rest}>{children}</a>}',
  '@/context/user-context': `import {createContext} from 'react';
    const id=location.search.slice(1);
    export const UserContext=createContext({student:id?{id,name:id,groupId:'g'}:null,isLoading:false});`,
  '@/context/chat-context':
    "import {createContext} from 'react';export const ChatContext=createContext({totalUnreadCount:0});",
  '@/context/period-context':
    "export const usePeriod=()=>location.search==='?teacher'?null:{activities:location.search==='?pupil'?['writing-notebook']:[]};",
  '@/components/chat/chat-manager': 'export const ChatManager=()=>null;',
  '@/services/homework':
    'export async function getHomeworkForStudent(){throw Error("ancienne fiche inattendue")}',
  '@/services/p3-training': `
    import { currentWeek } from '@/lib/p3-training';
    import { parisClock } from '@/lib/p3-homework';
    const lesson={title:'La promenade',dates:'4 au 8 janvier',activities:[
      {code:'F1',title:'Un seul mot',example:'Maya lit.',steps:[
        {kind:'choice',prompt:'Que fait Maya ?',choices:['Elle joue.','Elle lit.'],answer:'Elle lit.',hint:'Lis le verbe.'},
        {kind:'writing',prompt:'Écris ta propre phrase.',verify:['J’ai relu.'],model:'Maya lit.'}]},
      {code:'O1',title:'Mes mots',example:'Je lis le mot.',steps:[{kind:'word',word:{text:'elle lit',given:'elle '}}]},
      {code:'M1',title:'Les échanges',example:'Je fais une barre.',steps:[{kind:'play',prompt:'Construis 30.',
        game:{kind:'build',start:29,target:30,columns:2}}]},
      {code:'M3',title:'Réservé au travail guidé',example:'Un autre exemple.',steps:[{kind:'play',game:{kind:'walk',start:10,amount:2}}],reserve:true}
    ]};
    let hidden=['M3'];
    export async function getTraining(actor,target,week) {
      const current=currentWeek(parisClock(new Date()).slice(0,10));
      const teacher=actor==='teacher';
      if(!teacher&&!current)return 'outside';
      const n=week??current??15;
      const weeks=Array.from({length:teacher?7:current-14},(_,i)=>({week:i+15,dates:'Semaine '+(i+15)}));
      const view={...lesson,title:'La promenade '+n,week:n,activities:lesson.activities.filter(a=>teacher||!hidden.includes(a.code))};
      return {lesson:view,type:'double',palette:[],oneLine:true,weeks,...teacher?{roster:[{id:'pupil',label:'Un'},{id:'other',label:'Deux'}],
        preview:target||'pupil',hidden}:{}};
    }
    export async function setTrainingVisible(actor,target,week,code,value) {
      if(window.offline)return false;
      if(actor!=='teacher')throw Error('réglage interdit');
      hidden=value?hidden.filter(c=>c!==code):[...hidden,code];return true;
    }`,
};
async function run() {
  fs.mkdirSync(out, { recursive: true });
  await esbuild.build({
    stdin: {
      contents: `import {createRoot} from 'react-dom/client';import Page from '@/app/en-classe/page';
      import Archives from '@/app/archives/page';
      import {PeriodGate} from '@/components/period-gate';
      createRoot(document.querySelector('main')).render(location.pathname==='/archives'?<Archives/>:location.pathname==='/exercise'?
        <PeriodGate slug={location.hash.slice(1)}><span>exercice visible</span></PeriodGate>:<Page/>);`,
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
        name: 'fixture',
        setup(build) {
          build.onResolve({ filter: /.*/ }, ({ path }) =>
            Object.hasOwn(services, path) ? { path, namespace: 'mock' } : undefined
          );
          build.onLoad({ filter: /.*/, namespace: 'mock' }, ({ path }) => ({
            contents: services[path],
            resolveDir: root,
            loader: 'tsx',
          }));
        },
      },
    ],
  });
  const css = [];
  function gather(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, entry.name);
      if (entry.isDirectory()) gather(f);
      else if (f.endsWith('.css')) css.push(fs.readFileSync(f, 'utf8'));
    }
  }
  gather(path.join(root, '.next/static'));
  const browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome',
    headless: true,
  });
  const errors = [];
  try {
    const page = await browser.newPage({
      viewport: { width: 360, height: 800 },
      timezoneId: 'America/New_York',
    });
    page.setDefaultTimeout(5000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', async (r) => {
      const u = new URL(r.request().url());
      if (u.host !== 'classe.invalid') return r.abort();
      if (u.pathname === '/app.js')
        return r.fulfill({ path: path.join(out, 'app.js'), contentType: 'text/javascript' });
      if (u.pathname === '/fonts/marelle-baton.woff2')
        return r.fulfill({
          path: path.join(root, 'public/fonts/marelle-baton.woff2'),
          contentType: 'font/woff2',
        });
      if (!['/archives', '/en-classe', '/exercise'].includes(u.pathname)) return r.abort();
      await r.fulfill({
        contentType: 'text/html',
        body:
          '<!doctype html><html lang="fr"><meta charset="utf-8"><style>' +
          css.join('\n') +
          '</style><main></main><script src="/app.js"></script></html>',
      });
    });

    const go = async (id, route = '/en-classe', hash = '') => {
      if (hash) await page.goto('about:blank');
      return page.goto('https://classe.invalid' + route + '?' + id + hash);
    };
    const button = (name) => page.getByRole('button', { name, exact: true });
    const wait = (text) => page.getByText(text, { exact: false }).first().waitFor();
    const area = (k) => page.locator('button[data-area=' + k + ']').click();
    const start = async (code) => {
      await page.locator('[data-open=' + code + ']').click();
      await button('À mon tour').click();
    };
    const noOverflow = async () =>
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
      );
    await page.clock.install({ time: new Date('2027-01-03T22:59:49Z') });
    await go('pupil');
    await wait('sont ouverts du 4 janvier');
    await page.clock.fastForward(21000);
    await wait('La promenade 15');
    await noOverflow();
    await page.screenshot({ path: path.join(out, 'eleve.png'), fullPage: true });
    await area('F');
    await start('F1');
    await button('Elle joue.').click();
    await button('Vérifier').click();
    await wait('Lis le verbe.');
    assert.equal(await page.locator('[data-action=next]').count(), 0);
    await button('Elle lit.').focus();
    await page.keyboard.press('Space');
    await button('Vérifier').click();
    await wait('C’est juste.');
    await button('Suite').click();
    await page.locator('textarea').fill('Ma réponse à moi.');
    await button('Une piste pour comparer').click();
    await wait('Maya lit.');
    assert.equal(await page.locator('textarea').inputValue(), 'Ma réponse à moi.');
    assert.equal(await page.locator('[data-action=verify]').count(), 0);
    await button('Après ma relecture').click();
    await wait('Fin de cet entraînement');
    await page.locator('[data-action=menu]').click();
    await area('O');
    await start('O1');
    await button('Cacher le modèle').click();
    assert.equal(await page.locator('.p3-hand').count(), 0);
    await button('Lettres').click();
    await button('l').click();
    await button('Annuler').click();
    for (const c of 'lit') await button(c).click();
    await button('Vérifier').click();
    await wait('C’est le même mot.');
    await noOverflow();
    await page.locator('[data-action=menu]').click();
    await area('M');
    assert.equal(await page.locator('[data-open=M3]').count(), 0);
    await start('M1');
    await button('Ajouter 1 cube').click();
    await wait('10 cubes contre une barre');
    await button('Vérifier').click();
    await wait('Tu peux faire un échange.');
    await button('10 cubes contre une barre').click();
    await button('Vérifier').click();
    await button('Suite').click();
    await wait('Fin de cet entraînement');
    await page.clock.fastForward(7 * 86400000);
    await wait('La promenade 16');
    await page.locator('select').selectOption('15');
    await wait('La promenade 15');
    await go('pupil', '/archives');
    await wait('réservées à l’enseignant');
    await go('pupil', '/exercise', '#reperer-nom');
    await wait('activité est fermée');
    await go('pupil', '/exercise', '#writing-notebook');
    await wait('exercice visible');
    await go('', '/exercise', '#writing-notebook');
    await wait('Connecte-toi');
    await go('teacher', '/archives');
    await wait('Archives des exercices');
    assert.equal(await page.locator('a[href^="/exercise/"]').count(), 75);
    await page.getByRole('searchbox').fill('écriture impossible');
    assert.equal(await page.locator('li').count(), 0);
    await go('teacher', '/exercise', '#reperer-nom');
    await wait('exercice visible');
    await go('teacher');
    await page.locator('summary').click();
    await wait('3 propositions visibles');
    await page.evaluate(() => (window.offline = true));
    await button('Afficher').click();
    await wait('Modification non enregistrée');
    await noOverflow();
    await page.evaluate(() => (window.offline = false));
    await button('Afficher').click();
    await wait('4 propositions visibles');
    await page.locator('.tr-config').first().getByText('Masquer').click();
    await wait('3 propositions visibles');
    await button('Vue élève').click();
    assert.equal(await page.locator('button[data-area=F]').count(), 0);
    await area('M');
    await wait('Réservé au travail guidé');
    assert.equal(await page.locator('select').count(), 0);
    await button('Retour à ma préparation').click();
    await page.setViewportSize({ width: 1060, height: 910 });
    await page.locator('select').nth(1).selectOption('21');
    await wait('La promenade 21');
    await page.locator('select').first().selectOption('other');
    await wait('La promenade 21');
    await page.locator('summary').click();
    await noOverflow();
    await page.screenshot({ path: path.join(out, 'prof.png'), fullPage: true });
    await page.locator('.tr-config').first().getByText('Essayer').click();
    await wait('À mon tour');
    assert.deepEqual(errors, []);
    console.log('Ateliers, accessibilité clavier, calendrier de Paris, archives et réglages vérifiés.');
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
