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
      assertMp3(audioFile, { requiresKore: board.id <= 15 });
    }
  }
  for (const prompt of ['consigne', 'bravo', 'reessaie', 'suivant', 'termine']) {
    assertMp3(join(media, 'audio', prompt + '.mp3'), { requiresKore: true });
  }

  // These anchors protect both filename conventions (round for audio, answer for image).
  const first = boards[0].messages[0];
  assert.deepEqual(first, { owner: 'Lila', text: 'Mon bonnet est bleu. Une lune le décore.', answer: 5 });
  assert.deepEqual(boards[0].messages[6], { owner: 'Rita', text: 'Mon bonnet est bleu. Un vélo le décore.', answer: 8 });
  assert.equal(sha256('audio/1-1.mp3'), 'c81f7824ab07f571df00a8554848c07263949edb0da20bc04f30f5bbbd836890');
  assert.equal(sha256(`images/1-${first.answer}.webp`), '53bf104090cd2cbd623abdac854d7ee8a7749366dfc51d4059ed97af9845a256');
  assert.equal(sha256('audio/1-7.mp3'), '730743e0991c10dd4e486919daa88142e6b2eac90b0cd73bbb05db43d9d4fc40');
  assert.equal(sha256('images/1-8.webp'), '7b03d6c7380341b327f5856833d7f13e28c558e7ab54818d43c3d526e03c3ba1');
  assert.deepEqual(boards[3].messages[1], { owner: 'Malo', text: 'Mes lunettes sont grises. Le verre est rond.', answer: 1 });
  assert.equal(sha256('audio/15-8.mp3'), '09d0cf7c58cdb1a377e4806cb4c5bcdb21e942b7dc72a4519227ca1e3c19a74b');
  const last = boards[29].messages[7];
  assert.deepEqual(last, { owner: 'Nina', text: 'Mon carnet est mauve. Le dos est lisse.', answer: 5 });
  assert.equal(sha256('audio/30-8.mp3'), '1e2aaa6f14250799776271d2f15b90222b5e084fe592e03d2d54535e619133c0');
  assert.equal(sha256(`images/30-${last.answer}.webp`), '2156bcc75c3c996e8f53f26273350b7dd71bc67868549ae53f600aa9c5b4bff6');
});

function assertMp3(file, { requiresKore }) {
  const audio = readFileSync(file);
  assert.equal(audio.toString('ascii', 0, 3), 'ID3', file);
  // The four syncsafe bytes give the ID3 tag length, excluding its ten-byte header.
  const tagLength = audio.subarray(6, 10).reduce((length, byte) => length * 128 + byte, 0);
  const frameOffset = 10 + tagLength;
  assert.ok(audio.length > frameOffset + 1024, file);
  assert.ok(audio[frameOffset] === 0xff && (audio[frameOffset + 1] & 0xe0) === 0xe0, file);
  if (!requiresKore) return;
  assert.equal(audio[3], 3, file);
  const tag = audio.subarray(10, frameOffset);
  const artist = tag.indexOf('TPE1');
  assert.ok(artist >= 0, `${file} : artiste absent`);
  const length = tag.readUInt32BE(artist + 4);
  // The first payload byte is the text encoding, the last is the terminator.
  assert.equal(tag.toString('latin1', artist + 11, artist + 10 + length).replace(/\0$/, ''), 'Google Gemini / voix Kore', file);
}

function sha256(relativePath) {
  return createHash('sha256').update(readFileSync(join(media, relativePath))).digest('hex');
}
