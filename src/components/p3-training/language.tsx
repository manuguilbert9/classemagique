'use client';

import { useContext, useState } from 'react';
import { Check, Music2, Paintbrush } from 'lucide-react';
import { sameAnswer, type Word } from '@/lib/p3-homework';
import type { Step, Scene } from '@/lib/p3-training';
import { sameSet } from '@/lib/p3-training';
import { ReadingStyle, Text, Model, Listen } from '../p3-homework/text';
import { Visual } from '../p3-homework/visual';
import { Hint, Next, Undo, Verify, type Progress } from './actions';
import { Board } from './geometry';

export function Passage({ scene, oneLine }: { scene: Scene; oneLine: boolean }) {
  const [line, setLine] = useState(0);
  const [all, setAll] = useState(!oneLine);
  const [show, setShow] = useState(false);
  if (scene.kind === 'visual') {
    const v = scene.visual;
    const steps =
      v.kind === 'product'
        ? [v.value * (v.by % 10), v.value * (v.wrong ? 1 : 10), v.value * v.by].map((n) => ({
            answer: String(n),
            prompt: '',
            hint: '',
          }))
        : [];
    return (
      <div className="p3-visual">
        <Visual item={{ visual: v, steps }} step={v.kind === 'product' ? 2 : 0} />
      </div>
    );
  }
  if (scene.kind === 'board') return <Board width={scene.width} height={scene.height} visited={[0]} />;
  if (scene.kind === 'timetable')
    return (
      <div className="tr-timetable">
        <table>
          <thead>
            <tr>
              {['Heure', 'Atelier', 'Salle'].map((s) => (
                <th key={s}>
                  <Text s={s} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {scene.rows.map((r, i) => (
              <tr key={i}>
                {r.map((t, j) => (
                  <td key={j}>
                    <Text s={t} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {scene.notice && (
          <div className="p3-controls">
            <Text s={scene.notice} />
            <Listen s={scene.notice} />
          </div>
        )}
      </div>
    );
  const oral = scene.kind === 'oral';
  const lines = scene.lines;
  const single = !(all || lines.length === 1 || oral);
  return (
    <div className={'tr-passage' + (oral ? ' p3-adult' : '')}>
      <div className="p3-controls">
        <Listen s={single ? lines[line] : lines.join(' ')} />
        {oral ? (
          <button type="button" onClick={() => setShow(!show)} aria-expanded={show}>
            <Text s={show ? 'Masquer le texte' : 'Texte à lire à deux'} />
          </button>
        ) : (
          lines.length > 1 && (
            <button type="button" onClick={() => setAll(!all)}>
              <Text s={all ? 'Une phrase à la fois' : 'Tout le passage'} />
            </button>
          )
        )}
      </div>
      {(!oral || show) && (
        <div className="p3-reading" aria-live="polite">
          {lines.map((s, i) =>
            !single || i === line ? (
              <p key={i}>
                <Text s={s} arcs={scene.arcs?.[i]} />
              </p>
            ) : null
          )}
        </div>
      )}
      {single && (
        <div className="p3-controls">
          <button type="button" disabled={!line} onClick={() => setLine(line - 1)}>
            <Text s="Précédent" />
          </button>
          {line + 1} / {lines.length}
          <button type="button" disabled={line === lines.length - 1} onClick={() => setLine(line + 1)}>
            <Text s="Phrase suivante" />
          </button>
        </div>
      )}
    </div>
  );
}

export function Choice({
  step,
  go,
}: Progress & { step: Extract<Step, { kind: 'choice' | 'pick' | 'order' }> }) {
  const [selected, select] = useState<number[]>([]);
  const ordered = step.kind === 'order',
    multi = step.kind === 'pick';
  const words = (ids: number[]) => ids.map((id) => step.choices[id]).join(' ');
  const valid = multi ? sameSet(selected, step.correct) : words(selected) === step.answer;
  const answer = multi ? words(step.correct) : step.answer;
  const tap = (i: number) => {
    if (!ordered && !multi) select([i]);
    else if (selected.includes(i)) select(selected.filter((s) => s !== i));
    else select([...selected, i]);
  };
  return (
    <>
      {ordered && (
        <div className="tr-sequence">
          <div aria-live="polite" className="tr-output">
            <Text s={words(selected) || '…'} />
          </div>
          <Undo disabled={!selected.length} undo={() => select(selected.slice(0, -1))} />
        </div>
      )}
      <div className={multi ? 'tr-lines' : 'p3-choices'} data-response={step.kind}>
        {step.choices.map((s, i) => {
          const icon = step.kind === 'choice' && step.icons?.[i];
          const chosen = selected.includes(i);
          return (
            <button
              key={i}
              type="button"
              onClick={() => tap(i)}
              aria-pressed={chosen}
              disabled={ordered && chosen}
            >
              {chosen && <Check size={23} aria-hidden />}
              {icon === 'music' ? (
                <Music2 size={37} aria-hidden />
              ) : icon === 'paint' ? (
                <Paintbrush size={37} aria-hidden />
              ) : null}
              <span>
                <Text s={s} />
              </span>
            </button>
          );
        })}
      </div>
      <Verify
        go={go}
        revision={JSON.stringify(selected)}
        correct={valid}
        ready={ordered ? selected.length === step.choices.length : selected.length > 0}
        hint={step.hint}
        feedback={step.feedback}
        solution={<Text s={answer} />}
      />
    </>
  );
}

export function Response({
  step,
  go,
}: Progress & { step: Extract<Step, { kind: 'input' | 'writing' | 'say' | 'act' }> }) {
  const writing = step.kind === 'writing',
    input = step.kind === 'input';
  const [value, setValue] = useState(writing ? step.draft || '' : '');
  const [model, show] = useState(false);
  const [typing, setTyping] = useState(writing || input);
  if (input) {
    const numeric = /^\d+$/.test(step.answer);
    const valid = [step.answer, ...(step.accept || [])].some((a) =>
      sameAnswer(numeric ? value.replace(/\s/g, '') : value, a)
    );
    return (
      <>
        <label className="tr-field">
          <Text s="Ma réponse" />
          <input
            type="text"
            className="p3-input"
            maxLength={96}
            data-response="input"
            value={value}
            inputMode={numeric ? 'numeric' : 'text'}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        <Verify
          go={go}
          correct={valid}
          revision={value}
          ready={!!value.trim()}
          hint={step.hint}
          feedback={step.feedback}
          solution={<Text s={step.answer} />}
        />
      </>
    );
  }
  return (
    <>
      {!typing && step.kind === 'say' && (
        <button type="button" onClick={() => setTyping(true)}>
          <Text s="Écrire ma réponse" />
        </button>
      )}
      {typing && (
        <label className="tr-field">
          <Text s="Ma réponse" />
          <textarea
            data-response="writing"
            autoComplete="off"
            spellCheck={false}
            autoCorrect="off"
            rows={3}
            maxLength={750}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
      )}
      {typing && value.trim() && <Listen s={value} />}
      {step.hint && <Hint s={step.hint} />}
      {writing && (
        <div className="tr-review">
          {step.verify.map((s, i) => (
            <label key={i}>
              <input type="checkbox" />
              <Text s={s} />
            </label>
          ))}
        </div>
      )}
      <div className="p3-controls">
        <button type="button" data-action="model" aria-expanded={model} onClick={() => show(!model)}>
          <Text s={model ? 'Masquer la piste' : 'Une piste pour comparer'} />
        </button>
      </div>
      {model && (
        <div className="tr-tip">
          <Text s={step.model} />
          <Listen s={step.model} />
        </div>
      )}
      <Next go={go} label={writing ? 'Après ma relecture' : 'Suite'} />
    </>
  );
}

export function WordLab({ word, go }: Progress & { word: Word }) {
  const { type } = useContext(ReadingStyle);
  const cards = type === 'cards';
  const [tiles, setTiles] = useState(cards);
  const [hidden, hide] = useState(false);
  const [tapped, tap] = useState<number[]>([]);
  const [typed, write] = useState('');
  const prefix = word.given || '';
  const target = word.text.slice(prefix.length);
  const letters = Array.from(target);
  const pool = word.pool || [...letters.slice(1).reverse(), letters[0]];
  const proposed = tiles ? tapped.map((i) => pool[i]).join('') : typed.trim();
  const valid = sameAnswer(prefix + proposed, word.text) || (!cards && sameAnswer(proposed, word.text));
  return (
    <>
      <div className="p3-controls">
        <Listen s={word.text} />
        <button type="button" data-action="hide-word" onClick={() => hide(!hidden)}>
          <Text s={hidden ? 'Revoir le modèle' : 'Cacher le modèle'} />
        </button>
      </div>
      {hidden ? (
        <div className="p3-model p3-muted">
          <Text s="Modèle caché" />
        </div>
      ) : (
        <Model word={word} />
      )}
      {!cards && (
        <div className="p3-controls" role="group" aria-label="Façon de répondre">
          <button type="button" aria-pressed={!tiles} onClick={() => setTiles(false)}>
            <Text s="Clavier" />
          </button>
          <button
            type="button"
            aria-pressed={tiles}
            data-action="letters"
            onClick={() => setTiles(true)}
          >
            <Text s="Lettres" />
          </button>
        </div>
      )}
      {tiles ? (
        <>
          <div className="p3-tiles tr-word" aria-live="polite">
            <b>
              <Text s={prefix} />
            </b>
            <span>{proposed || '…'}</span>
          </div>
          <div className="p3-controls" data-response="tiles">
            {pool.map((s, i) => (
              <button
                key={i}
                type="button"
                className="p3-tile"
                disabled={tapped.includes(i) || tapped.length === (word.tiles?.length || letters.length)}
                onClick={() => tap([...tapped, i])}
              >
                {s}
              </button>
            ))}
          </div>
          <Undo disabled={!tapped.length} undo={() => tap(tapped.slice(0, -1))} />
        </>
      ) : (
        <label className="tr-field">
          <Text s="Mon mot" />
          <span className="tr-type">
            <b>
              <Text s={prefix} />
            </b>
            <input
              type="text"
              data-response="word"
              className={'p3-input' + (type === 'cap' ? ' p3-caps' : '')}
              maxLength={60}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              autoCorrect="off"
              value={typed}
              onChange={(e) => write(e.target.value)}
            />
          </span>
        </label>
      )}
      <Verify
        go={go}
        revision={proposed}
        correct={valid}
        ready={!!proposed}
        feedback="C’est le même mot."
        hint="Compare avec le modèle. Tu peux corriger ton essai."
        solution={<Model word={word} />}
      />
    </>
  );
}
