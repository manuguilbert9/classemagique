'use client';
import { useState, useEffect, useContext, useRef, lazy, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Home, LogOut } from 'lucide-react';
import { UserContext } from '@/context/user-context';
import { usePeriod } from '@/context/period-context';
import { endPeriodSession } from '@/services/p3';
import { parisClock } from '@/lib/p3-homework';
import { dueDate, lessonWeek, teacherView, views, type TeacherView } from '@/lib/teacher-space';
import { Busy, Brand } from '@/components/teacher/space/common';
import { TeacherHome } from '@/components/teacher/space/home';
import { TooltipProvider } from '@/components/ui/tooltip';
import '@/components/teacher/space/space.css';

const Work = lazy(() => import('@/components/teacher/space/work'));
const ClassList = lazy(() => import('@/components/teacher/space/class-list'));
const Notebooks = lazy(() => import('@/components/teacher/space/notebooks'));
const Archive = lazy(() => import('@/components/teacher/space/archive'));
const Settings = lazy(() => import('@/components/teacher/space/settings'));

const today = () => parisClock(new Date()).slice(0, 10);

function Space({ actor, onLogout }: { actor: string; onLogout: () => Promise<void> }) {
  const [view, setView] = useState<TeacherView>(() => teacherView(location.hash));
  const [day, changeDay] = useState(today);
  const [pupil, pick] = useState('');
  const [week, chooseWeek] = useState(() => lessonWeek(day));
  const [date, chooseDate] = useState(() => dueDate(day));
  const [leaving, leave] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    function sync() {
      setView(teacherView(location.hash));
    }
    const refresh = () => changeDay(today());
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    window.addEventListener('focus', refresh);
    const id = window.setInterval(refresh, 30000);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
      window.removeEventListener('focus', refresh);
      window.clearInterval(id);
    };
  }, []);
  // Les choix ne sont jamais mis dans l’adresse, le stockage local ou un cookie.
  useEffect(() => {
    if (view === 'accueil') {
      chooseWeek(lessonWeek(day));
      chooseDate(dueDate(day));
    }
  }, [view, day]);
  useEffect(() => {
    document.title = views[view].title + ' · Espace enseignant · Classe Magique';
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    return () => {
      document.title = 'Classe Magique';
    };
  }, [view]);
  const back = views[view].back;
  const go = (next: TeacherView, id: string) => {
    pick(id);
    window.location.hash = next;
  };
  return (
    <TooltipProvider>
      <div className="tc-ui tc-page">
        <header className="tc-mast">
          <div className="tc-width">
            <a href="#accueil" className="tc-brand-link" aria-label="Classe Magique, ma classe">
              <Brand />
            </a>
            <nav aria-label="Compte">
              <Link className="tc-link" href="/" title="Accueil de la classe">
                <Home size={18} aria-hidden />
                <span>Accueil de la classe</span>
              </Link>
              <button
                type="button"
                className="tc-link"
                title="Déconnexion"
                disabled={leaving}
                onClick={async () => {
                  leave(true);
                  await onLogout();
                }}
              >
                <LogOut size={18} aria-hidden />
                <span>{leaving ? 'Déconnexion…' : 'Déconnexion'}</span>
              </button>
            </nav>
          </div>
        </header>
        <main className="tc-width tc-main">
          {view !== 'accueil' && (
            <a href={'#' + back} className="tc-back">
              <ArrowLeft size={18} aria-hidden />
              {views[back].title}
            </a>
          )}
          <div className="tc-page-title">
            <h1 ref={heading} tabIndex={-1}>
              {views[view].title}
            </h1>
            {['accueil', 'entrainements', 'devoirs'].includes(view) && (
              <span className="tc-period">Période 3</span>
            )}
          </div>
          <Suspense fallback={<Busy />}>
            {view === 'accueil' ? (
              <TeacherHome week={lessonWeek(day)} day={dueDate(day)} />
            ) : view === 'entrainements' || view === 'devoirs' ? (
              <Work
                key={view}
                {...{ view, actor, pupil, pick, week, chooseWeek, date, chooseDate }}
              />
            ) : view === 'classe' || view === 'groupes' ? (
              <ClassList actor={actor} groups={view === 'groupes'} go={go} />
            ) : view === 'cahiers' ? (
              <Notebooks actor={actor} pupil={pupil} pick={pick} />
            ) : view === 'reglages' ? (
              <Settings />
            ) : (
              <Archive key={view} view={view} />
            )}
          </Suspense>
        </main>
      </div>
    </TooltipProvider>
  );
}

export default function TeacherDashboardPage() {
  const { student, isLoading, setStudent } = useContext(UserContext);
  const period = usePeriod();
  const router = useRouter();
  const [leaving, leave] = useState(false);
  useEffect(() => {
    if (!leaving && !isLoading && period !== undefined && (!student || period !== null))
      router.replace('/teacher/login');
  }, [student, isLoading, period, router, leaving]);
  if (leaving || isLoading || period !== null || !student)
    return (
      <main className="tc-ui tc-page">
        <Busy label={leaving ? 'Déconnexion…' : 'Ouverture de ton espace…'} />
      </main>
    );
  return (
    <Space
      key={student.id}
      actor={student.id}
      onLogout={async () => {
        leave(true);
        try {
          await endPeriodSession();
        } finally {
          setStudent(null);
          router.replace('/');
        }
      }}
    />
  );
}
