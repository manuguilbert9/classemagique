import assert from 'node:assert/strict';
import test from 'node:test';
import { buildInteractiveStory, validateInteractiveStory } from '../src/lib/interactive-story.ts';
import { tokenizeStoryText } from '../src/lib/story-glossary.ts';

test('each choice supplies its own transition before the next scene or ending', () => {
    const route = subject => ({
        openingLabel: 'Suivre ' + subject,
        episodes: [
            {
                text: subject + ' mène Lina jusqu’au pont.',
                choices: [
                    { label: 'Appeler', effect: 'Un ami lui répond de loin.' },
                    { label: 'Siffler', effect: 'Un oiseau s’envole du pont.' },
                ],
            },
            {
                text: 'Lina passe le pont et découvre une barque.',
                choices: [
                    { label: 'Grimper dans la barque', effect: 'La barque glisse sur l’eau.' },
                    { label: 'Tirer la barque', effect: 'La barque vient près du bord.' },
                ],
            },
        ],
        endings: [
            { text: subject + ' retrouve Lina sur l’autre rive.', moral: 'Un ami aide à avancer.' },
            { text: subject + ' rentre au village avec Lina.', moral: 'On peut faire demi-tour.' },
        ],
    });
    const adventure = buildInteractiveStory({
        protagonist: 'Lina',
        opening: 'Lina veut rentrer chez elle.',
        routes: [route('Milo'), route('Nino')],
    }, 3);
    validateInteractiveStory(adventure);
    const scenes = new Map(adventure.scenes.map(scene => [scene.id, scene]));
    const opening = scenes.get(adventure.startSceneId);
    const first = scenes.get(opening.choices[0].nextSceneId);
    const called = scenes.get(first.choices[0].nextSceneId);
    const whistled = scenes.get(first.choices[1].nextSceneId);
    assert.equal(called.text, 'Un ami lui répond de loin. Lina passe le pont et découvre une barque.');
    assert.equal(whistled.text, 'Un oiseau s’envole du pont. Lina passe le pont et découvre une barque.');
    assert.equal(scenes.get(called.choices[0].nextSceneId).text,
        'La barque glisse sur l’eau. Milo retrouve Lina sur l’autre rive.');
    assert.equal(adventure.protagonist, 'Lina');
});

test('glossary matches French elisions and expressions without changing the displayed text', () => {
    const phrase = 'L’ÉCUREUIL tire sur la corde de cloche. Quelqu’un répond !';
    const tokens = tokenizeStoryText(phrase, [
        { term: 'écureuil', definition: 'Un petit animal qui grimpe aux arbres.' },
        { term: 'corde', definition: 'Un gros fil solide.' },
        { term: 'corde de cloche', definition: 'Une corde que l’on tire pour faire sonner la cloche.' },
    ]);
    assert.equal(tokens.map(token => token.text).join(''), phrase);
    assert.equal(tokens.find(token => token.text === 'ÉCUREUIL').definition, 'Un petit animal qui grimpe aux arbres.');
    assert.equal(tokens.find(token => token.text === 'corde de cloche').definition, 'Une corde que l’on tire pour faire sonner la cloche.');
    assert.equal(tokens.find(token => token.text === 'Quelqu’un').isWord, true);
    assert.equal(tokens.find(token => token.text === 'L’').isWord, false);
});
