'use client';

import { useState, useRef, useLayoutEffect, useContext } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  RefreshCw,
  UsersRound,
  List,
  BookOpen,
  Blocks,
  PenLine,
  MessagesSquare,
} from 'lucide-react';
import type { Activity, Classroom, Code, Game, Step } from '@/lib/p3-training';
import { ReadingStyle, Text, Listen } from '../p3-homework/text';
import { Solve } from '../p3-homework/practice';
import { Next, type Progress } from './actions';
import { Choice, Response, Passage, WordLab } from './language';
import { Build, Exchange, Grow, Lots, Match, Split, Walk } from './quantities';
import { Pay, Hands, Column } from './measures';
import { Angle, Position, Route, Shape } from './geometry';
import '../p3-homework/desk.css';
import './training.css';

const areas = {
  F: { title: 'Français', Icon: BookOpen },
  M: { title: 'Maths', Icon: Blocks },
  O: { title: 'Mes mots', Icon: PenLine },
  V: { title: 'Je joue à deux', Icon: MessagesSquare },
};
type Area = keyof typeof areas;
export function areaFor(code: Code): Area {
  return code === 'L' ? 'F' : code === 'G' || code === 'P' ? 'M' : (code[0] as Area);
}
export function activityLabel(a: Activity) {
  return a.code === 'O1' ? 'Première liste' : a.code === 'O2' ? 'Deuxième liste' : a.title;
}
type MatchMemory = { previous?: number[]; remember: (parts: number[]) => void };
function Games({ game, previous, remember, ...p }: Progress & MatchMemory & { game: Game }) {
  switch (game.kind) {
    case 'house':
    case 'split':
      return <Split {...p} game={game} previous={previous} remember={remember} />;
    case 'exchange':
      return <Exchange {...p} game={game} />;
    case 'match':
      return <Match {...p} game={game} />;
    case 'grow':
      return <Grow {...p} game={game} />;
    case 'build':
      return <Build {...p} game={game} />;
    case 'lots':
      return <Lots {...p} game={game} />;
    case 'walk':
      return <Walk {...p} game={game} />;
    case 'pay':
      return <Pay {...p} game={game} />;
    case 'hands':
    case 'elapsed':
      return <Hands {...p} game={game} />;
    case 'column':
    case 'multiply':
      return <Column {...p} game={game} />;
    case 'angle':
      return <Angle {...p} game={game} />;
    case 'position':
      return <Position {...p} game={game} />;
    case 'route':
      return <Route {...p} game={game} />;
    case 'shape':
      return <Shape {...p} game={game} />;
  }
}

function Practice({
  s,
  scene,
  oneLine,
  go,
  previous,
  remember,
}: Progress &
  MatchMemory & {
    s: Step;
    scene: Activity['scene'];
    oneLine: boolean;
  }) {
  const { type } = useContext(ReadingStyle);
  if (s.kind === 'calculate')
    return <Solve item={s.item} cards={type === 'cards'} finish={go} busy={false} last={false} />;
  const support = s.scene || scene;
  return (
    <>
      <h3>
        <Text s={s.prompt} />
      </h3>
      {s.kind !== 'word' && <Listen s={s.sound || s.prompt} alternative={!!s.sound} />}
      {support && <Passage scene={support} oneLine={oneLine} />}
      {s.kind === 'play' ? (
        <Games game={s.game} previous={previous} remember={remember} go={go} hint={s.hint} />
      ) : s.kind === 'word' ? (
        <WordLab word={s.word} go={go} />
      ) : s.kind === 'conversation' ? (
        <div className="p3-note">
          <Text s="Tu peux montrer, parler, utiliser ta tablette ou arrêter." />
        </div>
      ) : s.kind === 'order' || s.kind === 'choice' || s.kind === 'pick' ? (
        <Choice step={s} go={go} />
      ) : (
        <Response step={s} go={go} />
      )}
    </>
  );
}

type Screen = { area?: Area; code?: Code; step: number };
export function Trainer({
  data,
  start,
  onExit,
  onActivity,
}: {
  data: Classroom;
  onActivity?: (code?: Code) => void;
  start?: Code;
  onExit?: () => void;
}) {
  const { lesson } = data;
  const [view, setView] = useState<Screen>({
    area: start ? areaFor(start) : undefined,
    code: start,
    step: -1,
  });
  const [example, showExample] = useState(false);
  const [parts, saveParts] = useState<number[]>();
  const root = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const { area, code, step } = view;
  const options = lesson.activities.filter((a) => areaFor(a.code) === area);
  const activity = options.find((a) => a.code === code);
  const task = activity?.steps[step];
  const order: Area[] = data.mathFirst ? ['M', 'F', 'O', 'V'] : ['F', 'M', 'O', 'V'];
  const partner = activity?.code === 'V';

  function open(next: Screen) {
    showExample(false);
    if (!next.code || next.step === -1) saveParts(undefined);
    if (next.code !== code) onActivity?.(next.code);
    setView(next);
  }
  const go = () => open({ ...view, step: step + 1 });
  function back() {
    if (start && onExit) return onExit();
    open({ area: code && !partner ? area : undefined, step: -1 });
  }
  useLayoutEffect(() => {
    if (first.current && !start) {
      first.current = false;
      return;
    }
    const h = root.current?.querySelector<HTMLElement>('[data-panel-title]');
    h?.focus({ preventScroll: true });
    if (root.current) root.current.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [area, code, step, start]);

  return (
    <ReadingStyle.Provider value={data}>
      <div className="p3-desk p3-training" ref={root} data-area={area} data-code={code} data-step={step}>
        <section className="p3-panel tr-panel">
          <div className="tr-top">
            {area ? (
              <button type="button" onClick={back} data-action="back">
                <ArrowLeft size={22} aria-hidden />
                <Text s="Retour" />
              </button>
            ) : (
              <div className="tr-week">
                <Text s="Semaine" /> {lesson.week}
              </div>
            )}
            {activity && step >= 0 && !!task && !partner ? (
              <div className="tr-tracker" aria-live="polite">
                <progress max={activity.steps.length} value={step + 1} />
                <span>
                  {step + 1} / {activity.steps.length}
                </span>
              </div>
            ) : (
              <span>
                <Text s={lesson.dates} />
              </span>
            )}
            {!!code && !start && (
              <button
                type="button"
                onClick={() => open({ step: -1 })}
                aria-label="Retour aux matières"
                data-action="menu"
              >
                <List size={23} aria-hidden />
                <Text s="Menu" />
              </button>
            )}
          </div>
          <h2 className="tr-title" data-panel-title tabIndex={-1}>
            <Text s={!area ? lesson.title : activity ? activityLabel(activity) : areas[area].title} />
          </h2>
          {!area ? (
            <div className="tr-areas">
              {order.map((key) => {
                const available = lesson.activities.filter((a) => areaFor(a.code) === key);
                if (!available.length) return null;
                const { Icon, title } = areas[key];
                return (
                  <button
                    type="button"
                    key={key}
                    data-area={key}
                    onClick={() => open({ area: key, code: key === 'V' ? 'V' : undefined, step: -1 })}
                  >
                    <span className="tr-symbol">
                      <Icon size={34} aria-hidden />
                    </span>
                    <span>
                      <strong>
                        <Text s={title} />
                      </strong>
                      <span>
                        <Text
                          s={
                            key === 'O' && data.type === 'cards'
                              ? 'Mes cartes'
                              : key === 'O'
                                ? 'Lire et écrire'
                                : available[0].title
                          }
                        />
                      </span>
                    </span>
                    <ChevronRight className="tr-chevron" aria-hidden />
                  </button>
                );
              })}
              {!lesson.activities.length && (
                <p role="status">
                  <Text s="Tes activités seront disponibles après leur préparation en classe." />
                </p>
              )}
            </div>
          ) : !activity ? (
            <div className="tr-options">
              {options.map((a) => (
                <button
                  type="button"
                  key={a.code}
                  data-open={a.code}
                  onClick={() => open({ area, code: a.code, step: -1 })}
                >
                  <span className="tr-index">
                    {a.code[1] || <RefreshCw size={21} aria-label="Une autre façon" />}
                  </span>
                  <span>
                    <strong>
                      <Text s={activityLabel(a)} />
                    </strong>
                    {(a.inclusion || a.pair || a.guided || a.code.length === 1) && (
                      <span>
                        <Text
                          s={
                            a.inclusion
                              ? 'Sur le travail de ma classe'
                              : a.pair
                                ? 'À deux'
                                : a.guided
                                  ? 'Avec un adulte'
                                  : 'Une autre façon'
                          }
                        />
                      </span>
                    )}
                  </span>
                  <ChevronRight className="tr-chevron" aria-hidden />
                </button>
              ))}
            </div>
          ) : partner ? (
            <div className="p3-stage tr-partner">
              <MessagesSquare size={52} aria-hidden />
              <p>
                <Text s={activity.example} />
              </p>
              <Practice
                s={activity.steps[0]}
                scene={activity.scene}
                oneLine={data.oneLine}
                go={back}
                remember={saveParts}
              />
            </div>
          ) : step === -1 ? (
            <div className="p3-stage">
              {activity.condition && (
                <p className="tr-condition">
                  <Text s={activity.condition} />
                </p>
              )}
              {(activity.pair || activity.guided) && (
                <div className="tr-pair">
                  <UsersRound size={23} aria-hidden />
                  <Text s={activity.pair ? 'À deux' : 'Avec un adulte'} />
                </div>
              )}
              {activity.aim && (
                <p className="tr-aim">
                  <Text s={activity.aim} />
                </p>
              )}
              <h3>
                <Text s="Exemple" />
              </h3>
              <p className="tr-example">
                <Text s={activity.example} />
              </p>
              <Listen s={[activity.aim, activity.example].filter(Boolean).join(' ')} />
              <Next go={go} label="À mon tour" />
            </div>
          ) : task ? (
            <div
              className="p3-stage"
              data-kind={task.kind}
              data-game={task.kind === 'play' ? task.game.kind : undefined}
              key={code + '-' + step}
            >
              {example && (
                <div className="tr-example">
                  <Text s={activity.example} />
                  <Listen s={activity.example} />
                </div>
              )}
              <Practice
                go={go}
                s={task}
                scene={activity.scene}
                oneLine={data.oneLine}
                previous={parts}
                remember={(value) => {
                  if (task.kind === 'play' && task.game.kind === 'split' && !task.game.different)
                    saveParts(value);
                }}
              />
              <div className="tr-tools">
                {step > 0 && (
                  <button type="button" onClick={() => open({ ...view, step: step - 1 })}>
                    <ArrowLeft size={20} />
                    <Text s="Précédent" />
                  </button>
                )}
                <button type="button" aria-expanded={example} onClick={() => showExample(!example)}>
                  <Text s={example ? 'Cacher l’exemple' : 'Revoir l’exemple'} />
                </button>
                <button type="button" data-action="skip" onClick={go}>
                  <Text s={data.type === 'cards' ? 'J’ai montré ou je passe' : 'Passer'} />
                </button>
              </div>
            </div>
          ) : (
            <div className="p3-stage" data-end>
              <h3>
                <Text s="Fin de cet entraînement" />
              </h3>
              <div className="p3-controls">
                <button type="button" onClick={() => open({ ...view, step: -1 })}>
                  <RefreshCw size={21} />
                  <Text s="Recommencer" />
                </button>
                <Next go={back} label="Retour" />
              </div>
            </div>
          )}
        </section>
      </div>
    </ReadingStyle.Provider>
  );
}
