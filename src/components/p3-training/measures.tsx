'use client';

import { useState } from 'react';
import { ArrowRight, Minus, Plus } from 'lucide-react';
import type { Game } from '@/lib/p3-training';
import { asMoney, asHour, sameSet } from '@/lib/p3-training';
import { ClockFace } from '../p3-homework/visual';
import { Text } from '../p3-homework/text';
import { Undo, Verify, type Progress } from './actions';

type Of<K extends Game['kind']> = Progress & { game: Extract<Game, { kind: K }> };
function Money({ amount }: { amount: number }) {
  return <span className={amount >= 500 ? 'p3-bill' : 'p3-coin'}>{asMoney(amount)}</span>;
}
export function Pay({ game, go, hint }: Of<'pay'>) {
  const { coins, paid, target, exact } = game;
  const [picked, pick] = useState<number[]>([]);
  const sum = picked.reduce((s, n) => s + n, 0);
  const total = paid + sum;
  const correct = total === target && (!exact || sameSet(exact, picked));
  return (
    <>
      <div className="tr-wallet">
        {!!paid && <span className="tr-amount">{asMoney(paid)} +</span>}
        <div className="p3-row" aria-live="polite">
          {picked.map((c, i) => (
            <button
              type="button"
              className="tr-money"
              key={i}
              aria-label={'Retirer ' + asMoney(c)}
              onClick={() => pick(picked.filter((_, k) => k !== i))}
            >
              <Money amount={c} />
            </button>
          ))}
          {!picked.length && <b>?</b>}
        </div>
        <span className="tr-amount">= {asMoney(target)}</span>
      </div>
      <div className="p3-choices">
        {coins.map((c) => (
          <button
            type="button"
            key={c}
            className="tr-money"
            data-coin={c}
            disabled={picked.length >= 30 || total >= target}
            aria-label={'Ajouter ' + asMoney(c)}
            onClick={() => pick([...picked, c])}
          >
            <Money amount={c} />
          </button>
        ))}
      </div>
      <div className="p3-controls">
        <Undo disabled={!picked.length} undo={() => pick(picked.slice(0, -1))} />
        <button type="button" disabled={!picked.length} onClick={() => pick([])}>
          <Text s="Tout retirer" />
        </button>
      </div>
      <Verify
        go={go}
        revision={String(picked)}
        ready={!!picked.length}
        correct={correct}
        hint={hint}
        feedback={paid ? asMoney(paid) + ' + ' + asMoney(sum) + ' = ' + asMoney(target) : asMoney(sum)}
        wrong={
          total > target
            ? 'Tu as dépassé la somme. Retire une pièce ou un billet.'
            : total === target && exact
              ? 'La somme est juste. Vérifie les pièces demandées.'
              : 'Il manque encore de l’argent.'
        }
        solution={
          exact && (
            <div className="p3-row">
              {exact.map((c, i) => (
                <Money key={i} amount={c} />
              ))}
            </div>
          )
        }
      />
    </>
  );
}

export function Hands({ game, go, hint }: Of<'hands' | 'elapsed'>) {
  const duration = game.kind === 'elapsed';
  const start = duration ? game.start : 480;
  const [time, set] = useState(start);
  const end = duration ? game.end : game.hour * 60 + game.minute;
  const change = (delta: number) => set(((time + delta + 719) % 720) + 1);
  return (
    <>
      <div className="tr-time">
        {duration && (
          <>
            <span>{asHour(game.start)}</span>
            <ArrowRight aria-hidden />
          </>
        )}
        <ClockFace at={time} />
        {duration && (
          <>
            <ArrowRight aria-hidden />
            <span>{asHour(game.end)}</span>
          </>
        )}
      </div>
      {duration ? (
        <div className="p3-controls">
          <Undo undo={() => set(time - game.step)} disabled={time === start} />
          <button
            type="button"
            disabled={time >= end + 20}
            data-action="minutes"
            onClick={() => set(time + game.step)}
          >
            <Plus size={19} aria-hidden />
            {game.step} min
          </button>
          <div className="tr-jumps" aria-live="polite">
            {Array.from({ length: (time - start) / game.step }, (_, i) => (
              <span key={i}>+{game.step}</span>
            ))}
          </div>
        </div>
      ) : (
        <div className="tr-dials">
          {(
            [
              ['Heures', 60],
              ['Minutes', 5],
            ] as const
          ).map(([label, inc]) => (
            <div key={label}>
              <button
                type="button"
                data-time={-inc}
                aria-label={'Retirer ' + inc + ' ' + label}
                onClick={() => change(-inc)}
              >
                <Minus aria-hidden />
              </button>
              <b>
                <Text s={label} />
              </b>
              <button
                type="button"
                data-time={inc}
                aria-label={'Ajouter ' + inc + ' ' + label}
                onClick={() => change(inc)}
              >
                <Plus aria-hidden />
              </button>
            </div>
          ))}
        </div>
      )}
      <Verify
        go={go}
        hint={hint}
        correct={time === end}
        ready={time !== start}
        revision={String(time)}
        feedback={duration ? end - start + ' min' : asHour(time)}
      />
    </>
  );
}

export function Column({ game, go, hint }: Of<'column' | 'multiply'>) {
  const { first, second } = game;
  const multiply = game.kind === 'multiply';
  const rows = multiply
    ? [first, second, first * (second % 10), first * 10, first * second]
    : [first, second, first + second];
  const cols = multiply ? 3 : 2;
  const [cells, set] = useState(() => rows.map(() => Array<string>(cols).fill('')));
  const values = cells.map((r) => r.join('').trim());
  const complete = rows.every((r, i) => values[i].length >= String(r).length);
  const index = rows.findIndex(
    (r, i) => String(r).padStart(cols, ' ') !== cells[i].map((s) => s || ' ').join('')
  );
  const label = multiply
    ? [
        'Premier nombre',
        'Deuxième nombre',
        'Produit par les unités',
        'Produit par les dizaines',
        'Résultat',
      ]
    : ['Premier nombre', 'Deuxième nombre', 'Résultat'];
  return (
    <>
      <div className="tr-columns">
        {rows.map((n, i) => (
          <div className="tr-colrow" key={i} data-rule={i === 2 || i === 4}>
            <b>{i === 1 ? (multiply ? '×' : '+') : i === 3 ? '+' : ''}</b>
            {cells[i].map((s, j) => {
              const rank = cols - 1 - j;
              const unit = ['Unités', 'Dizaines', 'Centaines'][rank];
              if (multiply && !j && i < 2) return <span key={j} />;
              return (
                <input
                  key={j}
                  type="text"
                  inputMode="numeric"
                  data-cell={i + '-' + j}
                  data-rank={rank}
                  value={s}
                  aria-label={label[i] + ' · ' + unit}
                  autoComplete="off"
                  maxLength={1}
                  onChange={(e) => {
                    if (!/^\d?$/.test(e.target.value)) return;
                    const next = cells.map((r) => r.slice());
                    next[i][j] = e.target.value;
                    set(next);
                  }}
                />
              );
            })}
          </div>
        ))}
      </div>
      <Verify
        go={go}
        hint={hint}
        correct={index === -1}
        ready={complete}
        revision={JSON.stringify(cells)}
        wrong={
          index <= 1
            ? 'Vérifie les deux nombres du haut et la place des unités.'
            : index === 2 && multiply
              ? 'Vérifie le produit par les unités.'
              : index === 3
                ? 'Vérifie le produit par les dizaines.'
                : 'Vérifie l’addition des colonnes.'
        }
        solution={
          <div className="tr-solution-stack">
            {rows.map((n, i) => (
              <span key={i}>
                <Text s={label[i]} /> · {n}
              </span>
            ))}
          </div>
        }
        feedback={first + (multiply ? ' × ' : ' + ') + second + ' = ' + rows[rows.length - 1]}
      />
    </>
  );
}
