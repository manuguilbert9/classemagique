'use client';

import Link from 'next/link';
import { useContext, useState } from 'react';
import { Archive, NotebookPen } from 'lucide-react';
import { usePeriod } from '@/context/period-context';
import { UserContext } from '@/context/user-context';
import { ChatContext } from '@/context/chat-context';
import { ChatManager } from '@/components/chat/chat-manager';
import { PageLoading, NotConnected } from '@/components/layout/states';
import { PageShell } from '@/components/layout/section';
import { EnClassePageHeader } from '@/components/en-classe/page-header';
import { RemoteTraining } from '@/components/p3-training/remote';

export default function EnClassePage() {
  const period = usePeriod();
  const { student, isLoading } = useContext(UserContext);
  const { totalUnreadCount } = useContext(ChatContext);
  const [chat, setChat] = useState(false);
  if (period === undefined || isLoading) return <PageLoading />;
  if (!student) return <NotConnected />;
  const teacher = period === null;
  return (
    <PageShell>
      <EnClassePageHeader
        studentName={student.name}
        hasCustomSchedule={student.hasCustomSchedule}
        totalUnreadCount={totalUnreadCount}
        onToggleChat={() => setChat(!chat)}
      />
      <div>
        <RemoteTraining key={student.id + '-' + teacher} actor={student.id} teacher={teacher} />
      </div>
      <nav className="flex flex-wrap justify-center gap-4">
        {(teacher || period?.activities.includes('writing-notebook')) && (
          <Link
            className="flex items-center gap-3 rounded-xl border bg-card px-6 py-3 font-bold"
            href="/exercise/writing-notebook"
          >
            <NotebookPen />
            Mon cahier
          </Link>
        )}
        {teacher && (
          <Link
            className="flex items-center gap-3 rounded-xl border bg-card px-6 py-3 font-bold"
            href="/archives"
          >
            <Archive />
            Archives des exercices
          </Link>
        )}
      </nav>
      {chat && <ChatManager student={student} onClose={() => setChat(false)} />}
    </PageShell>
  );
}
