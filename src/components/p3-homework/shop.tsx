'use client';

import { useState } from 'react';
import { Dices, ShoppingBag } from 'lucide-react';
import type { Drawing } from '@/lib/p3-homework';
import { Text } from './text';

type Kind<T extends Drawing['kind']> = Extract<Drawing, { kind: T }>;
const list = (n: number) => Array.from({ length: n }, (_, i) => i);
const names = ['Unités', 'Dizaines', 'Centaines', 'Milliers'];
const material = ['cube', 'bar', 'plate', 'box'];
function price(amount: number) {
  const cents = amount % 100;
  const euros = Math.floor(amount / 100);
  if (!euros) return cents + ' c';
  return euros + ' €' + (cents ? ' ' + String(cents).padStart(2, '0') + ' c' : '');
}
// Les quantités peuvent dépasser neuf. Chaque colonne reste visible avant
// et après l’échange, y compris si aucun élément ne subsiste à ce rang.
export function Stock({ counts, euro = false }: { counts: number[]; euro?: boolean }) {
  return (
    <div
      className="p3-stock"
      style={{ gridTemplateColumns: 'repeat(' + counts.length + ',minmax(0,1fr))' }}
    >
      {list(counts.length)
        .reverse()
        .map((i) => (
          <div key={i} data-place={i}>
            <strong>
              <Text s={euro ? 10 ** i + ' €' : names[i]} />
            </strong>
            <span className={'p3-material mat-' + material[i]} aria-hidden>
              {list(counts[i]).map((k) =>
                euro ? (
                  <b key={k} className={i ? 'p3-note-euro' : 'p3-single-euro'}>
                    {10 ** i}
                  </b>
                ) : (
                  <i key={k} />
                )
              )}
            </span>
            <b>{counts[i]}</b>
          </div>
        ))}
    </div>
  );
}

export function Deal({ v, step }: { v: Kind<'deal'>; step: number }) {
  const [detail, toggle] = useState(false);
  const x = v.start;
  const n = Math.abs(v.change);
  const euros = v.material === 'bills';
  const unit = euros ? ' €' : '';
  const symbol = v.sign && step === 0 ? '?' : v.change < 0 ? '−' : '+';
  const side = (val: number) => [
    val % 10,
    Math.floor(val / 10) % 10,
    ...(x >= 100 || x + n >= 100 ? [Math.floor(val / 100)] : []),
  ];
  return (
    <div className="p3-deal">
      <strong>
        <Text s={v.action} />
      </strong>
      <div className="p3-equation">
        <b>
          {x}
          {unit}
        </b>
        <span>{symbol}</span>
        <b>
          {n}
          {unit}
        </b>
      </div>
      {v.material === 'cards' ? (
        <div className="p3-gamecards" role="img" aria-label={n + ' cartes'}>
          {list(n).map((i) => (
            <span key={i} />
          ))}
        </div>
      ) : (
        <div className="p3-controls">
          {list(n / 10).map((i) =>
            euros ? (
              <b key={i} className="p3-bill">
                10 €
              </b>
            ) : (
              <i className="p3-bar" key={i} />
            )
          )}
        </div>
      )}
      <button className="p3-subtle" type="button" aria-expanded={detail} onClick={() => toggle(!detail)}>
        <Text s={detail ? 'Masquer le départ' : 'Voir le départ'} />
      </button>
      {detail && <Stock counts={side(x)} euro={euros} />}
    </div>
  );
}
export function Complement({ v }: { v: Kind<'complement'> }) {
  const [marked, setMark] = useState(0);
  const unit = v.currency ? ' €' : '';
  return (
    <div className="p3-complement">
      <div>
        <Text s="En tout" />
        <strong>
          {v.total}
          {unit}
        </strong>
      </div>
      <div>
        <Text s={v.label} />
        <strong>
          {v.part}
          {unit}
        </strong>
      </div>
      <div>
        <Text s={v.seek} />
        <strong>?</strong>
      </div>
      <div className="p3-counton">
        <button type="button" onClick={() => setMark(marked + 1)} disabled={marked >= v.total - v.part}>
          <Text s={v.currency ? 'Ajouter 1 €' : 'Avancer de 1'} />
        </button>
        {marked > 0 && (
          <>
            <div className="p3-row" aria-live="polite">
              {list(marked).map((i) => (
                <span key={i}>
                  {v.part + i + 1}
                  {unit}
                </span>
              ))}
            </div>
            <button type="button" className="p3-subtle" onClick={() => setMark(0)}>
              <Text s="Reprendre" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
export function Receipt({ v }: { v: Kind<'receipt'> }) {
  const [parts, show] = useState(false);
  return (
    <div className="p3-ticket">
      {v.prices.map((c, i) => (
        <div key={i}>
          {i ? <ShoppingBag aria-hidden size={24} /> : <Dices aria-hidden size={24} />}
          <Text s={i ? 'Jeu' : 'Dé'} />
          <b>{v.missing && i ? '?' : price(c)}</b>
        </div>
      ))}
      {v.stated !== undefined && (
        <div className="p3-line">
          <Text s={v.missing ? 'Total' : 'Total annoncé'} />
          <b>{price(v.stated)}</b>
        </div>
      )}
      {v.budget !== undefined && (
        <div>
          <Text s="Je donne" />
          <b>{price(v.budget)}</b>
        </div>
      )}
      {!v.missing && (
        <>
          <button type="button" className="p3-subtle" onClick={() => show(!parts)} aria-expanded={parts}>
            <Text s={parts ? 'Cacher les centimes' : 'Regrouper les centimes'} />
          </button>
          {parts && (
            <div className="p3-line">
              <b>{v.prices.map((c) => (c % 100) + ' c').join(' + ')}</b>
              <Text s="100 c valent 1 €." />
            </div>
          )}
        </>
      )}
    </div>
  );
}
export function Bill({ v }: { v: Kind<'orderBill'> }) {
  const [checked, mark] = useState<number[]>([]);
  return (
    <div className="p3-deal">
      <div className="p3-row">
        {list(v.count).map((i) => (
          <button
            type="button"
            className="p3-sticker"
            key={i}
            aria-pressed={checked.includes(i)}
            onClick={() => mark(checked.includes(i) ? checked.filter((k) => k !== i) : [...checked, i])}
          >
            <Dices aria-hidden size={23} />
            {v.price} €
          </button>
        ))}
      </div>
      {v.budget !== undefined && (
        <div>
          <Text s="Budget" /> <b>{v.budget} €</b>
        </div>
      )}
    </div>
  );
}
