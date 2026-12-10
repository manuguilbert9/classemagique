import { z } from 'zod';

export const interactiveDecisionCounts = {
    'extra-courte': 3,
    courte: 4,
    moyenne: 6,
    longue: 8,
} as const;

const sceneSchema = z.object({
    id: z.string(),
    text: z.string(),
    choices: z.array(z.object({
        label: z.string(),
        nextSceneId: z.string(),
    })),
    moral: z.string().optional(),
});

export const interactiveScenesSchema = z.object({
    startSceneId: z.string(),
    scenes: z.array(sceneSchema),
});

export const interactiveStorySchema = interactiveScenesSchema.extend({
    decisionCount: z.number().int().min(3).max(8),
    protagonist: z.string().optional(),
});

export type InteractiveStory = z.infer<typeof interactiveStorySchema>;

export function validateInteractiveStory(story: InteractiveStory): void {
    const invalid = (reason: string): never => {
        throw new Error(`Structure du récit interactif invalide (${reason}).`);
    };
    if (story.scenes.length > 40 || story.scenes.some(scene =>
        !/^[a-z0-9-]{1,32}$/.test(scene.id) || !scene.text.trim() || scene.text.length > 4000 ||
        scene.choices.some(({ label }) => !label.trim() || label.length > 100)
    )) invalid('scènes ou choix mal formés');

    const scenes = new Map(story.scenes.map(scene => [scene.id, scene]));
    if (scenes.size !== story.scenes.length) invalid('identifiants en double');

    const depths = new Map<string, number>();
    const endingsByScene = new Map<string, Set<string>>();
    const normalizeText = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();

    function visit(id: string, depth: number): Set<string> {
        const scene = scenes.get(id) ?? invalid('destination absente');
        const previousDepth = depths.get(id);
        if (previousDepth !== undefined && previousDepth !== depth) invalid('boucle ou saut de décision');
        const cachedEndings = endingsByScene.get(id);
        if (cachedEndings) return cachedEndings;
        depths.set(id, depth);

        let endings: Set<string>;
        if (depth === story.decisionCount) {
            if (scene.choices.length || !scene.moral?.trim() || scene.moral.length > 300) invalid('fin incomplète');
            endings = new Set([normalizeText(scene.text)]);
        } else {
            if (scene.choices.length !== 2 || scene.moral) invalid('deux choix attendus avant la fin');
            const [left, right] = scene.choices;
            const leftScene = scenes.get(left.nextSceneId) ?? invalid('destination absente');
            const rightScene = scenes.get(right.nextSceneId) ?? invalid('destination absente');
            if (normalizeText(left.label) === normalizeText(right.label) ||
                normalizeText(leftScene.text) === normalizeText(rightScene.text)) {
                invalid('choix équivalents');
            }
            const leftEndings = visit(leftScene.id, depth + 1);
            const rightEndings = visit(rightScene.id, depth + 1);
            if (depth === 0 && [...leftEndings].some(ending => rightEndings.has(ending))) {
                invalid('le premier choix doit mener à des fins différentes');
            }
            endings = new Set([...leftEndings, ...rightEndings]);
        }
        endingsByScene.set(id, endings);
        return endings;
    }

    visit(story.startSceneId, 0);
    if (depths.size !== scenes.size) invalid('scènes inaccessibles');
}

export const interactiveDraftSchema = z.object({
    protagonist: z.string(),
    opening: z.string(),
    routes: z.array(z.object({
        openingLabel: z.string(),
        episodes: z.array(z.object({
            text: z.string(),
            choices: z.array(z.object({ label: z.string(), effect: z.string() })),
        })),
        endings: z.array(z.object({ text: z.string(), moral: z.string() })),
    })),
});

export function buildInteractiveStory(draft: z.infer<typeof interactiveDraftSchema>, decisionCount: number): InteractiveStory {
    const protagonist = draft.protagonist.trim();
    if (!protagonist || protagonist.length > 50 || draft.routes.length !== 2 ||
        draft.routes.some(route => route.episodes.length !== decisionCount - 1 || route.endings.length !== 2 ||
            route.episodes.some(episode => !episode.text.trim() || episode.choices.length !== 2 ||
                episode.choices.some(choice => !choice.effect.trim())) ||
            route.endings.some(ending => !ending.text.trim()))) {
        throw new Error('Deux parcours complets avec deux conséquences et deux fins par parcours sont attendus.');
    }

    const startSceneId = 'depart';
    const scenes: InteractiveStory['scenes'] = [{
        id: startSceneId,
        text: draft.opening.trim(),
        choices: draft.routes.map((route, index) => ({ label: route.openingLabel.trim(), nextSceneId: 'route-' + index + '-1' })),
    }];

    draft.routes.forEach((route, routeIndex) => {
        const lane = 'route-' + routeIndex + '-';
        const destination = (step: number, option: number) => lane + step + '-' + option;
        route.episodes.forEach((episode, index) => {
            const step = index + 1;
            const choices = episode.choices.map((choice, option) => ({
                label: choice.label.trim(),
                nextSceneId: destination(step + 1, option),
            }));
            const previous = route.episodes[index - 1];
            if (previous) {
                previous.choices.forEach((choice, option) => {
                    scenes.push({
                        id: destination(step, option),
                        text: choice.effect.trim() + ' ' + episode.text.trim(),
                        choices,
                    });
                });
            } else {
                scenes.push({ id: lane + step, text: episode.text.trim(), choices });
            }
        });
        const lastEpisode = route.episodes[route.episodes.length - 1];
        route.endings.forEach((ending, option) => {
            scenes.push({
                id: destination(decisionCount, option),
                text: lastEpisode.choices[option].effect.trim() + ' ' + ending.text.trim(),
                choices: [],
                moral: ending.moral.trim(),
            });
        });
    });

    const story = { startSceneId, decisionCount, protagonist, scenes };
    validateInteractiveStory(story);
    return story;
}
