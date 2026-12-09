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
