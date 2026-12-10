'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { defineStoryWord } from '@/ai/flows/story-flow';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { SyllableText } from '@/components/syllable-text';
import { tokenizeStoryText, type StoryGlossary } from '@/lib/story-glossary';
import { cn } from '@/lib/utils';

const emptyGlossary: StoryGlossary = [];
const definitions = new Map<string, Promise<string | null>>();

function lookupDefinition(word: string, context: string) {
    const key = JSON.stringify([word, context]);
    const cached = definitions.get(key);
    if (cached) return cached;
    if (definitions.size >= 120) definitions.delete(definitions.keys().next().value!);
    const request = defineStoryWord(word, context).catch(error => {
        if (definitions.get(key) === request) definitions.delete(key);
        throw error;
    });
    definitions.set(key, request);
    return request;
}

type SelectedWord = {
    index: number;
    anchor: HTMLElement;
    interaction: 'hover' | 'tap' | 'keyboard';
};

interface StoryReadingTextProps {
    text: string;
    glossary?: StoryGlossary;
    showSyllables?: boolean;
    className?: string;
    inline?: boolean;
}

export function StoryReadingText({
    text, glossary = emptyGlossary, showSyllables = false, className, inline = false,
}: StoryReadingTextProps) {
    const tokens = useMemo(() => tokenizeStoryText(text, glossary), [text, glossary]);
    const [selected, setSelected] = useState<SelectedWord | null>(null);
    const [result, setResult] = useState<{ word: string; context: string; definition: string | null; failed?: boolean } | null>(null);
    const showTimer = useRef<ReturnType<typeof setTimeout>>();
    const hideTimer = useRef<ReturnType<typeof setTimeout>>();
    const token = selected ? tokens[selected.index] : undefined;
    const context = token ? text.slice(Math.max(0, token.start - 85), token.start + token.text.length + 85) : '';
    const word = token?.text;
    const anchor = useMemo(() => ({ current: selected?.anchor ?? null }), [selected?.anchor]);
    const tooltipId = useId();
    const Text = inline ? 'span' : 'p';

    useEffect(() => () => {
        clearTimeout(showTimer.current);
        clearTimeout(hideTimer.current);
    }, []);

    useEffect(() => {
        if (!word || token?.definition) return;
        let active = true;
        lookupDefinition(word, context).then(
            definition => { if (active) setResult({ word, context, definition }); },
            () => { if (active) setResult({ word, context, definition: null, failed: true }); },
        );
        return () => { active = false; };
    }, [selected, word, context, token?.definition]);

    const close = () => {
        clearTimeout(showTimer.current);
        clearTimeout(hideTimer.current);
        setSelected(null);
    };

    const show = (index: number, anchor: HTMLElement, interaction: SelectedWord['interaction']) => {
        clearTimeout(showTimer.current);
        clearTimeout(hideTimer.current);
        if (result?.failed) setResult(null);
        setSelected({ index, anchor, interaction });
    };

    const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
        if (event.key === 'Escape') {
            close();
            return;
        }
        if (!['Enter', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        const words = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-story-word]')];
        if (!words.length) return;
        event.preventDefault();
        const current = selected ? words.indexOf(selected.anchor) : -1;
        const movement = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
        const index = Math.max(0, Math.min(words.length - 1, current + movement));
        const anchor = words[index];
        show(Number(anchor.dataset.storyWord), anchor, 'keyboard');
        anchor.scrollIntoView({ block: 'nearest' });
    };

    const resolved = result?.word === word && result?.context === context ? result : null;
    const definition = token?.definition ?? resolved?.definition;
    const tooltip = definition ?? (resolved?.failed
        ? 'La définition est indisponible. Réessaie dans un instant.'
        : resolved ? 'Je n’ai pas trouvé d’explication pour ce mot.' : 'Recherche de la définition…');

    return (
        <Popover open={!!token} onOpenChange={open => { if (!open) close(); }}>
            <PopoverAnchor virtualRef={anchor} />
            <Text
                tabIndex={0}
                aria-describedby={selected?.interaction === 'keyboard' ? 'story-word-keyboard ' + tooltipId : 'story-word-keyboard'}
                className={cn('rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/70', className)}
                onKeyDown={onKeyDown}
                onBlur={() => { if (selected?.interaction === 'keyboard') close(); }}
            >
                {tokens.map(({ text, start, isWord, definition }, index) => !isWord ? text : (
                    <span
                        key={start}
                        data-story-word={index}
                        className={cn(
                            'cursor-help rounded-sm decoration-dotted underline-offset-4 hover:underline',
                            definition && 'underline decoration-muted-foreground/60',
                            selected?.index === index && 'bg-primary/10 underline decoration-primary',
                        )}
                        onPointerEnter={event => {
                            if (event.pointerType === 'touch') return;
                            clearTimeout(showTimer.current);
                            clearTimeout(hideTimer.current);
                            if (selected?.index === index) return;
                            const anchor = event.currentTarget;
                            showTimer.current = setTimeout(() => show(index, anchor, 'hover'), 360);
                        }}
                        onPointerLeave={() => {
                            clearTimeout(showTimer.current);
                            if (selected?.interaction === 'hover') {
                                hideTimer.current = setTimeout(close, 180);
                            }
                        }}
                        onClick={event => {
                            if (window.getSelection()?.toString()) return;
                            if (selected?.interaction === 'tap' && selected.index === index) close();
                            else show(index, event.currentTarget, 'tap');
                        }}
                    >
                        {showSyllables ? <SyllableText text={text} /> : text}
                    </span>
                ))}
            </Text>
            {token && <PopoverContent
                id={tooltipId}
                role="tooltip"
                aria-label={'Définition de ' + token.text}
                side="top"
                sideOffset={8}
                collisionPadding={12}
                className="w-64 max-w-[calc(100vw-1.5rem)] px-4 py-3"
                onOpenAutoFocus={event => event.preventDefault()}
                onCloseAutoFocus={event => event.preventDefault()}
                onPointerDownOutside={event => {
                    if (event.target instanceof Element && event.target.closest('[data-story-word]')) event.preventDefault();
                }}
                onPointerEnter={() => clearTimeout(hideTimer.current)}
                onPointerLeave={() => {
                    if (selected?.interaction === 'hover') hideTimer.current = setTimeout(close, 180);
                }}
            >
                <div className="font-headline text-base font-semibold">{token.text}</div>
                <div role="status" className="mt-1 text-sm leading-relaxed">{tooltip}</div>
            </PopoverContent>}
        </Popover>
    );
}
