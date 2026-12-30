

'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Loader2, Home, LogOut, GraduationCap } from 'lucide-react';
import { Logo } from '@/components/logo';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { StudentManager } from '@/components/teacher/student-manager';
import { ResultsManager } from '@/components/teacher/results-manager';
import { DatabaseManager } from '@/components/teacher/database-manager';
import { GroupManager } from '@/components/teacher/group-manager';
import { HomeworkManager } from '@/components/teacher/homework-manager';
import { GrilleDeClasse } from '@/components/teacher/grille-de-classe';
import { getStudents, Student } from '@/services/students';
import { getGroups, type Group } from '@/services/groups';
import { getAllScores, Score } from '@/services/scores';
import { FullscreenToggle } from '@/components/fullscreen-toggle';
import { PageBanner, PillButton, PillLink, PillSlot } from '@/components/layout/page-banner';
import { BuildInfo } from '@/components/teacher/build-info';
import { getAllWritingEntries, WritingEntry } from '@/services/writing';
import type { FsNode } from '@/services/writing-fs';
import { getAllHomework, type Homework, getHomeworkResultsForUser, HomeworkResult } from '@/services/homework';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { ThemeSettings } from '@/components/teacher/theme-settings';


export default function TeacherDashboardPage() {
  const router = useRouter();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Data states
  const [students, setStudents] = useState<Student[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [allScores, setAllScores] = useState<Score[]>([]);
  const [allWritingEntries, setAllWritingEntries] = useState<WritingEntry[]>([]);
  const [allWritingFsNodes, setAllWritingFsNodes] = useState<FsNode[]>([]);
  const [allHomework, setAllHomework] = useState<Homework[]>([]);
  const [allHomeworkResults, setAllHomeworkResults] = useState<HomeworkResult[]>([]);

  const refreshAllData = useCallback(async () => {
    // This function can be used for a hard refresh if needed, but onSnapshot handles real-time updates.
    // For simplicity, we can leave this logic within useEffect.
  }, []);

  useEffect(() => {
    const isAuth = sessionStorage.getItem('teacher_authenticated') === 'true';
    if (!isAuth) {
      router.replace('/teacher/login');
      return;
    }

    setIsAuthenticated(true);
    setIsLoading(true);

    const unsubscribers = [
      onSnapshot(query(collection(db, 'students'), orderBy('name', 'asc')), snapshot => {
        setStudents(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Student)));
        setIsLoading(false);
      }),
      onSnapshot(query(collection(db, 'groups'), orderBy('createdAt', 'asc')), snapshot => {
        setGroups(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Group)));
      }),
      onSnapshot(query(collection(db, 'scores'), orderBy('createdAt', 'desc')), snapshot => {
        setAllScores(snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
          createdAt: (doc.data().createdAt as any).toDate().toISOString()
        } as Score)));
      }),
      onSnapshot(query(collection(db, 'writingEntries'), orderBy('createdAt', 'desc')), snapshot => {
        setAllWritingEntries(snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
          createdAt: (doc.data().createdAt as any).toDate().toISOString()
        } as WritingEntry)));
      }),
      onSnapshot(query(collection(db, 'writingFsNodes'), orderBy('updatedAt', 'desc')), snapshot => {
        setAllWritingFsNodes(snapshot.docs.map(doc => {
          const data = doc.data();
          return {
            id: doc.id,
            ...data,
            createdAt: (data.createdAt as any)?.toDate().toISOString(),
            updatedAt: (data.updatedAt as any)?.toDate().toISOString(),
          } as FsNode;
        }));
      }),
      onSnapshot(query(collection(db, 'homework')), snapshot => {
        setAllHomework(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Homework)));
      }),
      onSnapshot(query(collection(db, 'homeworkResults')), snapshot => {
        setAllHomeworkResults(snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
          createdAt: (doc.data().createdAt as any)?.toDate().toISOString()
        } as HomeworkResult)));
      }),
    ];

    return () => unsubscribers.forEach(unsub => unsub());

  }, [router]);

  const handleLogout = () => {
    sessionStorage.removeItem('teacher_authenticated');
    router.push('/');
  }

  if (!isAuthenticated) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-16 w-16 animate-spin" />
      </div>
    );
  }

  return (
    <TooltipProvider>
      <main className="flex min-h-screen flex-col bg-background p-4 sm:p-8">
        <div className="mx-auto w-full max-w-7xl">
          <PageBanner
            icon={<GraduationCap />}
            title="Tableau de bord"
            subtitle="La classe, les devoirs et les résultats."
            actions={
              <>
                <PillLink href="/" icon={Home}>Accueil</PillLink>
                <PillLink href="/en-classe" icon={GraduationCap}>Ateliers P3</PillLink>
                <PillButton icon={LogOut} onClick={handleLogout} className="border-white/40 bg-white/25">
                  Déconnexion
                </PillButton>
                <PillSlot>
                  <FullscreenToggle />
                </PillSlot>
              </>
            }
          />
        </div>

        <div className="mx-auto mt-8 w-full max-w-7xl flex-grow">
          {isLoading ? (
            <div className="flex justify-center items-center h-64">
              <Loader2 className="h-12 w-12 animate-spin text-primary" />
            </div>
          ) : (
            <Tabs defaultValue="periode" className="w-full">
              <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-[20px] p-1.5 sm:grid-cols-7 [&>button]:rounded-[14px] [&>button]:py-2">
                <TabsTrigger value="periode">Période 3</TabsTrigger>
                <TabsTrigger value="grille">Ancienne grille</TabsTrigger>
                <TabsTrigger value="students">Élèves</TabsTrigger>
                <TabsTrigger value="groups">Groupes</TabsTrigger>
                <TabsTrigger value="homework">Devoirs passés</TabsTrigger>
                <TabsTrigger value="results">Résultats</TabsTrigger>
                <TabsTrigger value="database">Réglages</TabsTrigger>
              </TabsList>
              <TabsContent value="periode" className="mt-6">
                <section className="rounded-3xl border bg-card p-7 space-y-4">
                  <h2 className="font-headline text-3xl">Les sept semaines de P3</h2>
                  <p>Pour préparer la séance, connecte-toi sur l’accueil avec ton compte de classe enseignant.
                    Sélectionne un élève puis une semaine dans les entraînements. Tu peux essayer chaque proposition et régler sa visibilité.</p>
                  <div className="flex flex-wrap gap-3">
                    <a className="rounded-xl bg-primary px-6 py-3 text-primary-foreground" href="/en-classe">Mes entraînements</a>
                    <a className="rounded-xl border px-6 py-3" href="/devoirs">Devoirs du lundi et du jeudi</a>
                    <a className="rounded-xl border px-6 py-3" href="/archives">Archives des exercices</a>
                  </div>
                  <p>La grille, les anciens devoirs et les réglages du catalogue restent consultables. Leurs affectations n’ouvrent aucun atelier de P3.</p>
                </section>
              </TabsContent>
              <TabsContent value="grille" className="mt-6">
                <p className="mb-5 rounded-xl border bg-card p-4">
                  Espace historique. Pour les élèves de P3, utilise <a href="/en-classe" className="underline">les entraînements</a> ou <a href="/devoirs" className="underline">les devoirs de la période</a> avec ton compte enseignant de la classe.
                </p>
                <GrilleDeClasse
                  students={students}
                  groups={groups}
                  allHomework={allHomework}
                  allHomeworkResults={allHomeworkResults}
                  onDataRefresh={refreshAllData}
                />
              </TabsContent>
              <TabsContent value="students" className="mt-6">
                <StudentManager students={students} />
              </TabsContent>
              <TabsContent value="groups" className="mt-6">
                <GroupManager initialStudents={students} initialGroups={groups} />
              </TabsContent>
              <TabsContent value="homework" className="mt-6">
                <p className="mb-5 rounded-xl border bg-card p-4">
                  Espace historique. Pour les élèves de P3, utilise <a href="/en-classe" className="underline">les entraînements</a> ou <a href="/devoirs" className="underline">les devoirs de la période</a> avec ton compte enseignant de la classe.
                </p>
                <HomeworkManager
                  students={students}
                  groups={groups}
                  allHomework={allHomework}
                  allHomeworkResults={allHomeworkResults}
                />
              </TabsContent>
              <TabsContent value="results" className="mt-6">
                <ResultsManager
                  allHomeworkResults={allHomeworkResults}
                  students={students}
                  allScores={allScores}
                  allWritingEntries={allWritingEntries}
                  allWritingFsNodes={allWritingFsNodes}
                />
              </TabsContent>
              <TabsContent value="database" className="mt-6 space-y-6">
                <ThemeSettings />
                <DatabaseManager onDataRefresh={refreshAllData} />
              </TabsContent>
            </Tabs>
          )}
        </div>
        <footer className="max-w-7xl mx-auto w-full pt-8 mt-auto flex justify-end">
          <BuildInfo />
        </footer>
      </main>
    </TooltipProvider>
  );
}
