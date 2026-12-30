'use client';

import { useEffect, useState } from 'react';
import { Eye, EyeOff, Undo2 } from 'lucide-react';
import { getTraining, setTrainingVisible } from '@/services/p3-training';
import { parisClock } from '@/lib/p3-homework';
import type { Code, AccessProblem, TrainingResponse } from '@/lib/p3-training';
import { Text, ReadingStyle } from '../p3-homework/text';
import { Trainer, activityLabel, areaFor } from './trainer';

const messages: Record<AccessProblem, string> = {
  reconnect: 'Reconnecte-toi sur l’accueil pour ouvrir ton travail.',
  outside: 'Les entraînements de la période 3 sont ouverts du 4 janvier au 19 février.',
  future: 'Cette semaine n’est pas encore ouverte.',
  unavailable: 'Les entraînements sont momentanément indisponibles.',
  unknown: 'Ton enseignant peut vérifier ton accès aux entraînements.',
};

export function RemoteTraining({ actor, teacher }: { actor: string; teacher: boolean }) {
  const [target, select] = useState(teacher ? '' : actor);
  const [requested, choose] = useState<number>();
  const [day, setDay] = useState(() => parisClock(new Date()).slice(0, 10));
  const [reload, retry] = useState(0);
  const [state, set] = useState<{ key: string; result: TrainingResponse }>();
  const [saving, save] = useState(false);
  const [feedback, report] = useState('');
  const [viewAs, asStudent] = useState(false);
  const [focus, preview] = useState<Code>();
  const key = JSON.stringify([actor, target, requested, day, reload]);
  const result = state?.key === key ? state.result : undefined;
  useEffect(() => {
    function refresh() {
      const today = parisClock(new Date()).slice(0, 10);
      if (today !== day) {
        choose(undefined);
        setDay(today);
      }
    }
    const timer = setInterval(refresh, 20000);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [day]);
  useEffect(() => {
    let cancelled = false;
    preview(undefined);
    asStudent(false);
    report('');
    getTraining(actor, target, requested)
      .then((data) => {
        if (!cancelled) set({ key, result: data });
      })
      .catch(() => {
        if (!cancelled) set({ key, result: 'unavailable' });
      });
    return () => {
      cancelled = true;
    };
  }, [key, actor, target, requested]);
  if (!result || typeof result === 'string')
    return (
      <div className="p3-desk p3-training">
        <div className="p3-panel" role="status">
          {result ? messages[result] : 'Ouverture de tes entraînements…'}
          {result && result !== 'outside' && (
            <button
              type="button"
              onClick={() => {
                choose(undefined);
                retry((n) => n + 1);
              }}
            >
              Recharger
            </button>
          )}
        </div>
      </div>
    );
  const data = result;
  const { lesson, weeks, roster, hidden = [], preview: pupil } = data;
  const admin = teacher && !!roster && !!pupil;
  async function toggle(code: Code) {
    if (!pupil || !admin || saving) return;
    save(true);
    report('');
    try {
      const turnOn = hidden.includes(code);
      const ok = await setTrainingVisible(actor, pupil, lesson.week, code, turnOn);
      if (!ok) throw Error();
      const next = turnOn ? hidden.filter((c) => c !== code) : [...hidden, code];
      set({ key, result: { ...data, hidden: next } });
      report(
        'Choix enregistré. Sur le poste de l’élève, rouvre les entraînements pour actualiser la liste.'
      );
    } catch {
      report('Modification non enregistrée. Réessaie après avoir vérifié la connexion.');
    } finally {
      save(false);
    }
  }
  const visible = viewAs
    ? {
        ...lesson,
        activities: lesson.activities
          .filter((a) => !hidden.includes(a.code))
          .map((a) => (a.reserve ? { ...a, condition: undefined } : a)),
      }
    : lesson;
  return (
    <ReadingStyle.Provider value={data}>
      <div className="p3-desk p3-training">
        {(admin || weeks.length > 1) && (
          <div className={'tr-switcher' + (admin ? ' tr-own' : '')}>
            {admin && !viewAs && (
              <label>
                Aperçu privé
                <select
                  value={pupil}
                  disabled={saving}
                  onChange={(e) => {
                    select(e.target.value);
                    choose(lesson.week);
                  }}
                >
                  {roster.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {weeks.length > 1 && !viewAs && (
              <label>
                <Text s="Semaine" />
                <select
                  value={lesson.week}
                  disabled={saving}
                  onChange={(e) => choose(Number(e.target.value))}
                >
                  {weeks.map((w) => (
                    <option key={w.week} value={w.week}>
                      {w.week} · {w.dates}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {admin ? (
              <button
                type="button"
                onClick={() => {
                  asStudent(!viewAs);
                  preview(undefined);
                }}
                disabled={saving}
              >
                {viewAs ? (
                  <>
                    <Undo2 size={20} />
                    Retour à ma préparation
                  </>
                ) : (
                  <>
                    <Eye size={20} />
                    Vue élève
                  </>
                )}
              </button>
            ) : (
              <button type="button" onClick={() => retry((n) => n + 1)}>
                <Text s="Actualiser" />
              </button>
            )}
          </div>
        )}
        {admin && !viewAs && (
          <details className="p3-teacher">
            <summary>
              Préparer la séance · {lesson.activities.length - hidden.length} propositions visibles
            </summary>
            {data.goals && (
              <div className="tr-goals">
                {data.goals.map((goal, i) => (
                  <div key={i}>
                    <strong>{['Français', 'Maths', 'Mots', 'Communication'][i]}</strong>
                    <p>{goal}</p>
                  </div>
                ))}
              </div>
            )}
            <p>
              Les essais sont libres. Les boutons Afficher et Masquer modifient seulement cette semaine
              pour le prénom sélectionné.
            </p>
            <p>
              Les variantes servent à travailler autrement. Choisis-les selon la séance. Les conditions
              sont à vérifier ensemble avant toute ouverture.
            </p>
            {lesson.activities.map((a) => {
              const off = hidden.includes(a.code);
              return (
                <div key={a.code} className="tr-config">
                  <div>
                    <strong>
                      {{ M: 'Maths', F: 'Français', O: 'Mots', V: 'Jeu' }[areaFor(a.code)]} ·{' '}
                      {activityLabel(a)}
                    </strong>
                    {a.condition && <p>{a.condition}</p>}
                    {a.code === 'V' && (
                      <p>
                        Modéliser sur la planche dans le jeu réel. Respecter toute réponse, pause ou
                        refus, y compris sans clic.
                      </p>
                    )}
                  </div>
                  <button type="button" disabled={saving} onClick={() => preview(a.code)}>
                    Essayer
                  </button>
                  <button type="button" disabled={saving} onClick={() => toggle(a.code)}>
                    {off ? (
                      <>
                        <Eye size={18} />
                        Afficher
                      </>
                    ) : (
                      <>
                        <EyeOff size={18} />
                        Masquer
                      </>
                    )}
                  </button>
                </div>
              );
            })}
            <p role="status">{feedback}</p>
          </details>
        )}
        {admin && !viewAs && (
          <p className="tr-preview">
            Aperçu complet, y compris les activités masquées · Les essais ne sont pas enregistrés.
          </p>
        )}
      </div>
      <Trainer
        key={key + viewAs + (focus || '')}
        data={{ ...data, lesson: visible }}
        start={focus}
        onExit={() => preview(undefined)}
      />
      {!admin && weeks.length === 1 && (
        <div className="p3-desk p3-training p3-controls">
          <button type="button" className="p3-subtle" onClick={() => retry((n) => n + 1)}>
            <Text s="Actualiser" />
          </button>
        </div>
      )}
    </ReadingStyle.Provider>
  );
}
