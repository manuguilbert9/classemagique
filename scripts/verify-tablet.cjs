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
function course(week){
  return {
    palette:[], oneLine:true, type:'double', mathFirst:false,
    lesson:{week,title:'Ateliers de la semaine '+week,dates:week===15?'4 au 8 janvier':'11 au 15 janvier',
      activities:[
        {code:'F1',title:'Un seul mot',example:'Maya lit.',steps:[
          {kind:'writing',prompt:'Écris ta propre phrase.',verify:['J’ai relu.'],model:'Maya lit.'}]},
        {code:'O1',title:'Mes mots',example:'Je lis le mot.',steps:[{kind:'word',word:{text:'elle lit',given:'elle '}}]},
        {code:'M1',title:'Une barre',example:'Dix cubes font une barre.',steps:[{kind:'play',prompt:'Fais une barre.',
          game:{kind:'exchange',counts:[12,3],wanted:[2,4],level:0,free:false,euro:false}}]}
      ]},
  };
}
const start = {protocol:1, received:now, expires:now+5*86400000, day:'2027-01-08',
  student:{name:'Démo', id:'local-demo', misEnAvant:[], levels:{}, nuggets:6},
  period:{activities:[]}, completed:[],training:[course(15)]};
const snapshot=structuredClone(start);
if(catalogMode) {
  snapshot.period=null;
  snapshot.training='outside';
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
  if(route==='/tablette-sw.js') return reply(require('../src/lib/tablet/worker.cjs'),'text/javascript');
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
      channel:process.env.PLAYWRIGHT_CHANNEL,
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
  const button = name => page.getByRole('button',{name,exact:true}).click();
  const outbox=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('classemagique.result-outbox.v2.')).map(k=>JSON.parse(localStorage[k]).data));
  const waitState=state=>page.locator('[data-cm-state="'+state+'"]').waitFor({timeout:15000});
  const refresh=async()=>{ offline=false; await context.setOffline(false); await page.evaluate(()=>window.dispatchEvent(new Event('online'))); };
  const disconnect=async()=>{offline=true; await context.setOffline(true); await waitState('offline');};
  const open=async(code)=>{
    await page.locator('button[data-area='+code[0]+']').click();
    await page.locator('[data-open='+code+']').click();
    await button('À mon tour');
  };
  const waitText=s=>page.getByText(s,{exact:false}).first().waitFor();
  const menu=()=>page.locator('[data-action="menu"]').click();
  try{
    await launch();await waitState('ready');
    assert.deepEqual(await cards(),[]);
    if(catalogMode){
      await waitText('sont ouverts du 4 janvier');
      await launch(true);await waitState('offline');
      await waitText('sont ouverts du 4 janvier');
      assert.deepEqual(await cards(),[]);
      assert.equal(await page.locator('[data-open], a[href="/archives"]').count(),0);
      assert.equal(saved.size,0);
      assert.equal((await outbox()).length,0);
      console.log('Le catalogue archivé reste fermé avant la rentrée, y compris au redémarrage hors ligne.');
    } else {
      await waitText('Ateliers de la semaine 15');
      const cache=await page.evaluate(async()=>{
        const bucket=await caches.open('classemagique.tablette.public.v1');
        const list=(await bucket.keys()).map(e=>new URL(e.url).pathname);
        const html=await (await bucket.match('/tablette')).text();
        const {snapshot}=JSON.parse(localStorage.getItem('classemagique.tablette.v1'));
        return {list, personal:['local-demo','Démo','Écris ta propre phrase.'].some(t=>html.includes(t)),
          secret:'code' in snapshot.student || 'roster' in snapshot.training[0]};
      });
      assert(!cache.personal&&!cache.secret);
      assert(cache.list.every(p=>p==='/tablette'||p.startsWith('/_next/static/')));
      console.log('Page anonyme et',cache.list.length-1,'ressources publiques. Aucun identifiant dans le cache public.');
      await open('F1');
      await page.locator('textarea').fill('Mon essai non transmis.');
      await disconnect();
      assert.equal(await page.locator('textarea').inputValue(),'Mon essai non transmis.');
      await button('Une piste pour comparer');
      await waitText('Maya lit.');
      await button('Après ma relecture');
      await menu();
      assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('Mon essai non transmis.')),false);
      await launch(true);await waitState('offline');
      await open('M1');
      await page.locator('[data-trade=group]').click();
      await button('Vérifier');
      await waitText('30 + 12 = 40 + 2');
      await menu();
      assert.equal((await outbox()).length,0);
      assert.equal(saved.size,0);
      console.log('Texte conservé pendant la coupure. Échange hors ligne après arrêt complet, sans score.');
      // Deux résultats de la version précédente attendent leur accusé de réception.
      const ids=[randomUUID(),randomUUID()];
      await page.evaluate(({ids,now})=>{
        ids.forEach((sessionId,i)=>{
          const data={sessionId,userId:'local-demo',skill:i?'coded-path':'deux-actions',score:75,
            context:'classroom',completedAt:now-13*86400000,details:[{question:'Q',correctAnswer:'A',userAnswer:'A',status:'corrected'}]};
          localStorage.setItem('classemagique.result-outbox.v2.'+sessionId,JSON.stringify({state:'pending',data,tablet:true}));
        });
      },{ids,now});
      dropReply=true;
      await refresh();
      await page.waitForFunction(()=>Object.keys(localStorage).filter(k=>k.startsWith('classemagique.result-outbox.v2.')).length<=1);
      await wait(300);await refresh();
      await page.waitForFunction(()=>!Object.keys(localStorage).some(k=>k.startsWith('classemagique.result-outbox.v2.')));
      assert.equal(saved.size,2);
      assert.deepEqual([...saved.keys()].sort(),ids.sort());
      assert(attempts.length>=3);
      assert.equal(saved.get(ids[0]).score,75);
      console.log('Reprise des deux résultats historiques après perte de confirmation, sans doublon.');
      await waitState('ready');
      snapshot.training[0].lesson.activities=snapshot.training[0].lesson.activities.filter(a=>a.code!=='M1');
      await refresh();
      await page.locator('button[data-area=M]').waitFor({state:'detached'});
      breakUpdate=true;await page.reload();await waitState('online');
      await launch(true);await waitState('offline');
      await waitText('Ateliers de la semaine 15');
      assert.equal(await page.locator('button[data-area=M]').count(),0);
      await open('O1');
      await page.locator('[data-action=hide-word]').waitFor();
      // Le modèle en cursive doit rester disponible même si la première
      // ouverture d'un mot survient hors ligne, après un redémarrage complet.
      const font=await page.locator('.p3-hand').first().evaluate(async el=>{
        const family=getComputedStyle(el).fontFamily.split(',')[0].trim();
        const loaded=await document.fonts.load('400 32px '+family,'elle lit');
        return {family,loaded:loaded.length,ready:loaded.every(f=>f.status==='loaded'),
          twice:el.closest('.p3-model').firstElementChild.innerText===el.innerText};
      });
      assert.match(font.family,/marelle/i);
      assert(font.loaded>0&&font.ready&&font.twice,JSON.stringify(font));
      const binary=fs.readFileSync('public/fonts/marelle-baton.woff2');
      assert(cache.list.some(p=>p.endsWith('.woff2') && binary.equals(fs.readFileSync(path.join('.next',p.slice(7))))));
      console.log('Retrait d’un atelier conservé. Script et cursive Marelle disponibles sans réseau.');
    }
    await page.goto('about:blank');
    await page.goto(origin+'/tablette#liaison='+randomUUID());
    await page.locator('main [role="alert"]').waitFor();
    assert.deepEqual(await cards(),[]);
    assert.equal(await page.locator('[data-open],button[data-area]').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Une autre liaison ne peut pas rouvrir cette sélection. Navigations réseau',navigations);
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
