'use client';

import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  FlagTriangleRight,
  MapPin,
  RotateCcw,
  RotateCw,
  Play,
} from 'lucide-react';
import type { Game } from '@/lib/p3-training';
import { trace } from '@/lib/p3-training';
import { Text } from '../p3-homework/text';
import { range, Verify, Undo, type Progress } from './actions';

const directions = [
  { key: 'U', name: 'En haut', Icon: ArrowUp },
  { key: 'D', name: 'En bas', Icon: ArrowDown },
  { key: 'L', name: 'À gauche', Icon: ArrowLeft },
  { key: 'R', name: 'À droite', Icon: ArrowRight },
];
function Arrow({ dir }: { dir: string }) {
  const d = directions.find((v) => v.key === dir);
  return d ? <d.Icon size={30} aria-label={d.name} /> : <>?</>;
}
export function Board({ width, height, visited }: { width: number; height: number; visited: number[] }) {
  const current = visited[visited.length - 1];
  return (
    <div
      className="tr-grid"
      style={{
        gridTemplateColumns: 'repeat(' + width + ',1fr)',
        width: 'min(100%,' + width * 86 + 'px)',
      }}
      role="img"
      aria-label={
        'Pion en ligne ' +
        (1 + Math.floor(current / width)) +
        ' et colonne ' +
        ((current % width) + 1) +
        '. Drapeau en ligne ' +
        height +
        ' et colonne ' +
        width +
        '.'
      }
    >
      {range(width * height).map((i) => (
        <span key={i} data-here={i === current} data-past={visited.includes(i)}>
          {i === current ? (
            <MapPin size={34} aria-hidden />
          ) : visited.includes(i) ? (
            <b>{visited.indexOf(i) + 1}</b>
          ) : null}
          {i === width * height - 1 && <FlagTriangleRight aria-hidden size={32} />}
        </span>
      ))}
    </div>
  );
}
export function Route({ game, go, hint }: Progress & { game: Extract<Game, { kind: 'route' }> }) {
  const { initial, mode, count, width, height, guide } = game;
  const [path, setPath] = useState(initial);
  const [index, focus] = useState(initial.indexOf('?'));
  const [ran, run] = useState(false);
  const fixed = mode === 'fix',
    gap = mode === 'missing',
    instant = mode === 'guide' || mode === 'follow';
  const fill = fixed || gap;
  const drawn = trace(path, width, height);
  const complete = path.length === count && !path.includes('?');
  const valid =
    drawn.arrived &&
    complete &&
    (!guide || path === guide) &&
    (!fixed || Array.from(path).filter((d, i) => d !== initial[i]).length === 1);
  const shown = ran || instant;
  const sample =
    guide ||
    (gap
      ? initial.replace('?', initial.split('R').length - 1 < width - 1 ? 'R' : 'D')
      : 'R'.repeat(width - 1) + 'D'.repeat(height - 1));
  const reset = () => {
    setPath(initial);
    focus(initial.indexOf('?'));
    run(false);
  };
  function tap(d: string) {
    if (fill) setPath(initial.slice(0, index) + d + initial.slice(index + 1));
    else setPath(path + d);
    run(false);
  }
  return (
    <>
      <Board width={width} height={height} visited={shown ? drawn.visited : [0]} />
      {!!guide && (
        <div className="tr-arrows">
          {Array.from(guide, (s, i) => (
            <span key={i} className={path.length === i ? 'tr-aim' : ''}>
              <Arrow dir={s} />
            </span>
          ))}
        </div>
      )}
      {fixed && (
        <p>
          <Text s="Choisis la flèche à changer puis sa remplaçante." />
        </p>
      )}
      <div className="tr-arrows" aria-live="polite">
        {range(count).map((i) =>
          fixed ? (
            <button
              type="button"
              key={i}
              aria-pressed={i === index}
              onClick={() => focus(i)}
              data-replace={i}
            >
              <Arrow dir={path[i]} />
            </button>
          ) : (
            <span key={i} className={i === index ? 'tr-aim' : ''}>
              <Arrow dir={path[i]} />
            </span>
          )
        )}
      </div>
      <div className="p3-controls tr-dirs">
        {directions.map(({ key, name, Icon }) => (
          <button
            type="button"
            key={key}
            aria-label={name}
            data-move={key}
            disabled={fill ? index < 0 : path.length >= count || !drawn.inside}
            onClick={() => tap(key)}
          >
            <Icon aria-hidden size={30} />
          </button>
        ))}
      </div>
      <div className="p3-controls">
        <Undo
          disabled={initial === path}
          undo={() => (fill ? reset() : (setPath(path.slice(0, -1)), run(false)))}
        />
        {!instant && (
          <button type="button" disabled={!complete} onClick={() => run(true)} data-action="run">
            <Play size={22} aria-hidden />
            <Text s="Essayer le trajet" />
          </button>
        )}
      </div>
      {shown && !drawn.inside && (
        <p role="status">
          <Text s="Le pion sort de la grille. Change une flèche." />
        </p>
      )}
      {shown && complete && drawn.inside && !valid && !!guide && (
        <p role="status">
          <Text s="Compare les deux codes, flèche par flèche." />
        </p>
      )}
      {shown && (
        <Verify
          go={go}
          revision={path}
          correct={valid}
          ready={complete}
          hint={hint}
          feedback="Le pion est arrivé au drapeau."
          solution={
            <div className="tr-arrows">
              {Array.from(sample, (s, i) => (
                <span key={i}>
                  <Arrow dir={s} />
                </span>
              ))}
            </div>
          }
        />
      )}
    </>
  );
}

export function Position({ game, go, hint }: Progress & { game: Extract<Game, { kind: 'position' }> }) {
  const [pos, select] = useState(-1);
  const target = game.where === 'above' ? 1 : 5;
  return (
    <>
      <div className="tr-position">
        {range(9).map((i) =>
          i === 4 ? (
            <span key={i}>
              <MapPin size={34} aria-label="Pion" />
            </span>
          ) : (
            <button
              key={i}
              type="button"
              data-cell={i}
              aria-label={'Ligne ' + (1 + Math.floor(i / 3)) + ', colonne ' + (1 + (i % 3))}
              aria-pressed={pos === i}
              onClick={() => select(i)}
            >
              {i === pos ? <Check aria-hidden /> : null}
            </button>
          )
        )}
      </div>
      <Verify revision={String(pos)} correct={target === pos} go={go} hint={hint} ready={pos >= 0} />
    </>
  );
}

export function Angle({ game, go, hint }: Progress & { game: Extract<Game, { kind: 'angle' }> }) {
  const [at, setAt] = useState(false);
  const [rotation, turn] = useState(0);
  const [answer, choose] = useState<boolean>();
  const aligned = rotation === game.rotation && at;
  const move = (d: number) => {
    choose(undefined);
    turn(rotation + d);
  };
  return (
    <>
      <svg
        viewBox="0 0 310 184"
        className="tr-angle"
        role="img"
        aria-label="Deux côtés noirs se rencontrent au point. Le gabarit a des bords pointillés."
      >
        <g transform={'translate(131 128) rotate(' + game.rotation + ')'}>
          <path d="M0 0H107" stroke="#173951" strokeWidth="5" />
          <path
            d="M0 0H107"
            transform={'rotate(-' + game.opening + ')'}
            stroke="#173951"
            strokeWidth="5"
          />
        </g>
        <g transform={(at ? 'translate(131 128)' : 'translate(30 98)') + ' rotate(' + rotation + ')'}>
          <path
            d="M0 0V-72H72V0Z"
            fill="#86c6d9"
            fillOpacity=".28"
            stroke="#96381f"
            strokeDasharray="5 3"
            strokeWidth="3"
          />
          <path d="M0 -14H14V0" fill="none" stroke="#96381f" strokeWidth="2" />
        </g>
        <circle cx="131" cy="128" r="6" fill="#14374e" stroke="white" strokeWidth="2" />
      </svg>
      <div className="p3-controls">
        <button
          type="button"
          data-action="place"
          aria-pressed={at}
          onClick={() => {
            setAt(!at);
            choose(undefined);
          }}
        >
          <Text s={at ? 'Retirer le gabarit' : 'Placer sur le point'} />
        </button>
        <button
          type="button"
          data-turn="-15"
          aria-label="Tourner à gauche"
          disabled={!at || rotation <= -45}
          onClick={() => move(-15)}
        >
          <RotateCcw />
        </button>
        <button
          type="button"
          data-turn="15"
          aria-label="Tourner à droite"
          disabled={!at || rotation >= 45}
          onClick={() => move(15)}
        >
          <RotateCw />
        </button>
      </div>
      {aligned ? (
        <>
          <p>
            <Text s="Est-ce un angle droit ?" />
          </p>
          <div className="p3-choices">
            {[true, false].map((t) => (
              <button
                type="button"
                key={String(t)}
                aria-pressed={answer === t}
                data-right={String(t)}
                onClick={() => choose(t)}
              >
                <Text s={t ? 'Oui' : 'Non'} />
              </button>
            ))}
          </div>
          <Verify
            go={go}
            hint="Observe le deuxième bord. Est-il sur le deuxième côté ?"
            correct={answer === (game.opening === 90)}
            ready={answer !== undefined}
            revision={String(answer)}
          />
        </>
      ) : (
        <p>
          <Text s={at ? 'Tourne le gabarit pour aligner le bord du bas.' : hint || ''} />
        </p>
      )}
    </>
  );
}

export function Shape({ game, go, hint }: Progress & { game: Extract<Game, { kind: 'shape' }> }) {
  const [answer, select] = useState(-1);
  const [ruler, setRuler] = useState(false);
  const [angles, setAngles] = useState(false);
  const square = game.wide ? 0 : 1;
  return (
    <>
      <div className="p3-controls">
        <button type="button" aria-pressed={ruler} data-action="ruler" onClick={() => setRuler(!ruler)}>
          <Text s="Comparer les longueurs" />
        </button>
        <button
          type="button"
          aria-pressed={angles}
          onClick={() => setAngles(!angles)}
          data-action="angles"
        >
          <Text s="Vérifier les angles" />
        </button>
      </div>
      <div className="tr-shapes">
        {range(3).map((i) => {
          const w = i === square ? 72 : 120;
          const skew = i === 2;
          return (
            <button
              type="button"
              key={i}
              aria-pressed={answer === i}
              onClick={() => select(i)}
              data-shape={i}
            >
              <svg
                viewBox="-94 -88 188 176"
                role="img"
                aria-label={
                  'Figure ' +
                  (i + 1) +
                  (ruler ? ', côtés de ' + w / 24 + ' et 3' : '') +
                  (angles ? (skew ? ', angle oblique' : ', quatre angles droits') : '')
                }
              >
                <g
                  transform={
                    'rotate(' +
                    (game.wide ? -18 : 18) +
                    ')' +
                    (skew ? ' skewX(-20) scale(1 0.93969262)' : '')
                  }
                >
                  <rect
                    x={-w / 2}
                    y="-36"
                    width={w}
                    height="72"
                    fill="#e1f3fc"
                    stroke="#1b5074"
                    strokeWidth="3"
                  />
                  {angles &&
                    !skew &&
                    [-1, 1].flatMap((x) =>
                      [-1, 1].map((y) => (
                        <path
                          key={x + ',' + y}
                          transform={'scale(' + x + ' ' + y + ') translate(' + -w / 2 + ' -36)'}
                          d="M0 11H11V0"
                          stroke="#922638"
                          strokeWidth="2"
                          fill="none"
                        />
                      ))
                    )}
                </g>
                {ruler && (
                  <text x="0" y="80" fill="#132f4d" fontSize="18" textAnchor="middle">
                    {w / 24} · 3 · {w / 24} · 3
                  </text>
                )}
              </svg>
              <b>{i + 1}</b>
            </button>
          );
        })}
      </div>
      <Verify
        go={go}
        ready={answer >= 0}
        hint={hint}
        correct={answer === square}
        revision={String(answer)}
        feedback="Le carré a quatre côtés égaux et quatre angles droits."
      />
    </>
  );
}
