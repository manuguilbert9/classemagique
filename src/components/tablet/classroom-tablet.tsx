'use client';

import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { CircleCheck, CloudUpload, WifiOff } from 'lucide-react';
import { TabletTraining } from './tablet-training';
import { UserContext } from '@/context/user-context';
import { PeriodContext } from '@/context/period-context';
import { TabletContext } from '@/context/tablet-context';
import { setupPresenceHeartbeat } from '@/services/student-presence';
import { getPendingResults } from '@/lib/result-outbox';
import { doneToday } from '@/lib/tablet/model';
import { useClassroom } from './use-classroom';

export function ClassroomTablet() {
  const {snapshot, prepared, restart, connected, skill, navigate, issue, cacheFailed, retry} = useClassroom();
  const [notice, setNotice] = useState(false);
  const user = useMemo(() => ({
    student: snapshot ? {...snapshot.student, code:''} : null,
    isLoading: !snapshot,
    setStudent: () => {},
    refreshStudent: retry,
  }), [snapshot]);
  const id = snapshot?.student.id;
  useEffect(() => {
    if (connected && id) return setupPresenceHeartbeat(id);
  }, [connected, id]);
  useEffect(() => {
    if (issue === 'online-only') location.replace('/en-classe');
  }, [issue]);
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(false), 3500);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  if (!snapshot) {
    if (issue === 'login') return <main className="p-8 text-center">
      <h1>Reconnecte-toi pour retrouver tes activités.</h1>
      <a href="/" className="inline-block rounded-xl bg-primary px-6 py-4 font-bold text-primary-foreground"
        onClick={() => sessionStorage.removeItem('classemagique_student_id')}>Revenir à la connexion</a>
    </main>;
    if (issue === 'network' || issue === 'blocked') return <main className="space-y-5 p-8 text-center">
      <h1 role="alert" className="text-2xl font-bold">{issue === 'blocked' ? 'Ce compte est indisponible.' :
        'Connecte la tablette à Internet pour retrouver tes activités.'}</h1>
      <button type="button" className="rounded-xl bg-primary px-8 py-5 text-xl font-bold text-primary-foreground"
        onClick={retry}>Réessayer</button>
    </main>;
    return <main aria-busy="true" className="p-8 text-center">Ouverture de la classe…</main>;
  }

  const entries = getPendingResults(snapshot.student.id, true);
  const pending = entries.filter(e => e.state !== 'saved');
  const storageProblem = pending.some(e => e.error?.startsWith('Stockage indisponible'));
  const completed = doneToday(snapshot, entries.map(e => e.data));
  // Aucun lien hérité ne peut ouvrir une ancienne série sur le profil élève.
  const canRun = () => false;
  const course = {snapshot, connected, skill, completed, canRun, pending:new Set(pending.map(e => e.data.sessionId))};
  const status = storageProblem ? 'storage' : pending.length ? 'pending' :
    !connected ? 'offline' : cacheFailed ? 'online' : prepared ? 'ready' : 'loading';
  const labels = {
    storage:'Stockage plein. Garde la page ouverte.',
    pending:pending.length === 1 ? '1 résultat à envoyer' : pending.length + ' résultats à envoyer',
    offline:'Sur la tablette', online:'En ligne uniquement',
    ready:'À jour', loading:'Mise à jour…',
  };
  const stop = (event: MouseEvent) => { event.preventDefault(); event.stopPropagation(); };
  function follow(event: MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || !(event.target instanceof Element)) return;
    const link = event.target.closest('a[href]');
    if (!link) {
      if (!connected && event.target.closest('[aria-label="Ouvrir la messagerie"]')) {
        stop(event);
        setNotice(true);
      }
      return;
    }
    const url = new URL(link.getAttribute('href')!, location.origin);
    if (url.origin !== location.origin) return;
    if (url.pathname === '/en-classe') {
      stop(event);
      navigate('');
      return;
    }
    // Messagerie, devoirs, cahier et services nécessitant une réponse du serveur.
    if (!connected) { stop(event); setNotice(true); }
  }

  return <UserContext.Provider value={user}>
    <PeriodContext.Provider value={snapshot.period ?? {activities:[]}}>
      <TabletContext.Provider value={course}>
        <div onClickCapture={follow} data-cm-route={skill ? '/exercise/' + skill : '/en-classe'}
          data-cm-state={status} data-cm-ready={prepared ? '1' : '0'} data-cm-pending={pending.length}>
          {(!skill || storageProblem) && <div role={storageProblem ? 'alert' : 'status'}
            className="mx-auto flex min-h-8 max-w-6xl items-center justify-end gap-2 px-5 pt-1 text-sm font-bold text-slate-700">
            {!connected ? <WifiOff size={18} /> : prepared && !pending.length ? <CircleCheck size={18} /> : <CloudUpload size={18} />}
            {labels[status]}
          </div>}
          {notice && <div role="status" className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-slate-900 px-6 py-4 text-xl font-bold text-white">
            Cette activité a besoin d’Internet.
          </div>}
          <TabletTraining key={snapshot.student.id} snapshot={snapshot} connected={connected} restart={restart} active={!!skill} navigate={navigate} retry={retry}/>
        </div>
      </TabletContext.Provider>
    </PeriodContext.Provider>
  </UserContext.Provider>;
}
