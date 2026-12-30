// Tous les comptes, réponses et réglages de ce test sont fictifs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  vm = require('node:vm');
const crypto = require('node:crypto'),
  zlib = require('node:zlib');
const ts = require('typescript');
const zod = require('zod');

function load(file, deps = {}, env = {}, time = {}) {
  const js = ts.transpileModule(fs.readFileSync('src/' + file + '.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  class Clock extends Date {
    constructor(...args) {
      super(...(args.length ? args : [time.now]));
    }
  }
  vm.runInNewContext(js, {
    module,
    exports: module.exports,
    Date: Clock,
    Intl,
    Buffer,
    process: { env },
    require: (n) => deps[n] || {},
  });
  return module.exports;
}
const hw = load('lib/p3-homework');
const training = load('lib/p3-training');
const session = load('lib/p3-session', { 'node:crypto': crypto });
const record = load('lib/p3-homework-record', {
  'node:crypto': crypto,
  'node:zlib': zlib,
  zod,
  './p3-homework': hw,
});
const engine = load('lib/p3-training-pack', {
  'node:zlib': zlib,
  zod,
  './p3-homework-record': record,
  './p3-training': training,
});
const config = {
  teacher: 'prof',
  sessionKey: 's'.repeat(64),
  rows: ['alpha', 'beta'].map((id) => ({ id, selection: { activities: [] } })),
};
const content = {
  version: 1,
  key: 'f'.repeat(64),
  palette: [],
  labels: ['Suite'],
  rows: config.rows.map(({ id }) => ({
    id,
    label: id + ' prénom',
    type: 'script',
    oneLine: false,
    mathFirst: false,
    goals: Array.from({ length: 7 }, () => ['Objectif privé', 'Calcul privé', 'Liste privée']),
    colors: { Masqué: [[6, 0]], Futur: [[5, 0]], Suite: [[5, 0]], Visible: [[7, 0]] },
    weeks: Array.from({ length: 7 }, (_, i) => ({
      week: i + 15,
      title: 'Une semaine ' + i,
      dates: 'Du lundi au vendredi',
      activities: ['F1', 'F2', 'M1', 'M2', 'O1', 'O2', 'P'].map((code) => ({
        title: code === 'P' ? 'Masqué' : i ? 'Futur' : 'Visible',
        code,
        steps: [{ kind: 'act', prompt: 'Test ' + i, model: 'Exemple' }],
        example: 'Mon modèle',
        ...(code === 'P' ? { condition: 'Réservé au professeur', reserve: true } : {}),
      })),
    })),
  })),
};
function encode(v) {
  return zlib.brotliCompressSync(Buffer.from(JSON.stringify(v))).toString('base64');
}
function fixture() {
  const time = { now: '2027-01-05T13:00:00Z' };
  const raw = encode(content);
  const env = {
    CLASSE_MAGIQUE_P3: JSON.stringify(config),
    CLASSE_MAGIQUE_ATELIERS_P3_1: raw.slice(0, 200),
    CLASSE_MAGIQUE_ATELIERS_P3_2: raw.slice(200, 400),
    CLASSE_MAGIQUE_ATELIERS_P3_3: raw.slice(400),
  };
  const docs = new Map();
  let cookie;
  const as = (id) => {
    cookie = session.sessionFor(config.sessionKey, id, new Date(time.now).getTime());
  };
  const store = {
    doc: (_, col, key) => col + '/' + key,
    getDocFromServer: async (key) => ({ data: () => docs.get(key) }),
    runTransaction: async (_, run) =>
      run({ get: store.getDocFromServer, set: (k, v) => docs.set(k, v) }),
  };
  const services = load(
    'services/p3-training',
    {
      'next/headers': { cookies: async () => ({ get: () => ({ value: cookie }) }) },
      '@/lib/p3-selection': load('lib/p3-selection', { zod }),
      '@/lib/p3-session': session,
      '@/lib/p3-homework': hw,
      '@/lib/p3-training-pack': engine,
      'firebase/firestore': store,
    },
    env,
    time
  );
  return { ...services, docs, as, time, env };
}

test('Ateliers · sept ouvertures à minuit à Paris, fin le 19 février inclus', () => {
  const week = (iso) => training.currentWeek(hw.parisClock(new Date(iso)).slice(0, 10));
  assert.equal(week('2027-01-03T22:59:59Z'), undefined);
  for (let i = 0; i < 7; i++) {
    const monday = Date.parse('2027-01-03T23:00:00Z') + i * 604800000;
    assert.equal(week(monday), 15 + i);
    assert.equal(week(monday + 4 * 86400000 + 86399999), 15 + i);
  }
  assert.equal(week('2027-02-19T23:00:00Z'), undefined);
  assert.equal(training.currentWeek('2027-01-32'), undefined);
});
test('Ateliers · catalogue incomplet, identifiant absent ou doublon', () => {
  assert.equal(engine.openTraining('incorrect', config.rows), undefined);
  for (const alter of [
    (p) => p.rows.pop(),
    (p) => (p.rows[0].id = 'beta'),
    (p) => p.rows[0].weeks.pop(),
    (p) => p.rows[1].weeks[4].activities.shift(),
    (p) => (p.rows[0].weeks[5].activities[0].steps = []),
  ]) {
    const data = structuredClone(content);
    alter(data);
    assert.equal(engine.openTraining(encode(data), config.rows), undefined);
  }
});
test('Ateliers · accès refusé sans session, session d’un autre élève ou expirée', async () => {
  const { as, time, docs, getTraining, setTrainingVisible } = fixture();
  assert.equal(await getTraining('alpha', 'alpha'), 'reconnect');
  as('alpha');
  assert.equal(await getTraining('beta', 'beta'), 'reconnect');
  assert.equal(await getTraining('alpha', 'beta'), 'unknown');
  assert.equal(await getTraining('prof', 'beta'), 'reconnect');
  assert.equal(await setTrainingVisible('alpha', 'alpha', 15, 'P', true), false);
  assert.equal(await setTrainingVisible('prof', 'alpha', 15, 'P', true), false);
  assert.equal(docs.size, 0);
  time.now = '2027-01-12T13:00:00Z';
  assert.equal(await getTraining('alpha', 'alpha'), 'reconnect');
});
test('Ateliers · semaine choisie uniquement, aucun corrigé masqué, clé ou nom de camarade', async () => {
  const { as, time, getTraining } = fixture();
  as('alpha');
  for (const week of [14, 16, 15.1, 22, '15', NaN, null])
    assert.equal(await getTraining('alpha', 'alpha', week), 'future');
  const first = await getTraining('alpha', 'alpha');
  assert.equal(first.lesson.week, 15);
  assert.equal(first.weeks.length, 1);
  assert.equal(first.lesson.activities.length, 6);
  assert.doesNotMatch(
    JSON.stringify(first),
    /Masqué|Futur|prénom|alpha|beta|privé|réservé|ffffff|Test 1/i
  );
  assert.deepEqual(Object.keys(first.colors), ['Suite', 'Visible']);
  time.now = '2027-01-25T02:00:00Z';
  as('alpha');
  assert.equal((await getTraining('alpha', 'alpha')).lesson.week, 18);
  assert.equal((await getTraining('alpha', 'alpha', 15)).lesson.week, 15);
  time.now = '2027-02-19T23:00:00Z';
  as('alpha');
  assert.equal(await getTraining('alpha', 'alpha', 15), 'outside');
});
test('Ateliers · le professeur peut préparer sept semaines, masquer puis rouvrir par élève', async () => {
  const { as, time, docs, env, getTraining, setTrainingVisible } = fixture();
  time.now = '2026-12-30T12:00:00Z';
  as('prof');
  const teacher = await getTraining('prof', '');
  assert.equal(teacher.roster.length, 2);
  assert.equal(teacher.goals[0], 'Objectif privé');
  assert.equal(teacher.weeks.length, 7);
  assert.equal(teacher.hidden.join(), 'P');
  for (const args of [
    ['beta', 1, 'P', true],
    ['beta', 15, 'fantôme', true],
    ['alpha', 15, 'P', 'oui'],
    ['', 15, 'P', true],
  ]) {
    assert.equal(await setTrainingVisible('prof', ...args), false);
  }
  assert.equal(await setTrainingVisible('prof', 'alpha', 15, 'P', true), true);
  assert.equal(await setTrainingVisible('prof', 'alpha', 15, 'F1', false), true);
  assert.equal((await getTraining('prof', 'alpha', 15)).hidden.join(), 'F1');
  assert.equal((await getTraining('prof', 'alpha', 16)).hidden.join(), 'P');
  assert.equal((await getTraining('prof', 'beta', 15)).hidden.join(), 'P');
  assert.equal(docs.size, 1);
  const [[name, doc]] = docs;
  assert.match(name, /^p3Training\/[a-f0-9]{64}$/);
  assert.deepEqual(Object.keys(doc), ['box']);
  time.now = '2027-01-05T12:00:00Z';
  as('alpha');
  const student = await getTraining('alpha', 'alpha', 15);
  assert.ok(student.lesson.activities.some((a) => a.code === 'P'));
  assert.ok(!student.lesson.activities.some((a) => a.code === 'F1'));
  assert.doesNotMatch(JSON.stringify(student), /Réservé au professeur|condition|reserve|hidden|roster/);
  docs.set(name, { box: 'endommagé' });
  assert.equal(await getTraining('alpha', 'alpha'), 'unavailable');
  env.CLASSE_MAGIQUE_ATELIERS_P3_2 = '';
  assert.equal(await getTraining('alpha', 'alpha'), 'unavailable');
});
test('Ateliers · les réglages et les devoirs utilisent des documents distincts', () => {
  const a = record.recordFor(content.key, 'alpha'),
    b = engine.settingsFor(content.key, 'alpha');
  assert.notEqual(a.name, b.name);
  assert.throws(() => a.read(b.seal({})));
  assert.throws(() => b.read(a.seal({})));
});
test('Ateliers · déplacements, sommes et pièces répétées', () => {
  for (const route of ['RRDD', 'DRDR', 'DDRR']) assert.ok(training.trace(route, 3, 3).arrived);
  assert.ok(!training.trace('RRDD', 2, 3).inside);
  assert.ok(!training.trace('R?', 2, 2).arrived);
  assert.ok(!training.trace('UDR', 2, 2).inside);
  assert.equal(training.asMoney(340), '3 € 40 c');
  assert.equal(training.asHour(570), '9 h 30');
  assert.ok(training.sameSet([50, 20, 20, 10], [20, 10, 20, 50]));
  assert.ok(!training.sameSet([50, 20, 20, 10], [20, 10, 10, 50]));
});

test('Ateliers · la copie tablette suit exactement les ouvertures de la classe', async () => {
  const { as, time, getTabletTraining, getTraining, setTrainingVisible } = fixture();
  assert.equal(await getTabletTraining('alpha'), 'reconnect');
  as('prof');
  assert.equal(await getTabletTraining('prof'), 'unknown');
  assert.equal(await setTrainingVisible('prof', 'alpha', 15, 'F1', false), true);
  as('alpha');
  assert.equal(await getTabletTraining('beta'), 'reconnect');
  const first = await getTabletTraining('alpha');
  assert.equal(first.length, 1);
  assert(!first[0].lesson.activities.some((a) => ['F1', 'P'].includes(a.code)));
  assert.doesNotMatch(
    JSON.stringify(first),
    /Masqué|Futur|prénom|alpha|beta|privé|réservé|ffffff|Test 1/i
  );
  time.now = '2027-01-25T02:00:00Z';
  as('alpha');
  const many = await getTabletTraining('alpha');
  assert.equal(many.length, 4);
  for (const [i, w] of many.entries()) {
    const onSite = await getTraining('alpha', 'alpha', 15 + i);
    assert.equal(JSON.stringify(w.lesson), JSON.stringify(onSite.lesson));
    assert.deepEqual(Object.keys(w).sort(), [
      'colors',
      'lesson',
      'mathFirst',
      'oneLine',
      'palette',
      'type',
    ]);
  }
  time.now = '2027-02-19T23:00:00Z';
  as('alpha');
  assert.equal(await getTabletTraining('alpha'), 'outside');
});
