'use client';
import { useState, useRef } from 'react';
import {
  BookOpen,
  Check,
  ChevronRight,
  Eye,
  FileCheck2,
  Pause,
  PenLine,
  Blocks,
  RefreshCw,
  Play,
  Undo2,
} from 'lucide-react';
import type { TeacherIndex } from '@/services/teacher-space';
import { getP3Check, getP3Desk, saveP3Step } from '@/services/p3-homework';
import {
  emptySaved,
  limits,
  parts,
  updateSaved,
  type Desk,
  type Saved,
  type Plan,
  type Change,
  type CheckRow,
} from '@/lib/p3-homework';
import { modes, partNames, sharedStatus } from '@/lib/teacher-space';
import { HomeworkDesk } from '@/components/p3-homework/desk';
import { Load, useRemote, Presentation, Failure } from './common';

function Status({ row }: { row: CheckRow }) {
  const shared = sharedStatus(row);
  if (shared)
    return (
      <span className="tc-span-all">
        {row.paper && <Check size={18} aria-hidden />}
        {shared}
      </span>
    );
  return (
    <>
      {parts.map((part) => (
        <span className="tc-cell" key={part}>
          <small>{partNames[part]}</small>
          <span className={row.resume[part] === 'Fait' ? 'tc-finished' : ''}>
            {row.resume[part] === 'Fait' && <Check size={16} aria-hidden />}
            {row.resume[part]}
          </span>
        </span>
      ))}
    </>
  );
}
export function HomeworkOverview({
  actor,
  date,
  index,
  select,
}: {
  actor: string;
  date: string;
  index: TeacherIndex;
  select: (id: string) => void;
}) {
  const state = useRemote(JSON.stringify([actor, date]), () => getP3Check(actor, date));
  return (
    <>
      <div className="tc-row-title">
        <h2>Suivi de la classe</h2>
        <button
          type="button"
          className="tc-button"
          onClick={state.again}
          disabled={state.value === undefined}
        >
          <RefreshCw size={17} aria-hidden />
          Actualiser
        </button>
      </div>
      <p className="tc-footnote">
        Le tiret indique qu’aucune étape n’a été enregistrée. Choisis un prénom pour ouvrir le
        devoir.
      </p>
      <Load {...state}>
        {(rows) => (
          <div className="tc-surface tc-register">
            <div className="tc-line tc-line-label" aria-hidden>
              <span>Élève</span>
              {parts.map((p) => (
                <span key={p}>{partNames[p]}</span>
              ))}
            </div>
            {index.pupils.map((pupil) => {
              const row = rows.find((r) => r.id === pupil.id);
              if (!row)
                return (
                  <p key={pupil.id} className="tc-footnote">
                    {pupil.label} · Suivi indisponible
                  </p>
                );
              return (
                <button
                  type="button"
                  className="tc-line"
                  key={row.id}
                  onClick={() => select(row.id)}
                >
                  <strong>{pupil.label}</strong>
                  <Status row={row} />
                  <ChevronRight size={18} aria-hidden />
                </button>
              );
            })}
          </div>
        )}
      </Load>
    </>
  );
}

type DetailProps = { actor: string; pupil: string; date: string; block: (saving: boolean) => void };
export function HomeworkDetail(props: DetailProps) {
  const { actor, pupil, date } = props;
  const state = useRemote(JSON.stringify([actor, pupil]), () => getP3Desk(actor, pupil));
  return (
    <Load {...state}>
      {(desk) => {
        const plan = desk.plans.find((p) => p.date === date);
        if (!desk.teacher || !plan) return <Failure retry={state.again} />;
        return <HomeworkCard {...props} desk={desk} plan={plan} />;
      }}
    </Load>
  );
}

// Rejouer le vrai parcours avec des compteurs propres à cette fenêtre.
// Le simulateur ne dispose d’aucune fonction de sauvegarde distante.
function Sandbox({ desk, plan, progress }: { desk: Desk; plan: Plan; progress: Saved }) {
  const local = useRef<Saved>({ ...emptySaved(), held: progress.held });
  const demo: Desk = {
    ...desk,
    teacher: false,
    today: plan.date,
    plans: [plan],
    saved: { [plan.date]: local.current },
  };
  return (
    <HomeworkDesk
      desk={demo}
      save={async (_date, change) => {
        const next = updateSaved(demo, plan, local.current, change, false);
        if (next) local.current = next;
        return next;
      }}
    />
  );
}

function HomeworkCard({
  actor,
  pupil,
  date,
  block,
  desk,
  plan,
}: DetailProps & { desk: Desk; plan: Plan }) {
  const [saved, record] = useState(desk.saved[date] || emptySaved());
  const [busy, wait] = useState(false);
  const [failed, problem] = useState(false);
  const [preview, show] = useState(false);
  const [notice, tell] = useState('');
  const paper = desk.mode === 'paper';
  const target = limits(plan);
  const handwriting = desk.mode !== 'screen';
  async function apply(change: Exclude<Change, { kind: 'advance' }>) {
    if (busy) return;
    wait(true);
    block(true);
    problem(false);
    tell('');
    try {
      const next = await saveP3Step(actor, pupil, date, change);
      if (!next) {
        problem(true);
        return;
      }
      record(next);
      tell(
        change.kind === 'paper'
          ? next.paper
            ? 'Feuille enregistrée.'
            : 'Mention retirée.'
          : partNames[change.part] + (change.value ? ' en pause.' : ' disponible.')
      );
    } catch {
      problem(true);
    } finally {
      wait(false);
      block(false);
    }
  }
  const icons = { reading: BookOpen, words: PenLine, maths: Blocks };
  const active = parts.some((p) => !saved.held.includes(p));
  return (
    <>
      <div className="tc-row-title tc-homework-title">
        <h2>{modes[desk.mode]}</h2>
        <div className="tc-row-actions">
          {handwriting && (
            <button
              type="button"
              className="tc-button tc-paper"
              disabled={busy}
              onClick={() => apply({ kind: 'paper', value: !saved.paper })}
            >
              {saved.paper ? (
                <>
                  <Undo2 size={18} aria-hidden />
                  Annuler la mention papier
                </>
              ) : (
                <>
                  <FileCheck2 size={18} aria-hidden />
                  Marquer fait sur feuille
                </>
              )}
            </button>
          )}
          {!paper && active && (
            <button
              className="tc-button tc-primary"
              type="button"
              onClick={() => show(true)}
              disabled={busy}
            >
              <Eye size={18} aria-hidden />
              Essayer le devoir
            </button>
          )}
        </div>
      </div>
      {failed && (
        <p className="tc-error" role="alert">
          La modification n’a pas été enregistrée. Réessaie.
        </p>
      )}
      {saved.paper ? (
        <p className="tc-banner" role="status">
          <FileCheck2 size={18} aria-hidden />
          Fait sur feuille. Rien à refaire à l’écran.
        </p>
      ) : (
        desk.mode === 'choice' && (
          <p className="tc-footnote">Une seule réalisation suffit, sur feuille ou à l’écran.</p>
        )
      )}
      <p role="status" className="sr-only">
        {notice}
      </p>
      <div className="tc-surface tc-task-list">
        {parts.map((part) => {
          const held = saved.held.includes(part);
          const Icon = icons[part];
          return (
            <section key={part} className="tc-task">
              <h3>
                <Icon size={20} aria-hidden />
                {partNames[part]}
              </h3>
              <div className="tc-task-description">
                {part === 'reading' ? (
                  <>
                    <strong>{plan.reading.title}</strong>
                    <p>{plan.reading.lines.join(' ')}</p>
                    {plan.reading.ask && <p>{plan.reading.ask}</p>}
                  </>
                ) : part === 'words' ? (
                  <>
                    <p className="tc-words">
                      {plan.words.map((word, i) => (
                        <span key={i}>{word.text}</span>
                      ))}
                    </p>
                    <p className="tc-muted">
                      Trois essais par mot{desk.type === 'cards' ? ' avec les cartes' : ''}.
                    </p>
                  </>
                ) : (
                  <details>
                    <summary>{plan.maths.length} exercices · Voir les réponses</summary>
                    <ol>
                      {plan.maths.map((ex, i) => (
                        <li key={i}>
                          {ex.steps.map((q, j) => (
                            <p key={j}>
                              {q.prompt}{' '}
                              <b>
                                {q.answer}
                                {q.unit ? ' ' + q.unit : ''}
                              </b>
                            </p>
                          ))}
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
              </div>
              {!paper && !saved.paper && (
                <div className="tc-management">
                  <span>
                    {held
                      ? 'Suspendu'
                      : saved[part] === target[part]
                        ? 'Fait'
                        : saved[part]
                          ? saved[part] + ' / ' + target[part]
                          : 'Prévu'}
                  </span>
                  <button
                    type="button"
                    className="tc-button"
                    disabled={busy}
                    aria-label={(held ? 'Rétablir' : 'Suspendre') + ' · ' + partNames[part]}
                    onClick={() => apply({ kind: 'hold', part, value: !held })}
                  >
                    {held ? (
                      <>
                        <Play size={15} aria-hidden />
                        Rétablir
                      </>
                    ) : (
                      <>
                        <Pause size={15} aria-hidden />
                        Suspendre
                      </>
                    )}
                  </button>
                </div>
              )}
            </section>
          );
        })}
      </div>
      {!paper && !saved.paper && (
        <p className="tc-footnote">
          Suspendre retire une partie de ce devoir pour cet élève. Tu peux la rétablir à tout
          moment.
        </p>
      )}
      {preview && (
        <Presentation title="Essai sans enregistrement" close={() => show(false)}>
          <Sandbox desk={desk} plan={plan} progress={saved} />
        </Presentation>
      )}
    </>
  );
}
