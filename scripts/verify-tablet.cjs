// Exécuter après npm run build avec Playwright. Aucune identité ni base réelles.
// Le serveur éphémère ne dessert que la construction statique et des réponses fictives.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {randomUUID} = require('node:crypto');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const catalogMode = process.argv.includes('--catalogue');
const now = Date.parse(catalogMode?'2026-12-10T09:00:00Z':'2027-01-08T10:00:00Z');
const catalog = [
  'objet-utile','deux-actions','donne-a-chacun','comparer-collections',
  'letter-recognition','reading-direction','keyboard-copy','mot-image','montre-image','copie-capitales',
  'ecoute-les-nombres','denombrement','keyboard-count','comptage-pointage','color-algorithm','category-sorting',
];
const start = {protocol:1, received:now, expires:now+5*86400000, day:'2027-01-08',
  student:{name:'Démo', id:'local-demo', misEnAvant:[], levels:{}, nuggets:6},
  period:{activities:['deux-actions','comparer-collections'],path:'un'}, completed:[]};
let snapshot = structuredClone(start);
if (catalogMode) {
  snapshot.period=null;
  snapshot.student.misEnAvant=catalog;
  snapshot.day='2026-12-10';
}
const saved = new Map(), attempts = [], errors = [], misses = [];
let offline = false, navigations = 0, dropReply = false, breakUpdate = false;
const device = randomUUID();
const server = http.createServer(async(req,res) => {
  const url = new URL(req.url,'http://127.0.0.1');
  const route = url.pathname;
  if (offline) { req.socket.destroy(); return; }
  const reply=(value, type='application/json', status=200) => {
    res.writeHead(status,{'Content-Type':type, 'Cache-Control':'no-store'});
    res.end(Buffer.isBuffer(value) ? value : type==='application/json' ? JSON.stringify(value) : value);
  };
  if (route==='/fixture') return reply('<!doctype html><meta charset="utf-8"><title>Test</title>', 'text/html');
  if (route==='/api/tablette' && req.method==='POST') {
    let source=''; for await (const part of req) source+=part;
    const body=JSON.parse(source);
    if(body.userId!==snapshot.student.id || body.protocol!==1) return reply({},'application/json',401);
    if(body.action==='sync') return reply({snapshot});
    if(body.action==='score'){
      const id=body.data.sessionId;
      attempts.push(id);
      if(!saved.has(id)) saved.set(id,body.data);
      if(dropReply) { dropReply=false; return req.socket.destroy(); }
      return reply({success:true,sessionId:id});
    }
  }
  if(req.method!=='GET'||url.search) return reply({},'application/json',404);
  if(route==='/tablette') {
    if(req.headers['sec-fetch-mode']==='navigate') navigations++;
    const html = fs.readFileSync('.next/server/app/tablette.html','utf8');
    return reply(breakUpdate ? html.replace('</head>','<script src="/_next/static/chunks/missing.js"></script></head>') : html, 'text/html; charset=utf-8');
  }
  if(route==='/tablette-sw.js') return reply(fs.readFileSync('public/tablette-sw.js'),'text/javascript');
  if(route.startsWith('/_next/static/') && !route.includes('..')){
    const file=path.join('.next',route.slice(7));
    const type={'.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.ttf':'font/ttf','.woff':'font/woff','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp'}[path.extname(file)];
    if(type && fs.existsSync(file)) return reply(fs.readFileSync(file),type);
    misses.push(route);
  }
  return reply({},'application/json',404);
});
const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function run(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const url=origin+'/tablette#liaison='+device;
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'cm-tablet-test-'));
  let context, page, totalLoads=0;
  async function launch(airplane=false) {
    if(context) await context.close();
    context=await chromium.launchPersistentContext(directory,{
      viewport:{width:1280,height:721}, locale:'fr-FR',timezoneId:'Europe/Paris',
      args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
    });
    await context.route('**/*',route=>{
      const dest=new URL(route.request().url());
      if (!offline && dest.origin==='https://static.arasaac.org' && dest.pathname.startsWith('/pictograms/')) {
        // Image transparente réservée au test du téléchargement et de la remise en cache.
        return route.fulfill({ contentType:'image/png', headers:{'Access-Control-Allow-Origin':'*'},
          body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64') });
      }
      return dest.origin===origin ? route.continue() : route.abort();
    });
    page=context.pages()[0];
    page.setDefaultTimeout(9000);
    page.on('pageerror',err=>errors.push(err.message));
    page.on('framenavigated',frame=>{if(frame===page.mainFrame()&&++totalLoads>(catalogMode?90:32)) errors.push('boucle de chargement')});
    await page.clock.setFixedTime(new Date(now));
    offline=airplane; await context.setOffline(airplane);
    if(!airplane){
      await page.goto(origin+'/fixture');
      await page.evaluate(id=>sessionStorage.setItem('classemagique_student_id',id),snapshot.student.id);
    }
    await page.goto(url,{waitUntil:'domcontentloaded'});
  }
  const status=()=>page.locator('[data-cm-route]').getAttribute('data-cm-state');
  const cards=()=>page.locator('a[aria-label^="Pratiquer "]').evaluateAll(as=>as.map(a=>a.pathname).sort());
  const open = name => page.locator('a[href="/exercise/'+name+'"]').first().click();
  const button = name => page.getByRole('button',{name,exact:true}).click();
  const outbox=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('classemagique.result-outbox.v2.')).map(k=>JSON.parse(localStorage[k]).data));
  const waitState=state=>page.locator('[data-cm-state="'+state+'"]').waitFor({timeout:15000});
  const refresh=async()=>{ offline=false; await context.setOffline(false); await page.evaluate(()=>window.dispatchEvent(new Event('online'))); };
  const disconnect=async()=>{offline=true; await context.setOffline(true); await waitState('offline');};
  async function finish(){
    for(const [i,pair] of [['lapin','chapeau'],['étoile','baguette'],['fleur','carte'],['chapeau','lapin']].entries()){
      if(i===0) await button('fleur');
      await button(pair[0]);await button(pair[1]);
      await button(i===3?'Voir mon bilan':'Continuer');
    }
    await page.locator('[data-cm-result="queued"]').waitFor();
  }
  try{
    await launch();await waitState('ready');
    if(catalogMode){
      const ids=catalog.map(s=>'/exercise/'+s).sort();
      assert.deepEqual(await cards(),ids);
      await launch(true);await waitState('offline');
      assert.deepEqual(await cards(),ids);
      await page.waitForFunction(()=>!document.querySelector('a[aria-label^="Pratiquer "][aria-disabled="true"]'));
      for(const slug of catalog){
        await open(slug);
        await page.locator('[data-cm-route="/exercise/'+slug+'"] main').waitFor();
        await page.waitForTimeout(220);
        if(['mot-image','montre-image','denombrement'].includes(slug)){
          await page.getByRole('button',{name:/^Commencer/}).first().click();
          if(slug!=='denombrement'){
            await page.locator('main img').first().waitFor();
            await page.evaluate(()=>Promise.all([...document.querySelectorAll('main img')].map(e=>e.decode())));
          }
        }
        if(['ecoute-les-nombres','montre-image'].includes(slug)) {
          assert((await page.locator('main [data-cm-speech]').first().getAttribute('data-cm-speech'))?.length);
        }
        assert.doesNotMatch(await page.locator('main').innerText(),/inaccessible|indisponible|Chargement des questions|Erreur de chargement/i);
        assert.equal(await page.locator('main [role="alert"]').count(),0,slug);
        console.log('Ouverture sans Internet vérifiée',slug);
        await page.locator('header a[href="/en-classe"]').first().click();
        await page.locator('[data-cm-route="/en-classe"]').waitFor();
      }
      assert.equal(saved.size,0);
      assert.equal((await outbox()).length,0);
      assert.deepEqual(errors,[]);
      console.log('Les activités ont été consultées sans créer de résultat.');
      return;
    }
    const before=await cards();
    assert.deepEqual(before,['/exercise/coded-path','/exercise/comparer-collections','/exercise/deux-actions']);
    const cache=await page.evaluate(async()=> {
      const bucket=await caches.open('classemagique.tablette.public.v1');
      const list=(await bucket.keys()).map(e=>new URL(e.url).pathname);
      const html=await (await bucket.match('/tablette')).text();
      return {list, personal:html.includes('local-demo')||html.includes('Démo'), secret:localStorage.getItem('classemagique.tablette.v1').includes('"code"')};
    });
    assert(!cache.personal && !cache.secret);
    assert(cache.list.every(p=>p==='/tablette'||p.startsWith('/_next/static/')));
    console.log('Page anonyme et',cache.list.length-1,'ressources publiques. Aucun identifiant dans le cache public.');
    await open('deux-actions');
    await page.locator('fieldset h2').waitFor();
    await disconnect();
    await finish();
    const [first]=await outbox();
    assert(first && first.score===75 && first.details[0].status==='corrected');
    assert.equal(first.completedAt,now);
    assert.equal(saved.size,0);
    console.log('Coupure en cours de séance. Quatre réponses dont une corrigée, en attente sur disque.');
    await launch(true);await waitState('pending');
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
    assert.deepEqual(await cards(),before);
    assert.deepEqual((await outbox()).map(e=>e.sessionId),[first.sessionId]);
    await open('coded-path');
    await page.locator('[aria-label="Pion"]').first().waitFor();
    await button('Droite');await wait(2250);await button('Haut');
    await page.waitForFunction(()=>Object.keys(localStorage).filter(k=>k.startsWith('classemagique.result-outbox.v2.')).length===2);
    const ids=(await outbox()).map(data=>data.sessionId);
    console.log('Redémarrage complet sans réseau. Les trois activités du site sont présentes et le trajet rejoint la file.');
    dropReply=true;
    await refresh();
    await page.waitForFunction(()=>Object.keys(localStorage).filter(k=>k.startsWith('classemagique.result-outbox.v2.')).length<=1);
    await wait(350); await refresh();
    await page.waitForFunction(()=>!Object.keys(localStorage).some(k=>k.startsWith('classemagique.result-outbox.v2.')));
    assert.equal(saved.size,2);assert.deepEqual([...saved.keys()].sort(),ids.sort());
    assert(attempts.length>=3);
    assert.equal(saved.get(first.sessionId).score,75);
    console.log('Confirmation perdue. Reprise avec les mêmes identifiants, deux résultats uniques sur le serveur fictif.');
    await page.locator('header a[href="/en-classe"]').first().click();
    await waitState('ready');
    snapshot={...start,period:{activities:['phrase-image']}};
    await refresh();
    await page.locator('a[href="/exercise/phrase-image"]').waitFor();
    assert.deepEqual(await cards(),['/exercise/phrase-image']);
    breakUpdate=true; await page.reload();await waitState('online');
    await launch(true);await waitState('offline');
    assert.deepEqual(await cards(),['/exercise/phrase-image']);
    console.log('Changement de sélection conservé. Une mise à jour incomplète laisse la dernière version utilisable.');
    await page.goto('about:blank');
    await page.goto(origin+'/tablette#liaison='+randomUUID());
    await page.locator('main [role="alert"]').waitFor();
    assert.deepEqual(await cards(),[]);
    assert.deepEqual(errors,[]);
    console.log('Une autre liaison ne peut pas rouvrir cette sélection. Navigation initiale réseau :',navigations);
  }catch(error){
    if (page && !page.isClosed()) console.error(await page.evaluate(()=>({
      path:location.pathname,texte:document.body.innerText.slice(0,200),status:document.querySelector('[data-cm-state]')?.dataset.cmState,
      control:!!navigator.serviceWorker.controller,keys:Object.keys(localStorage).length,
    })).catch(()=>({})),{misses:misses.slice(-4),errors:errors.slice(-3),attempts:attempts.length,navigations,totalLoads});
    throw error;
  }finally{
    await context?.close();
    await new Promise(resolve=>server.close(resolve));
    fs.rmSync(directory,{recursive:true,force:true});
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
