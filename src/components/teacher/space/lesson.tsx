'use client';
import { useState, useEffect } from 'react';
import {
  BookOpen,
  Blocks,
  PenLine,
  MessagesSquare,
  Eye,
  EyeOff,
  Play,
  Loader2,
} from 'lucide-react';
import { getTraining, setTrainingVisible } from '@/services/p3-training';
import { activityLabel, areaFor, Trainer } from '@/components/p3-training/trainer';
import type { Code, Training } from '@/lib/p3-training';
import { Load, useRemote, Presentation, Failure } from './common';

const sections = [
  { area: 'F', title: 'Français', Icon: BookOpen },
  { area: 'M', title: 'Maths', Icon: Blocks },
  { area: 'O', title: 'Mots', Icon: PenLine },
  { area: 'V', title: 'Communication', Icon: MessagesSquare },
];
type LessonProps = {
  actor: string;
  pupil: string;
  week: number;
  block: (saving: boolean) => void;
  ready: () => void;
  fullPreview: boolean;
  exit: () => void;
};
export function TeacherLesson(props: LessonProps) {
  const { actor, pupil, week } = props;
  const state = useRemote(JSON.stringify([actor, pupil, week]), () =>
    getTraining(actor, pupil, week)
  );
  return (
    <Load {...state}>
      {(data) =>
        data.preview === pupil && data.lesson.week === week && data.goals && data.hidden ? (
          <Plan {...props} data={data} />
        ) : (
          <Failure retry={state.again} />
        )
      }
    </Load>
  );
}
function Plan({
  actor,
  pupil,
  week,
  data,
  block,
  ready,
  fullPreview,
  exit,
}: LessonProps & { data: Training }) {
  const [hidden, hide] = useState<Code[]>(data.hidden || []);
  const [current, tryOne] = useState<Code>();
  const [changing, save] = useState<Code>();
  const [failed, error] = useState<Code>();
  const [feedback, tell] = useState('');
  const { lesson } = data;
  useEffect(() => {
    ready();
  }, [ready]);
  // Une condition de déblocage reste dans la préparation du professeur.
  const exercises = lesson.activities.map((a) =>
    a.reserve ? { ...a, condition: undefined, reserve: undefined } : a
  );
  const visible = exercises.filter((a) => !hidden.includes(a.code));
  async function toggle(code: Code, name: string) {
    if (changing) return;
    const show = hidden.includes(code);
    save(code);
    block(true);
    error(undefined);
    tell('');
    try {
      const ok = await setTrainingVisible(actor, pupil, week, code, show);
      if (!ok) {
        error(code);
        return;
      }
      hide((list) => (show ? list.filter((c) => c !== code) : [...list, code]));
      tell(name + (show ? ' est maintenant visible.' : ' est maintenant masqué.'));
    } catch {
      error(code);
    } finally {
      save(undefined);
      block(false);
    }
  }
  return (
    <>
      <div className="tc-row-title">
        <h2>{lesson.title}</h2>
        <span className="tc-muted" role="status">
          {visible.length} sur {lesson.activities.length} visibles
        </span>
      </div>
      <div className="sr-only" aria-live="polite">
        {feedback}
      </div>
      <div className="tc-subjects">
        {sections.map(({ area, title, Icon }, i) => {
          const acts = lesson.activities.filter((a) => areaFor(a.code) === area);
          if (!acts.length) return null;
          return (
            <section className="tc-subject tc-surface" key={area} data-subject={area}>
              <div className="tc-goal">
                <h3>
                  <Icon size={20} aria-hidden />
                  {title}
                </h3>
                <p>{data.goals?.[i]}</p>
                {area === 'V' && (
                  <p>
                    Modélise dans le jeu. Toute réponse, pause ou refus est possible, sans clic.
                  </p>
                )}
              </div>
              <div className="tc-lessons">
                {acts.map((a) => {
                  const off = hidden.includes(a.code);
                  const title = activityLabel(a);
                  return (
                    <div key={a.code} className="tc-lesson" data-lesson={a.code}>
                      <div className="tc-lesson-name">
                        <strong>{title}</strong>
                        {a.condition && <p>{a.condition}</p>}
                        {failed === a.code && (
                          <p role="alert" className="tc-invalid">
                            Changement non enregistré. Réessaie.
                          </p>
                        )}
                      </div>
                      <div className="tc-row-actions">
                        <button
                          type="button"
                          className="tc-button tc-try"
                          disabled={!!changing}
                          aria-label={'Essayer · ' + title}
                          onClick={() => tryOne(a.code)}
                        >
                          <Play size={16} aria-hidden />
                          Essayer
                        </button>
                        <button
                          type="button"
                          className="tc-button tc-toggle"
                          aria-pressed={!off}
                          aria-label={'Visible pour l’élève · ' + title}
                          title={off ? 'Afficher pour cet élève' : 'Masquer pour cet élève'}
                          disabled={!!changing}
                          onClick={() => toggle(a.code, title)}
                        >
                          {changing === a.code ? (
                            <Loader2 size={17} aria-hidden className="animate-spin" />
                          ) : off ? (
                            <EyeOff size={17} aria-hidden />
                          ) : (
                            <Eye size={17} aria-hidden />
                          )}
                          {off ? 'Masqué' : 'Visible'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      <p className="tc-footnote">
        Le bouton Visible ou Masqué change cet atelier pour cet élève et cette semaine. Sur
        l’appareil de l’élève, utilise Actualiser.
      </p>
      {(current || fullPreview) && (
        <Presentation
          close={() => {
            tryOne(undefined);
            exit();
          }}
          title={current ? 'Essai sans enregistrement' : 'Vue élève'}
        >
          <Trainer
            data={{ ...data, lesson: { ...lesson, activities: current ? exercises : visible } }}
            start={current}
            onExit={() => tryOne(undefined)}
          />
        </Presentation>
      )}
    </>
  );
}
