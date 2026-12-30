'use client';

import { useState, useContext } from 'react';
import { NotebookPen, RotateCw } from 'lucide-react';
import { Trainer } from '@/components/p3-training/trainer';
import { ReadingStyle, Text } from '@/components/p3-homework/text';
import { EnClassePageHeader } from '@/components/en-classe/page-header';
import { ChatProvider, ChatContext } from '@/context/chat-context';
import { ChatManager } from '@/components/chat/chat-manager';
import { PageShell } from '@/components/layout/section';
import { UserContext } from '@/context/user-context';
import type { Snapshot } from '@/lib/tablet/model';
import { currentWeek } from '@/lib/p3-training';
import { parisDate } from '@/lib/homework-period';

function Header() {
  const { student } = useContext(UserContext);
  const { totalUnreadCount } = useContext(ChatContext);
  const [chat, toggle] = useState(false);
  if (!student) return null;
  return (
    <>
      <EnClassePageHeader
        studentName={student.name}
        hasCustomSchedule={student.hasCustomSchedule}
        totalUnreadCount={totalUnreadCount}
        onToggleChat={() => toggle(!chat)}
      />
      {chat && <ChatManager student={student} onClose={() => toggle(false)} />}
    </>
  );
}

type Props = {
  snapshot: Snapshot;
  connected: boolean;
  active: boolean;
  restart: number;
  navigate: (code: string) => void;
  retry: () => void;
};

export function TabletTraining({ snapshot, connected, active, restart, navigate, retry }: Props) {
  const [requested, choose] = useState<number>();
  const { training } = snapshot;
  const weeks = Array.isArray(training) ? training : [];
  const data = weeks.find((w) => w.lesson.week === requested) ?? weeks.at(-1);
  const latest = weeks.at(-1)?.lesson.week;
  return (
    <PageShell>
      {connected ? (
        <ChatProvider>
          <Header />
        </ChatProvider>
      ) : (
        <Header />
      )}
      <div key="entrainements">
        {data ? (
          <ReadingStyle.Provider value={data}>
            {!active && (
              <div className="p3-desk p3-training">
                <div className="tr-switcher">
                  {weeks.length > 1 && (
                    <label>
                      <Text s="Semaine" />
                      <select
                        value={data.lesson.week}
                        onChange={(event) => choose(Number(event.target.value))}
                      >
                        {weeks.map(({ lesson: w }) => (
                          <option key={w.week} value={w.week}>
                            {w.week} · {w.dates}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {connected && (
                    <button type="button" onClick={retry}>
                      <RotateCw aria-hidden size={18} />
                      <Text s="Actualiser" />
                    </button>
                  )}
                </div>
                {latest !== currentWeek(parisDate()) && (
                  <p className="p3-note">
                    <Text s="Connecte la tablette pour ouvrir la nouvelle semaine." />
                  </p>
                )}
              </div>
            )}
            <Trainer
              key={restart + '-' + data.lesson.week}
              data={data}
              onActivity={(code) => navigate(code || '')}
            />
          </ReadingStyle.Provider>
        ) : (
          <p role="status" className="p-6 text-center text-lg">
            {training === 'outside'
              ? 'Les entraînements de la période 3 sont ouverts du 4 janvier au 19 février.'
              : 'Ton enseignant peut vérifier ton accès aux entraînements.'}
          </p>
        )}
      </div>
      {!active && data && (
        <nav className="flex flex-wrap justify-center gap-4">
          <a
            className="flex items-center gap-3 rounded-xl border bg-card px-6 py-3 font-bold"
            href="/exercise/writing-notebook"
          >
            <NotebookPen />
            Mon cahier
          </a>
        </nav>
      )}
    </PageShell>
  );
}
