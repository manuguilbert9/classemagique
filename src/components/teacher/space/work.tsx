'use client';
import { useState, useRef, useEffect, useCallback } from 'react';
import { Eye, EyeOff, CalendarDays, UsersRound } from 'lucide-react';
import { teacherIndex, type TeacherIndex } from '@/services/teacher-space';
import { labelDate, P3_DATES } from '@/lib/p3-homework';
import { dueOptions, weeksForSelect } from '@/lib/teacher-space';
import { Load, PupilGrid, PupilSelect, Stepper, useRemote } from './common';
import { TeacherLesson } from './lesson';
import { HomeworkOverview, HomeworkDetail } from './homework';

export type WorkProps = {
  actor: string;
  view: 'entrainements' | 'devoirs';
  week: number;
  chooseWeek: (n: number) => void;
  date: string;
  chooseDate: (n: string) => void;
  pupil: string;
  pick: (id: string) => void;
};
export default function Work(props: WorkProps) {
  const result = useRemote(props.actor, () => teacherIndex(props.actor));
  return <Load {...result}>{(index) => <Selection {...props} index={index} />}</Load>;
}
function Selection({
  actor,
  index,
  view,
  week,
  chooseWeek,
  date,
  chooseDate,
  pupil,
  pick,
}: WorkProps & { index: TeacherIndex }) {
  const [saving, block] = useState(false);
  const [showClass, reveal] = useState(false);
  const [review, reviewing] = useState(false);
  const [hold, loading] = useState('');
  const [preview, studentView] = useState(false);
  const selected = index.pupils.find((p) => p.id === pupil);
  const homework = view === 'devoirs';
  const assignment = P3_DATES.find((r) => r.date === date)!;
  const title = useRef<HTMLHeadingElement>(null);
  function focusSection() {
    requestAnimationFrame(() => {
      title.current?.focus({ preventScroll: true });
      const el = document.querySelector('.tc-controls');
      if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' });
    });
  }
  function select(id: string) {
    pick(id);
    reveal(false);
    focusSection();
  }
  const following = showClass && homework;
  // Le suivi nominatif ne s’ouvre que sur demande, et se referme à la sortie.
  const seeClass = () => {
    reveal(true);
    reviewing(false);
    focusSection();
  };
  const order = homework ? dueOptions : weeksForSelect(index.weeks);
  const scope = homework ? date : String(week);
  useEffect(() => {
    block(false);
    loading('');
  }, [scope, pupil]);
  const workspace = selected && !following;
  const key = JSON.stringify([actor, scope, pupil]);
  const ready = useCallback(() => loading(key), [key]);
  return (
    <>
      <div className="tc-controls" aria-label="Choix de la séance">
        {workspace && (
          <PupilSelect
            blocked={saving}
            pupils={index.pupils}
            pupil={selected.id}
            select={(id) => {
              reviewing(false);
              select(id);
            }}
          />
        )}
        <Stepper
          label={homework ? 'Pour le' : 'Semaine'}
          options={order}
          value={scope}
          blocked={saving}
          select={(value) => {
            if (homework) chooseDate(value);
            else chooseWeek(Number(value));
          }}
        />
        {homework &&
          (!following ? (
            <button className="tc-button tc-ink" type="button" disabled={saving} onClick={seeClass}>
              <UsersRound size={18} aria-hidden />
              Suivi de la classe
            </button>
          ) : (
            <button
              className="tc-button"
              type="button"
              onClick={() => {
                reveal(false);
                focusSection();
              }}
            >
              <EyeOff size={18} aria-hidden />
              Masquer le suivi
            </button>
          ))}
        {workspace && !homework && (
          <button
            className="tc-button tc-primary"
            type="button"
            disabled={saving || hold !== key}
            onClick={() => studentView(true)}
          >
            <Eye size={18} aria-hidden />
            Vue élève
          </button>
        )}
      </div>
      {homework && (
        <p className="tc-date-note">
          <CalendarDays size={17} aria-hidden />
          <span>
            Ouverture le {labelDate(assignment.opens)} à 17 h. Rattrapage jusqu’au{' '}
            {labelDate(assignment.until)} inclus.
          </span>
        </p>
      )}
      {workspace && homework && review && (
        <button type="button" className="tc-back tc-return" onClick={seeClass} disabled={saving}>
          ← Retour au suivi
        </button>
      )}
      <section className="tc-section">
        <h2 className="sr-only" tabIndex={-1} ref={title}>
          {following ? 'Suivi de la classe' : selected?.label || 'Choix de l’élève'}
        </h2>
        {following ? (
          <HomeworkOverview
            key={date}
            {...{ date, actor, index }}
            select={(id) => {
              reviewing(true);
              select(id);
            }}
          />
        ) : !selected ? (
          <PupilGrid pupils={index.pupils} select={select} />
        ) : homework ? (
          <HomeworkDetail key={key} actor={actor} pupil={pupil} date={date} block={block} />
        ) : (
          <TeacherLesson
            key={key}
            actor={actor}
            pupil={pupil}
            week={week}
            block={block}
            ready={ready}
            fullPreview={preview}
            exit={() => studentView(false)}
          />
        )}
      </section>
    </>
  );
}
