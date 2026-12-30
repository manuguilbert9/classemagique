'use client';

import { useEffect, useRef, useState } from 'react';
import { getPendingResults, retryResults, subscribeResults } from '@/lib/result-outbox';
import { PROFILE_KEY, readSnapshot, saveSnapshot, validSnapshot, type Snapshot } from '@/lib/tablet/model';
import { prepareClassroom } from '@/lib/tablet/cache';
import { needsPictures, picturesPresent, preparePictures } from '@/lib/tablet/pictures';
import { prepareSeries } from '@/lib/tablet/series';
import { OnlineOnly, RejectedAccount, SessionRequired, sendResult, syncProfile } from '@/lib/tablet/transport';

type Issue = 'login' | 'network' | 'online-only' | 'blocked' | null;
const SESSION = 'classemagique_student_id';
const PAIR = 'classemagique.tablette.liaison';

// La liaison aléatoire du lanceur reste dans le fragment local de l'URL.
// En changer (oubli ou remplacement du compte) invalide immédiatement la copie.
function entry() {
  const match = location.hash.match(/^#liaison=([a-f0-9-]{36})$/);
  if (match) {
    sessionStorage.setItem(PAIR, match[1]);
    history.replaceState(null, '', '/tablette');
  }
  const device = sessionStorage.getItem(PAIR);
  if (!device) return null;
  const sessionId = sessionStorage.getItem(SESSION);
  const local = readSnapshot(device, sessionId);
  return { device, id: sessionId || local?.student.id, local };
}

export function useClassroom() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [pictures, setPictures] = useState(false);
  const [connected, setConnected] = useState(false);
  const [prepared, setPrepared] = useState(false);
  const [issue, setIssue] = useState<Issue>(null);
  const [cacheFailed, setCacheFailed] = useState(false);
  const [, render] = useState(0);
  const [skill, setSkill] = useState('');
  const activity = useRef('');
  const refresh = useRef<() => void>(() => {});
  const leave = useRef<() => void>(() => {});

  function navigate(slug: string) {
    activity.current = slug;
    setSkill(slug);
    if (slug) history.pushState(null, '', '/tablette#exercice/' + slug);
    else {
      history.replaceState(null, '', '/tablette');
      leave.current();
    }
    window.scrollTo(0, 0);
  }

  useEffect(() => {
    let link;
    try { link = entry(); } catch { setIssue('online-only'); return; }
    if (!link) { setIssue('online-only'); return; }
    const {device, id, local} = link;
    if (location.hash.startsWith('#exercice/')) history.replaceState(null, '', '/tablette');
    if (!id) {
      const reconnect = () => setIssue(navigator.onLine ? 'login' : 'network');
      refresh.current = reconnect;
      reconnect();
      window.addEventListener('online',reconnect);
      return () => window.removeEventListener('online',reconnect);
    }
    const userId = id;
    let stopped = false;
    let latest = local;
    if (local && needsPictures(local)) {
      void picturesPresent().then(ok => { if (!stopped) setPictures(ok); }).catch(() => {});
    }
    let busy = false;
    let requested = false;
    let lastContact = 0;
    let lastInstall = 0;
    let lastProgress = 0;
    let nextBuild = false;
    let block: Issue = null;
    let verified = false;
    let offlineTimer: number | undefined;
    let installing = false;
    const unsubscribe = subscribeResults(() => render(n => n + 1));

    function view() {
      if (stopped || activity.current) return;
      if (block) {
        setSnapshot(null);
        setPrepared(false);
        setIssue(block);
      } else if (latest && validSnapshot(latest, userId, Date.now())) {
        setSnapshot(latest);
        setIssue(null);
        if (nextBuild && !document.hidden) {
          nextBuild = false;
          // Une nouvelle publication n'interrompt jamais une activité.
          location.reload();
        }
      } else {
        setSnapshot(null);
        setPrepared(false);
        setIssue(navigator.onLine && latest ? 'login' : 'network');
      }
    }

    async function prepare(data: Snapshot) {
      if (installing || stopped || block) return;
      installing = true;
      try {
        const [updated, illustrated] = await Promise.all([
          prepareClassroom(), preparePictures(data), prepareSeries(data),
        ]);
        if (stopped) return;
        setPictures(illustrated);
        lastInstall = needsPictures(data) && !illustrated ? 0 : Date.now();
        nextBuild = updated;
        if (latest && !block && saveSnapshot(device, latest)) {
          setPrepared(true);
          setCacheFailed(false);
        } else setCacheFailed(true);
        view();
      } catch {
        if (!stopped) setCacheFailed(true);
      } finally {
        installing = false;
        if (!stopped && latest && latest !== data && !block && navigator.onLine) void prepare(latest);
      }
    }

    function fallback() {
      if (stopped) return;
      verified = false;
      setConnected(false);
      if (latest && !block && 'caches' in window) {
        void caches.match('/tablette', {cacheName:'classemagique.tablette.public.v1'}).then(response => {
          if (!stopped && !verified && !block) setPrepared(!!response);
        }).catch(() => {});
      }
      view();
    }

    async function sync() {
      if (stopped || document.hidden || block === 'blocked') return;
      if (busy) { requested = true; return; }
      if (!navigator.onLine) { fallback(); return; }
      busy = true;
      window.clearTimeout(offlineTimer);
      if (latest && !verified) offlineTimer = window.setTimeout(fallback, 2600);
      try {
        const pending = getPendingResults(userId, true).some(e => e.state === 'pending');
        if (pending) await retryResults(userId, sendResult, true);
        // Les réglages peuvent changer sans qu’il soit nécessaire de relire tout
        // l’historique à chaque passage. Les séances de cet appareil restent visibles.
        const existing = !pending && latest && lastProgress && Date.now() - lastProgress < 600000 ? latest : undefined;
        const data = await syncProfile(userId, existing);
        if (!existing || existing.day !== data.day) lastProgress = Date.now();
        if (stopped) return;
        if (!validSnapshot(data, userId, Date.now())) throw new SessionRequired();
        // L'identité correspond au cookie vérifié par le serveur. Elle n'est
        // jamais rétablie dans la session du site à partir du mode déconnecté.
        sessionStorage.setItem(SESSION, userId);
        const changed = !latest || latest.day !== data.day ||
          JSON.stringify([latest.period, latest.student.misEnAvant, latest.student.levels]) !==
          JSON.stringify([data.period, data.student.misEnAvant, data.student.levels]);
        latest = data;
        verified = true;
        block = null;
        lastContact = Date.now();
        setConnected(true);
        sessionStorage.setItem('classemagique.tablette.active','1');
        if (!saveSnapshot(device, data)) { setPrepared(false); setCacheFailed(true); }
        view();
        if (changed || !lastInstall || lastContact - lastInstall >= 300000) void prepare(data);
      } catch (error) {
        if (stopped) return;
        if (error instanceof SessionRequired) block = 'login';
        if (error instanceof OnlineOnly) {
          sessionStorage.removeItem('classemagique.tablette.active');
          block = 'online-only';
        }
        if (error instanceof RejectedAccount) {
          block = 'blocked';
          try { localStorage.removeItem(PROFILE_KEY); } catch { /* Accès local déjà indisponible. */ }
        }
        fallback();
      } finally {
        window.clearTimeout(offlineTimer);
        busy = false;
        if (requested && !stopped) { requested = false; void sync(); }
      }
    }

    const back = () => {
      if (activity.current) {
        activity.current = '';
        setSkill('');
        leave.current();
        window.scrollTo(0,0);
      }
    };
    leave.current = () => {
      view();
      if (!block) void sync();
    };
    refresh.current = () => void sync();
    const check = () => {
      if (stopped || document.hidden || busy) return;
      const pending = getPendingResults(userId, true).some(e => e.state === 'pending');
      if (latest && !validSnapshot(latest, userId, Date.now())) view();
      if (!navigator.onLine) return;
      if (!verified || pending || (!activity.current && Date.now() - lastContact >= 120000)) void sync();
    };
    const resume = () => {
      if (!document.hidden && Date.now() - lastContact > 5000) void sync();
    };
    const timer = window.setInterval(check, 15000);
    const online = () => {
      if (!document.hidden) void sync();
      else if (!block) void retryResults(userId, sendResult, true);
    };
    window.addEventListener('online', online);
    window.addEventListener('offline', fallback);
    window.addEventListener('focus', resume);
    window.addEventListener('popstate', back);
    document.addEventListener('visibilitychange', resume);
    void sync();
    return () => {
      stopped = true;
      window.clearTimeout(offlineTimer);
      window.clearInterval(timer);
      unsubscribe();
      window.removeEventListener('online', online);
      window.removeEventListener('offline', fallback);
      window.removeEventListener('focus', resume);
      window.removeEventListener('popstate', back);
      document.removeEventListener('visibilitychange', resume);
    };
  }, []);
  return {snapshot, connected, prepared, pictures, issue, cacheFailed, skill, navigate, retry: () => refresh.current()};
}
