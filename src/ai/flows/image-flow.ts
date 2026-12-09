'use server';

import { z } from 'zod';
import { uploadDataURI } from '@/services/storage';

const ImageInputSchema = z.object({
    storyTitle: z.string().trim().min(1),
    storyContent: z.string().trim().min(1),
    tone: z.enum(['aventure', 'comique', 'effrayante', 'terrifiante', 'cauchemardesque']),
});

export type ImageInput = z.infer<typeof ImageInputSchema>;
export type ImageOutput = { imageUrl: string };

const styleMap = {
    aventure: 'Une scène dynamique, des couleurs riches, des personnages expressifs.',
    comique: 'Un dessin animé aux couleurs vives, avec des expressions comiques.',
    effrayante: 'Un conte fantastique légèrement inquiétant, éclairé par des lueurs mystérieuses.',
    terrifiante: 'Une ambiance gothique et mystérieuse, stylisée pour un jeune public.',
    cauchemardesque: 'Une atmosphère onirique et gothique, avec des personnages étranges et attachants.',
};

export async function generateImage(input: ImageInput): Promise<ImageOutput> {
    const { storyTitle, storyContent, tone } = ImageInputSchema.parse(input);
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) throw new Error('OPENAI_API_KEY est nécessaire pour générer une illustration.');

    const prompt = `Illustre le début d'un récit pour enfants comme une couverture de livre au format portrait 3:4.
${styleMap[tone]}
Fais ressortir les personnages et les lieux du début du récit, avec des traits doux et stylisés et une composition lisible.
Ne représente aucune violence et n'ajoute ni texte, ni lettres, ni chiffres sur l'image.
Titre et extrait à utiliser comme référence : ${JSON.stringify({ title: storyTitle.slice(0, 200), excerpt: storyContent.slice(0, 1200) })}`;

    const response = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            model: 'gpt-image-2',
            prompt,
            size: '960x1280',
            quality: 'medium',
            output_format: 'webp',
        }),
        signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok) {
        const requestId = response.headers.get('x-request-id');
        throw new Error(`GPT Image 2 a répondu avec le statut ${response.status}${requestId ? ` (${requestId})` : ''}.`);
    }

    const result = await response.json() as { data?: { b64_json?: string }[] };
    const base64Image = result.data?.[0]?.b64_json;
    if (typeof base64Image !== 'string' || !base64Image) throw new Error("GPT Image 2 n'a renvoyé aucune illustration.");

    return { imageUrl: await uploadDataURI(`data:image/webp;base64,${base64Image}`, 'story-images') };
}
