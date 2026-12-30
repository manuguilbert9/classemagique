'use client';

import { useState } from 'react';
import { ArrowRight, ArrowUpLeft, Minus, Plus } from 'lucide-react';
import type { Game } from '@/lib/p3-training';
import { Text } from '../p3-homework/text';
import { Stock } from '../p3-homework/shop';
import { range, Verify, Undo, type Progress } from './actions';

type Of<K extends Game['kind']> = Progress & { game: Extract<Game, { kind: K }> };
function Cubes({ n, group = '' }: { n: number; group?: string }) {
  return (
    <span className={'tr-cubes ' + group} role="img" aria-label={n + ' cubes'}>
      {range(n).map((i) => (
        <i key={i} />
      ))}
    </span>
  );
}
export function Split({
  game,
  previous,
  go,
  hint,
  remember,
}: Of<'split' | 'house'> & { previous?: number[]; remember: (parts: number[]) => void }) {
  const [picked, pick] = useState<number>();
  const adapt = game.kind === 'split' && game.adapt;
  const total =
    game.kind === 'split'
      ? adapt
        ? (picked ?? (game.different && previous ? previous[0] + previous[1] : game.total))
        : game.total
      : picked;
  const [taps, tap] = useState<number[]>([]);
  if (!total)
    return (
      <div className="p3-choices">
        {game.kind === 'house' &&
          game.values.map((n) => (
            <button type="button" key={n} data-total={n} onClick={() => pick(n)}>
              {n}
            </button>
          ))}
      </div>
    );
  const left = taps.filter((i) => i === 0).length;
  const right = taps.length - left;
  const remaining = total - taps.length;
  const other = game.kind === 'split' && game.different && previous;
  const repeated = other && left === other[0] && right === other[1];
  return (
    <>
      {adapt && !other && (
        <div className="p3-choices">
          {[4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={n === total}
              onClick={() => {
                pick(n);
                tap([]);
              }}
            >
              {n}
            </button>
          ))}
        </div>
      )}
      {other && (
        <div className="tr-before">
          <Text s="Avant" />
          <Cubes n={other[0]} />
          <b>+</b>
          <Cubes n={other[1]} />
        </div>
      )}
      <div className="tr-pool">
        <Cubes n={remaining} />
        {!remaining && (
          <b>
            {left} + {right}
          </b>
        )}
      </div>
      <div className="tr-halves">
        {[left, right].map((n, i) => (
          <button
            type="button"
            disabled={!remaining}
            data-side={i}
            key={i}
            aria-label={i ? 'Mettre un cube à droite' : 'Mettre un cube à gauche'}
            onClick={() => tap([...taps, i])}
          >
            <Cubes n={n} />
            {!!remaining && <Plus aria-hidden />}
          </button>
        ))}
      </div>
      <Undo undo={() => tap(taps.slice(0, -1))} disabled={!taps.length} />
      <Verify
        go={go}
        revision={String(taps)}
        onSuccess={() => remember([left, right])}
        ready={!remaining}
        correct={left > 0 && right > 0 && !repeated}
        hint={hint}
        wrong={repeated ? 'Les deux parts doivent changer.' : hint}
        feedback={left + ' + ' + right + ' = ' + total}
      />
    </>
  );
}

export function Match({ game, go, hint }: Of<'match'>) {
  const [value, setValue] = useState(game.b);
  const [placed, place] = useState(0);
  const [choice, choose] = useState(-1);
  const amounts = [game.select ? value - 1 : game.a, value];
  const count = Math.min(...amounts);
  return (
    <>
      {game.select && (
        <div className="p3-choices">
          {[4, 5, 6, 7, 8].map((n) => (
            <button
              type="button"
              key={n}
              aria-pressed={n === value}
              onClick={() => {
                setValue(n);
                place(0);
                choose(-1);
              }}
            >
              {n}
            </button>
          ))}
        </div>
      )}
      {placed === count && (
        <p>
          <Text s="Quelle ligne a le plus de cubes ?" />
        </p>
      )}
      <div className="tr-pairing">
        {amounts.map((n, k) => (
          <button
            type="button"
            data-row={k}
            key={k}
            disabled={placed < count}
            aria-label={k ? 'Ligne du bas' : 'Ligne du haut'}
            aria-pressed={choice === k}
            onClick={() => choose(k)}
          >
            {range(n).map((i) => (
              <i key={i} data-paired={i < placed} />
            ))}
          </button>
        ))}
      </div>
      {placed < count ? (
        <button
          type="button"
          className="p3-primary"
          data-action="pair"
          onClick={() => place(placed + 1)}
        >
          <Text s="Faire une paire" />
        </button>
      ) : (
        <Verify
          go={go}
          hint={hint}
          correct={amounts[choice] === Math.max(...amounts)}
          ready={choice >= 0}
          revision={String(choice)}
        />
      )}
    </>
  );
}

export function Grow({ game, hint, go }: Of<'grow'>) {
  const [more, setMore] = useState(0);
  return (
    <>
      <div className="tr-pool">
        <div className="tr-start">
          <Cubes n={game.start} />
          <b>{game.start}</b>
        </div>
        <Plus size={27} aria-hidden />
        <Cubes n={more} group="tr-new" />
      </div>
      <div className="p3-controls">
        <button
          type="button"
          data-action="add-cube"
          onClick={() => setMore(more + 1)}
          disabled={more >= 9}
        >
          <Plus aria-hidden />
          <Text s="Un cube" />
        </button>
        <Undo disabled={!more} undo={() => setMore(more - 1)} />
      </div>
      <Verify
        go={go}
        hint={hint}
        ready={!!more}
        revision={String(more)}
        correct={more + game.start === game.target}
        feedback={game.start + ' + ' + more + ' = ' + game.target}
      />
    </>
  );
}

export function Lots({ game, go, hint }: Of<'lots'>) {
  const [lots, setLots] = useState<number[]>([]);
  const [selected, select] = useState<number>();
  const [history, push] = useState<number[][]>([]);
  function save(next: number[]) {
    push([...history, lots]);
    setLots(next);
  }
  function change(index: number, d: number) {
    save(lots.map((n, i) => (i === index ? n + d : n)));
    select(index);
  }
  return (
    <>
      <div className="p3-controls">
        <button
          type="button"
          disabled={lots.length >= game.groups + 2}
          data-action="lot"
          onClick={() => {
            select(lots.length);
            save([...lots, 0]);
          }}
        >
          <Plus size={21} />
          <Text s="Un paquet" />
        </button>
        <Undo
          disabled={!history.length}
          undo={() => {
            setLots(history[history.length - 1]);
            push(history.slice(0, -1));
            select(undefined);
          }}
        />
      </div>
      {lots.length > 0 && (
        <div className="tr-lot-board">
          {lots.map((n, i) => (
            <button
              type="button"
              className="tr-lot"
              aria-label={'Paquet ' + (i + 1) + ' avec ' + n + ' points. Ajouter un point.'}
              data-lot={i}
              key={i}
              onClick={() => change(i, 1)}
              disabled={n >= 9}
            >
              <span className="p3-dots">
                {range(n).map((k) => (
                  <i key={k} />
                ))}
                {!n && <Plus aria-hidden />}
              </span>
            </button>
          ))}
        </div>
      )}
      {selected !== undefined && lots[selected] > 0 && (
        <button type="button" onClick={() => change(selected, -1)}>
          <Minus />
          <Text s="Un point" />
        </button>
      )}
      {lots.length > 0 && (
        <p>
          <Text s="Touche un paquet pour y ajouter un point." />
        </p>
      )}
      <Verify
        go={go}
        revision={String(lots)}
        hint={hint}
        ready={lots.length > 0}
        correct={lots.length === game.groups && lots.every((n) => n === game.each)}
        wrong={lots.length !== game.groups ? 'Vérifie le nombre de paquets.' : hint}
        feedback={game.groups + ' × ' + game.each + ' = ' + game.groups * game.each}
      />
    </>
  );
}
const places = ['Unités', 'Dizaines', 'Centaines', 'Milliers'];
const material = ['cube', 'barre', 'plaque', 'millier'];
const packDigits = (n: number, size: number) => range(size).map((i) => Math.floor(n / 10 ** i) % 10);

export function Build({ game, go, hint }: Of<'build'>) {
  const { start, target, columns } = game;
  const [nums, set] = useState(() => packDigits(start, columns));
  const [history, push] = useState<number[][]>([]);
  function adjust(i: number, n: number, exchange = false) {
    const next = nums.slice();
    next[i] += n;
    if (exchange) next[i + 1]++;
    push([...history, nums]);
    set(next);
  }
  const ok = nums.every((n, i) => n === packDigits(target, columns)[i]);
  const needs = nums.findIndex((n) => n >= 10);
  return (
    <>
      <div className="tr-build" style={{ gridTemplateColumns: 'repeat(' + columns + ',minmax(0,1fr))' }}>
        {range(columns)
          .reverse()
          .map((i) => (
            <div key={i} data-rank={i}>
              <strong>
                <Text s={places[i]} />
              </strong>
              <button
                type="button"
                aria-label={'Ajouter 1 ' + material[i]}
                data-add={i}
                onClick={() => adjust(i, 1)}
                disabled={nums[i] >= (i === columns - 1 ? 9 : 10)}
              >
                <Plus aria-hidden />
              </button>
              <span className="tr-material" role="img" aria-label={nums[i] + ' ' + places[i]}>
                {range(nums[i]).map((k) => (
                  <i key={k} />
                ))}
              </span>
              <b>{nums[i]}</b>
              <button
                type="button"
                aria-label={'Enlever 1 ' + material[i]}
                data-remove={i}
                disabled={!nums[i]}
                onClick={() => adjust(i, -1)}
              >
                <Minus aria-hidden />
              </button>
            </div>
          ))}
      </div>
      {needs >= 0 && needs + 1 < columns && (
        <button
          type="button"
          className="p3-primary"
          data-action="trade"
          onClick={() => adjust(needs, -10, true)}
        >
          <ArrowUpLeft aria-hidden />
          <Text
            s={
              needs === 0
                ? '10 cubes contre une barre'
                : needs === 1
                  ? '10 barres contre une plaque'
                  : '10 plaques contre un millier'
            }
          />
        </button>
      )}
      <div className="p3-controls">
        <Undo
          disabled={!history.length}
          undo={() => {
            set(history[history.length - 1]);
            push(history.slice(0, -1));
          }}
        />
      </div>
      <Verify
        go={go}
        revision={String(nums)}
        correct={ok}
        ready={!!history.length}
        hint={hint}
        wrong={needs >= 0 ? 'Tu peux faire un échange.' : hint}
        feedback={String(target)}
      />
    </>
  );
}
export function Walk({ game, go, hint }: Of<'walk'>) {
  const [position, setPosition] = useState(game.start);
  const [missed, miss] = useState(false);
  return (
    <>
      <div className="tr-sum">
        {game.flip ? game.amount : game.start} + {game.flip ? game.start : game.amount}
        <ArrowRight size={25} aria-hidden />
        {position === game.start ? '?' : position}
      </div>
      <div className="tr-path" role="group" aria-label="Bande de zéro à vingt">
        {range(21).map((i) => (
          <button
            type="button"
            key={i}
            data-walk={i}
            data-start={i === game.start}
            aria-current={i === position ? 'step' : undefined}
            data-past={i >= game.start && i < position}
            ref={(b) => {
              if (i === position && b?.parentElement) {
                const p = b.parentElement;
                p.scrollLeft = Math.max(0, b.offsetLeft - p.clientWidth * 0.3);
              }
            }}
            onClick={() => {
              if (i === position + 1) {
                setPosition(i);
                miss(false);
              } else miss(true);
            }}
          >
            {i}
          </button>
        ))}
      </div>
      {missed && (
        <div role="status">
          <Text s="Avance d’une seule case." />
        </div>
      )}
      <div className="p3-controls">
        <Undo
          disabled={position === game.start}
          undo={() => {
            setPosition(position - 1);
            miss(false);
          }}
        />
        <button
          type="button"
          data-action="walk"
          disabled={position === 20}
          onClick={() => {
            setPosition(position + 1);
            miss(false);
          }}
        >
          <Text s="Un pas" />
          <ArrowRight size={24} aria-hidden />
        </button>
      </div>
      <Verify
        go={go}
        revision={String(position)}
        correct={position === game.start + game.amount}
        ready={position !== game.start}
        hint={hint}
        feedback={position - game.start + ' pas · ' + position}
      />
    </>
  );
}

// Une seule famille d'échanges par écran. Les quantités peuvent rester
// provisoirement sous leur forme non groupée, dans les deux sens.
export function Exchange({ game, go, hint }: Of<'exchange'>) {
  const { counts, wanted, level, free, euro } = game;
  const [values, set] = useState(counts);
  const [past, keep] = useState<number[][]>([]);
  const ready = past.length > 0;
  const ok = values.every((v, i) => v === wanted[i]);
  const item = euro ? '10 €' : level ? '10' : '1';
  function move(delta: number, debit = 0) {
    const next = values.slice();
    next[level] += delta;
    next[level + 1] += debit;
    keep([...past, values]);
    set(next);
  }
  const total = (a: number[]) => a.reduce((acc, n, i) => acc + n * 10 ** i, 0);
  const decomposition = (a: number[]) =>
    a
      .map((count, i) => count * 10 ** i)
      .reverse()
      .filter(Boolean)
      .join(' + ');
  const needTrade = values[level] >= 10;
  const difference = total(values) - total(counts);
  const fmt = (n: number) => String(n) + (euro ? ' €' : '');
  const operating = free && difference !== 0;
  return (
    <>
      <Stock counts={values} euro={euro} />
      {free && (
        <>
          <div className="p3-controls">
            <button
              type="button"
              onClick={() => move(1)}
              data-trade="add"
              disabled={values[level] >= 19 || difference >= 60}
            >
              <Plus aria-hidden />
              {item}
            </button>
            <button
              type="button"
              onClick={() => move(-1)}
              data-trade="remove"
              disabled={values[level] === 0 || difference <= -60}
            >
              <Minus aria-hidden />
              {item}
            </button>
          </div>
          <p className="p3-equation" aria-live="polite">
            {fmt(total(counts))}
            {operating ? (difference > 0 ? ' + ' : ' − ') + fmt(Math.abs(difference)) : ''} = ?
          </p>
        </>
      )}
      {(needTrade || values[level + 1] > 0) && (
        <div className="p3-controls">
          {needTrade && (
            <button type="button" data-trade="group" onClick={() => move(-10, 1)}>
              <Text
                s={
                  euro
                    ? '10 billets de 10 € contre 100 €'
                    : level
                      ? '10 barres contre une plaque'
                      : '10 cubes contre une barre'
                }
              />
            </button>
          )}
          {values[level + 1] > 0 && values[level] <= 9 && (
            <button type="button" data-trade="break" onClick={() => move(10, -1)}>
              <Text
                s={
                  euro
                    ? '100 € contre 10 billets de 10 €'
                    : level
                      ? 'Une plaque contre 10 barres'
                      : 'Une barre contre 10 cubes'
                }
              />
            </button>
          )}
        </div>
      )}
      <Undo
        undo={() => {
          set(past[past.length - 1]);
          keep(past.slice(0, -1));
        }}
        disabled={!ready}
      />
      <Verify
        go={go}
        revision={values.join('/')}
        ready={ready}
        correct={ok}
        hint={hint}
        feedback={free ? fmt(total(wanted)) : decomposition(counts) + ' = ' + decomposition(wanted)}
        wrong={needTrade && wanted[level] < 10 ? 'Tu peux faire un échange.' : hint}
      />
    </>
  );
}
