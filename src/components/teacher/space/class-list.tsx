'use client';
import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { classRoster, type ClassRoster } from '@/services/teacher-class';
import type { TeacherView } from '@/lib/teacher-space';
import { Load, useRemote } from './common';
import { GroupManager } from '../group-manager';
import { StudentManager } from '../student-manager';

export type Directory = {
  actor: string;
  roster: ClassRoster;
  done: (notice: string) => void;
  go: (view: TeacherView, id: string) => void;
};

export default function ClassList({
  actor,
  groups,
  go,
}: {
  actor: string;
  groups: boolean;
  go: Directory['go'];
}) {
  const state = useRemote(actor, () => classRoster(actor));
  const [notice, tell] = useState('');
  useEffect(() => {
    tell('');
  }, [groups]);
  function done(message: string) {
    tell(message);
    state.again();
  }
  return (
    <>
      <p role="status" className={notice ? 'tc-banner' : 'sr-only'}>
        {notice}
      </p>
      <Load {...state}>
        {(roster) => {
          const props = { actor, roster, go, done };
          return (
            <>
              {groups ? <GroupManager {...props} /> : <StudentManager {...props} />}
              <button type="button" className="tc-link tc-refresh" onClick={() => done('')}>
                <RefreshCw size={17} aria-hidden />
                Actualiser la liste
              </button>
            </>
          );
        }}
      </Load>
    </>
  );
}
