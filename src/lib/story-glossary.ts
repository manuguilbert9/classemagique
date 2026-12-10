import { z } from 'zod';

export const storyGlossarySchema = z.array(z.object({
    term: z.string(),
    definition: z.string(),
}));

export type StoryGlossary = z.infer<typeof storyGlossarySchema>;

const frenchWords = /((?:lorsqu|jusqu|puisqu|qu|[cdjlmnst])[’'])(?=\p{L})|(\p{L}[\p{L}\p{M}]*(?:[’'-]\p{L}[\p{L}\p{M}]*)*)/giu;

const normalize = (text: string) => text.normalize('NFC').trim()
    .replace(/[’‘]/g, "'").replace(/\s+/gu, ' ').toLocaleLowerCase('fr');

export function tokenizeStoryText(text: string, glossary: StoryGlossary = []) {
    const definitions = new Map(glossary.map(({ term, definition }) => [normalize(term), definition]));
    const longestTerm = Math.max(1, ...glossary.map(({ term }) => [...term.matchAll(frenchWords)].length));
    const matches = [...text.matchAll(frenchWords)];
    const tokens: { text: string; start: number; isWord: boolean; definition?: string }[] = [];
    let offset = 0;

    for (let index = 0; index < matches.length; index += 1) {
        const match = matches[index];
        const start = match.index;
        if (offset < start) tokens.push({ text: text.slice(offset, start), start: offset, isWord: false });

        let end = start + match[0].length;
        let definition = definitions.get(normalize(match[0]));
        for (let last = Math.min(index + longestTerm - 1, matches.length - 1); last > index; last -= 1) {
            const candidateEnd = matches[last].index + matches[last][0].length;
            const candidate = definitions.get(normalize(text.slice(start, candidateEnd)));
            if (candidate) {
                definition = candidate;
                end = candidateEnd;
                index = last;
                break;
            }
        }
        tokens.push({ text: text.slice(start, end), start, isWord: !!(match[2] || definition), definition });
        offset = end;
    }
    if (offset < text.length) tokens.push({ text: text.slice(offset), start: offset, isWord: false });
    return tokens;
}
