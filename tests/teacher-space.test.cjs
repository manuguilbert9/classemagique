// Ces vérifications utilisent les vraies décisions de calendrier et de session,
// avec des comptes fictifs en mémoire. Aucun accès au projet Firebase.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const zlib = require('node:zlib');
const zod = require('zod');

function load(file, dependencies = {}, env = {}) {
  const js = ts.transpileModule(fs.readFileSync('src/' + file + '.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(js, {
    module,
    exports: module.exports,
    Date,
    Buffer,
    Intl,
    process: { env },
    require: (name) => dependencies[name] || {},
  });
  return module.exports;
}
const local = (data) => JSON.parse(JSON.stringify(data));
const home = load('lib/p3-homework');
const training = load('lib/p3-training');
const teacher = load('lib/teacher-space', { './p3-homework': home, './p3-training': training });
const selection = load('lib/p3-selection', { zod });
const session = load('lib/p3-session', { 'node:crypto': require('node:crypto') });
const pack = load('lib/p3-training-pack', { zod, 'node:zlib': zlib, './p3-training': training });

test('Enseignant · accès direct aux sept semaines, y compris avant le début de P3', () => {
  assert.equal(teacher.lessonWeek('2026-12-30'), 15);
  assert.equal(teacher.weekRange(15), '4 au 8 janvier');
  assert.equal(teacher.weekRange(19), '1er au 5 février');
  assert.equal(teacher.weekRange(21), '15 au 19 février');
  for (let i = 0; i < 47; i++) {
    const day = new Date(Date.UTC(2027, 0, 4 + i)).toISOString().slice(0, 10);
    assert.equal(teacher.lessonWeek(day), 15 + Math.floor(i / 7));
  }
  assert.equal(teacher.lessonWeek('2027-02-25'), 21);
  assert.equal(teacher.dueOptions.length, 13);
  assert.equal(teacher.dueDate('2026-12-31'), '2027-01-07');
  for (const plan of home.P3_DATES) assert.equal(teacher.dueDate(plan.date), plan.date);
  assert.equal(teacher.dueDate('2027-01-08'), '2027-01-11');
  assert.equal(teacher.dueDate('2027-02-22'), '2027-02-18');
});

test('Enseignant · retour à la classe pour une adresse inconnue, recherche sans accent', () => {
  for (const bad of ['', '#', '#__proto__', '#inconnue', '#constructor', '#classe?abc'])
    assert.equal(teacher.teacherView(bad), 'accueil');
  for (const view of Object.keys(teacher.views))
    assert.equal(teacher.teacherView('#' + view), view);
  assert.ok(teacher.namesMatch('Émile', ' EMi '));
  assert.ok(!teacher.namesMatch('Émile', 'Eva'));
});

test('Enseignant · papier et double support restent neutres en l’absence de trace numérique', () => {
  const resume = { words: '—', maths: '—', reading: '—' };
  const row = (mode) => ({ id: 'exemple', paper: false, mode, resume });
  assert.equal(teacher.sharedStatus(row('paper')), 'Sur feuille');
  assert.equal(teacher.sharedStatus(row('choice')), 'Feuille ou écran');
  assert.equal(teacher.sharedStatus({ ...row('choice'), paper: true }), 'Fait sur feuille');
  assert.equal(teacher.sharedStatus(row('screen')), null);
  assert.equal(
    teacher.sharedStatus({ ...row('choice'), resume: { ...resume, words: '1 / 6' } }),
    null
  );
});

function setup() {
  const pupils = ['b', 'a'];
  const config = {
    teacher: 'adult',
    sessionKey: 's'.repeat(64),
    rows: pupils.map((id) => ({ id, selection: { activities: [] } })),
  };
  const weeks = Array.from({ length: 7 }, (_, i) => ({
    week: 15 + i,
    dates: teacher.weekRange(15 + i),
    title: 'Exemple',
    activities: ['F1', 'F2', 'M1', 'M2', 'O1', 'O2'].map((code) => ({
      code,
      title: 'Nom',
      steps: [{ prompt: 'Question' }],
      example: 'Modèle',
    })),
  }));
  const raw = zlib
    .brotliCompressSync(
      Buffer.from(
        JSON.stringify({
          version: 1,
          key: 'd'.repeat(64),
          palette: [],
          labels: [],
          rows: pupils.map((id) => ({
            id,
            label: id.toUpperCase(),
            type: 'script',
            weeks,
            goals: weeks.map(() => ['Lecture', 'Nombres', 'Mots']),
          })),
        })
      )
    )
    .toString('base64');
  const env = {
    NODE_ENV: 'production',
    CLASSE_MAGIQUE_P3: JSON.stringify(config),
    CLASSE_MAGIQUE_ATELIERS_P3_1: raw.slice(0, 5),
    CLASSE_MAGIQUE_ATELIERS_P3_2: raw.slice(5, 15),
    CLASSE_MAGIQUE_ATELIERS_P3_3: raw.slice(15),
  };
  const jar = new Map(),
    reads = [],
    writes = [];
  const tables = {
    students: {
      adult: { name: 'Prof', code: '4826' },
      a: { name: 'A', code: '2468', groupId: 'g', levels: { one: 'A' }, fcmToken: 'token' },
      b: { name: 'B', code: '1698', groupId: 'h', levels: { one: 'B' } },
    },
    groups: { g: { name: 'Jardin' }, h: { name: 'Cour' } },
  };
  function read(ref) {
    const { table, id } = ref;
    reads.push(table + '/' + id);
    return { id, ref, exists: () => !!tables[table][id], data: () => tables[table][id] };
  }
  const deps = {
    zod,
    '@/lib/p3-session': session,
    '@/lib/p3-selection': selection,
    '@/lib/p3-training-pack': pack,
    'next/headers': {
      cookies: async () => ({
        get: (k) => jar.get(k),
        set: (k, value, opts) => jar.set(k, { value, ...opts }),
        delete: (k) => jar.delete(k),
      }),
    },
    'firebase/firestore': {
      collection: (_, table) => ({ table }),
      doc: (db, table, id) => (table ? { table, id } : { ...db, id: 'newGroup' }),
      query: (ref, clause) => ({ ...ref, ...clause }),
      where: (key, op, value) => ({ key, value }),
      getDocFromServer: async (ref) => read(ref),
      getDocsFromServer: async ({ table, key, value }) => ({
        docs: Object.keys(tables[table])
          .filter((id) => !key || tables[table][id][key] === value)
          .map((id) => read({ table, id })),
      }),
      runTransaction: async (_, action) =>
        action({
          get: async (ref) => read(ref),
          set: (r, p) => writes.push(['create', r, p]),
          update: (r, p) => writes.push(['edit', r, p]),
          delete: (r) => writes.push(['delete', r]),
        }),
    },
    './students': {
      createStudent: async (...data) => {
        writes.push(['create', ...data]);
        return { id: 'new' };
      },
      updateStudent: async (id, data) => {
        writes.push(['edit', id, data]);
        return { success: true };
      },
      deleteStudent: async (id) => {
        writes.push(['remove', id]);
        return { success: true };
      },
    },
  };
  deps['./p3'] = load('services/p3', deps, env);
  return {
    env,
    jar,
    reads,
    writes,
    tables,
    ...deps['./p3'],
    ...load('services/teacher-space', deps, env),
    ...load('services/teacher-class', deps, env),
  };
}

test('Enseignant · accès direct avec la session de classe, refus du mauvais code et des autres comptes', async () => {
  const f = setup();
  for (const wrong of ['12', 'abcd', 1234, undefined])
    assert.equal(await f.openTeacherSpace(wrong), 'invalid');
  assert.equal(f.reads.length, 0);
  assert.equal(await f.openTeacherSpace('2468'), 'invalid');
  assert.equal(f.jar.size, 0);
  assert.deepEqual(f.reads, ['students/adult']);
  assert.equal(await f.teacherIndex('adult'), 'reconnect');
  assert.equal(await f.classRoster('adult'), 'reconnect');
  assert.equal(await f.pupilCode('adult', 'a'), null);
  assert.deepEqual(local(await f.openTeacherSpace('4826')), { id: 'adult', name: 'Prof' });
  const cookie = f.jar.get('__session');
  assert.ok(cookie.httpOnly && cookie.secure && cookie.sameSite === 'strict');
  assert.equal(await f.currentPeriodSelection('adult'), null);
  assert.equal(await f.teacherIndex('a'), 'reconnect');
  const index = await f.teacherIndex('adult');
  assert.deepEqual(local(index.pupils), [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' },
  ]);
  assert.equal(index.weeks.length, 7);
  assert.deepEqual(Object.keys(index.weeks[0]).sort(), ['dates', 'title', 'week']);
  assert.equal(f.reads.length, 2);
  await f.endPeriodSession();
  assert.equal(await f.teacherIndex('adult'), 'reconnect');
  f.env.CLASSE_MAGIQUE_P3 = '';
  assert.equal(await f.openTeacherSpace('4826'), 'unavailable');
});

test('Enseignant · la liste ne contient aucun code, leur lecture individuelle exige la session', async () => {
  const f = setup();
  await f.openTeacherSpace('4826');
  const list = await f.classRoster('adult');
  assert.deepEqual(local(await f.notebookPupils('adult')), [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' },
  ]);
  assert.equal(await f.notebookPupils('b'), 'reconnect');
  assert.ok(list.students.every((p) => !('code' in p) && !('fcmToken' in p)));
  assert.equal(await f.pupilCode('adult', 'a'), '2468');
  assert.equal(await f.pupilCode('adult', 'adult'), null);
  assert.equal(await f.pupilCode('a', 'b'), null);
  assert.equal(await f.removeProfile('adult', 'adult'), 'invalid');
  assert.equal(await f.saveProfile('a', 'b', { name: 'X' }), 'reconnect');
  assert.equal(await f.saveProfile('adult', 'b', { code: '123' }), 'invalid');
  assert.equal(await f.saveProfile('adult', 'b', { groupId: 'absent' }), 'changed');
  assert.equal(await f.saveProfile('adult', 'b', { nuggets: 1 }), 'invalid');
  assert.equal(f.writes.length, 0);
  assert.equal(await f.saveProfile('adult', 'b', { groupId: 'g' }), 'ok');
  assert.deepEqual(local(f.writes), [['edit', 'b', { groupId: 'g' }]]);
  assert.equal(
    await f.saveProfile('adult', '', { name: '  Test ', code: '4888', groupId: 'g' }),
    'ok'
  );
  assert.deepEqual(f.writes[1], ['create', 'Test', '4888', 'g']);
});

test('Enseignant · les changements de groupe portent seulement sur les élèves cochés ou décochés', async () => {
  const f = setup();
  const edit = {
    id: 'g',
    name: 'Bleu',
    previous: 'Jardin',
    moves: [
      { id: 'a', from: 'g', include: false },
      { id: 'b', from: 'h', include: true },
    ],
  };
  assert.equal(await f.saveClassGroup('adult', edit), 'reconnect');
  await f.openTeacherSpace('4826');
  assert.equal(await f.saveClassGroup('adult', { ...edit, previous: 'Autre' }), 'changed');
  f.tables.students.b.groupId = 'k';
  assert.equal(await f.saveClassGroup('adult', edit), 'changed');
  assert.equal(
    await f.saveClassGroup('adult', { ...edit, moves: [{ id: 'adult', from: '', include: true }] }),
    'invalid'
  );
  assert.equal(f.writes.length, 0);
  f.tables.students.b.groupId = 'h';
  assert.equal(await f.saveClassGroup('adult', edit), 'ok');
  assert.deepEqual(local(f.writes), [
    ['edit', { table: 'groups', id: 'g' }, { name: 'Bleu' }],
    ['edit', { table: 'students', id: 'a' }, { groupId: '' }],
    ['edit', { table: 'students', id: 'b' }, { groupId: 'g' }],
  ]);
});
test('Enseignant · la suppression d’un groupe conserve les comptes et les autres groupes', async () => {
  const f = setup();
  await f.openTeacherSpace('4826');
  assert.equal(
    await f.saveClassGroup('adult', {
      id: 'h',
      name: 'Cour',
      previous: 'Cour',
      moves: [],
      remove: true,
    }),
    'ok'
  );
  assert.deepEqual(local(f.writes), [
    ['delete', { table: 'groups', id: 'h' }],
    ['edit', { table: 'students', id: 'b' }, { groupId: '' }],
  ]);
});
test('Enseignant · les réglages des archives préservent les différences individuelles', async () => {
  const f = setup();
  await f.openTeacherSpace('4826');
  assert.equal(
    await f.editGroupArchive('adult', 'g', ['a', 'b'], { two: 'C' }, { two: true }),
    'changed'
  );
  assert.equal(f.writes.length, 0);
  f.tables.students.b.groupId = 'g';
  assert.equal(
    await f.editGroupArchive('adult', 'g', ['a', 'b'], { two: 'C' }, { two: true }),
    'ok'
  );
  assert.deepEqual(local(f.writes.map((row) => row[2].levels)), [
    { one: 'A', two: 'C' },
    { one: 'B', two: 'C' },
  ]);
});
