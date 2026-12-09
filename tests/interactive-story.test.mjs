import assert from 'node:assert/strict';
import test from 'node:test';

import { validateInteractiveStory } from '../src/lib/interactive-story.ts';

function makeStory() {
    const scene = (id, label, left, right) => ({
        id,
        text: `Le passage ${label}`,
        choices: [
            { label: 'Suivre la lumière', nextSceneId: left },
            { label: 'Suivre le chant', nextSceneId: right },
        ],
    });
    const ending = id => ({ id, text: `La fin ${id}`, moral: 'Il faut écouter.', choices: [] });
    return {
        startSceneId: 'depart',
        decisionCount: 3,
        scenes: [
            scene('depart', 'du départ', 'foret', 'grotte'),
            scene('foret', 'de la forêt', 'chene', 'source'),
            scene('grotte', 'de la grotte', 'lac', 'rocher'),
            scene('chene', 'du chêne', 'oiseaux', 'renards'),
            scene('source', 'de la source', 'oiseaux', 'renards'),
            scene('lac', 'du lac', 'poissons', 'tortues'),
            scene('rocher', 'du rocher', 'poissons', 'tortues'),
            ...['oiseaux', 'renards', 'poissons', 'tortues'].map(ending),
        ],
    };
}

test('accepts a story whose opening choice still determines the endings three scenes later', () => {
    assert.doesNotThrow(() => validateInteractiveStory(makeStory()));
});

test('rejects incoherent routes before the child can open them', () => {
    const corruptions = [
        ({ scenes }) => { scenes[0].choices[0].nextSceneId = 'absent'; },
        ({ scenes }) => { scenes[2].choices[0].nextSceneId = 'depart'; },
        ({ scenes }) => { scenes[0].choices[0].nextSceneId = 'oiseaux'; },
        ({ scenes }) => { scenes[4].choices[0].nextSceneId = 'poissons'; },
        ({ scenes }) => { scenes[3].choices[0].nextSceneId = 'renards'; },
        ({ scenes }) => { scenes.at(-1).text = scenes.at(-2).text; },
        ({ scenes }) => { scenes.push({ ...scenes[0], id: 'inutile' }); },
    ];
    for (const corrupt of corruptions) {
        const story = makeStory();
        corrupt(story);
        assert.throws(() => validateInteractiveStory(story));
    }
});
