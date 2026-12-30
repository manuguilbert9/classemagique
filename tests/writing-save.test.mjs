import test from 'node:test';
import assert from 'node:assert/strict';
import { createWritingSave } from '../src/lib/writing-save.ts';

test('Cahier · rouvrir le dernier texte confirmé sans écrire deux fois', async () => {
    const written = [];
    const file = createWritingSave('avant', async html => {
        written.push(html);
        return { success: true };
    });
    await file.flush();
    assert.deepEqual(written, []);
    file.edit('<p>Une phrase.</p>');
    assert.equal(file.saved, false);
    assert.ok(await file.flush());
    assert.equal(file.saved, true);
    assert.ok(await file.flush());
    assert.deepEqual(written, ['<p>Une phrase.</p>']);
    assert.equal(file.content, written[0]);
});

test('Cahier · attendre la dernière frappe en cas de retour pendant une sauvegarde', async () => {
    const writes = [];
    const first = Promise.withResolvers();
    const file = createWritingSave('', async html => {
        writes.push(html);
        return writes.length === 1 ? first.promise : { success: true };
    });
    file.edit('Une');
    const autosave = file.flush();
    file.edit('Une ligne');
    const back = file.flush();
    file.edit('Une ligne de texte.');
    assert.equal(file.saved, false);
    assert.deepEqual(writes, ['Une']);
    first.resolve({ success: true });
    assert.deepEqual(await Promise.all([autosave, back]), [true, true]);
    assert.deepEqual(writes, ['Une', 'Une ligne de texte.']);
    assert.equal(file.saved, true);
    assert.equal(file.content, writes[1]);
});

test('Cahier · attendre aussi une annulation pendant une écriture', async () => {
    const writes = [];
    const file = createWritingSave('avant', async html => {
        writes.push(html);
        return { success: true };
    });
    file.edit('après');
    const saving = file.flush();
    file.edit('avant');
    assert.equal(file.saved, false);
    await saving;
    assert.deepEqual(writes, ['après', 'avant']);
    assert.equal(file.saved, true);
});

test('Cahier · conserver le texte si le service refuse ou le réseau coupe puis réessayer', async () => {
    let count = 0;
    const file = createWritingSave('', async () => {
        count++;
        if (count === 1) return { success: false };
        if (count === 2) throw Error('Déconnecté');
        return { success: true };
    });
    file.edit('Texte à garder');
    for (let i=0; i<2; i++) {
        assert.equal(await file.flush(), false);
        assert.equal(file.content, 'Texte à garder');
        assert.equal(file.saved, false);
    }
    assert.equal(await file.flush(), true);
    assert.equal(file.saved, true);
    assert.equal(count, 3);
});
