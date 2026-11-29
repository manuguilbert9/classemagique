const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { createHash } = require('node:crypto');
const boards = require('../src/lib/objets-trouves.json');

const media = join(__dirname, '../public/objets-trouves');
const families = ['Bonnets', 'Gants', 'Écharpes', 'Lunettes', 'Chaussures', 'Sacs à dos', 'Trousses', 'Gourdes',
  'Parapluies', 'Casquettes', 'Valises', 'Bottes', 'Tasses', 'Moufles', 'Carnets'];
// Numbers on the projected boards, in the order of the eight recorded messages.
const answersByBoard = [
  '57423186', '48237516', '28564731', '41653827', '61378542', '48731526', '62853714', '25786341',
  '76342581', '42387651', '56478213', '63782154', '38476251', '67854123', '21847365', '21385764',
  '35186472', '57138624', '85426371', '24153876', '24638751', '87254316', '28653471', '48216357',
  '28641537', '68215473', '73154682', '37156824', '62518743', '86132475',
];

test('les messages enregistrés correspondent aux huit réponses de chaque planche des objets trouvés', () => {
  assert.equal(boards.length, answersByBoard.length);
  for (const [index, board] of boards.entries()) {
    assert.equal(board.id, index + 1);
    assert.equal(board.name, families[index % families.length]);
    const answers = board.messages.map(message => message.answer);
    assert.deepEqual([...answers].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8]);
    assert.equal(answers.join(''), answersByBoard[index], `corrigé de la planche ${board.id}`);
    assert.equal(new Set(board.messages.map(message => message.text)).size, 8);
    assert.equal(new Set(board.messages.map(message => message.owner)).size, 8);

    for (const [round, message] of board.messages.entries()) {
      assert.match(message.owner, /^\p{Lu}\p{Ll}+$/u);
      assert.match(message.text, /^[^<>]+\. [^<>]+\.$/u);
      const imageFile = join(media, 'images', `${board.id}-${message.answer}.webp`);
      const image = readFileSync(imageFile);
      assert.equal(image.toString('ascii', 0, 4), 'RIFF', imageFile);
      assert.equal(image.toString('ascii', 8, 12), 'WEBP', imageFile);
      assert.equal(image.readUInt32LE(4) + 8, image.length, imageFile);

      const audioFile = join(media, 'audio', `${board.id}-${round + 1}.mp3`);
      assertMp3(audioFile);
    }
  }
  for (const prompt of ['consigne', 'bravo', 'reessaie', 'suivant', 'termine']) {
    assertMp3(join(media, 'audio', prompt + '.mp3'));
  }

  // These anchors protect both filename conventions (round for audio, answer for image).
  const first = boards[0].messages[0];
  assert.deepEqual(first, { owner: 'Lila', text: 'Mon bonnet est lilas. Une lune le décore.', answer: 5 });
  assert.equal(sha256('audio/1-1.mp3'), 'a6eb89d27d4bf08d501aab3ebc8a05eb4e0188a7e561e534ed369288d49e113d');
  assert.equal(sha256(`images/1-${first.answer}.webp`), 'edabc183bebba76387adf59889edfe940b2c0bfedda19fc2b2c39ad223b5a401');
  assert.deepEqual(boards[3].messages[1], { owner: 'Malo', text: 'Mes lunettes sont grises. Le verre est rond.', answer: 1 });
  const last = boards[29].messages[7];
  assert.deepEqual(last, { owner: 'Nina', text: 'Mon carnet est mauve. Le dos est lisse.', answer: 5 });
  assert.equal(sha256('audio/30-8.mp3'), '1e2aaa6f14250799776271d2f15b90222b5e084fe592e03d2d54535e619133c0');
  assert.equal(sha256(`images/30-${last.answer}.webp`), '2156bcc75c3c996e8f53f26273350b7dd71bc67868549ae53f600aa9c5b4bff6');
});

function assertMp3(file) {
  const audio = readFileSync(file);
  const hasTag = audio.toString('ascii', 0, 3) === 'ID3';
  const startsWithFrame = audio[0] === 0xff && (audio[1] & 0xe0) === 0xe0;
  assert.ok(audio.length > 1024 && (hasTag || startsWithFrame), file);
}

function sha256(relativePath) {
  return createHash('sha256').update(readFileSync(join(media, relativePath))).digest('hex');
}
