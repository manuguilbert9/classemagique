

'use client';

import { useState, useMemo, Fragment } from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Trash2, ChevronDown, ChevronUp, CheckCircle, XCircle } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { useToast } from '@/hooks/use-toast';
import { type Student } from '@/services/students';
import type { HomeworkResult } from '@/services/homework';
import { type Score, deleteScore } from '@/services/scores';
import { getSkillBySlug, difficultyLevelToString, allSkillCategories } from '@/lib/skills';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { ReportGenerator } from './report-generator';
import { cn } from '@/lib/utils';
import type { WritingEntry } from '@/services/writing';
import type { FsNode } from '@/services/writing-fs';
import { SkillProgressChart } from './skill-progress-chart';
import { WritingFilesViewer } from './writing-files-viewer';


interface ResultsManagerProps {
    students: Student[];
    allScores: Score[];
    allHomeworkResults?: HomeworkResult[];
    allWritingEntries: WritingEntry[];
    allWritingFsNodes: FsNode[];
}

export function ResultsManager({ students, allScores: sourceScores, allHomeworkResults = [], allWritingEntries, allWritingFsNodes }: ResultsManagerProps) {
    const { toast } = useToast();
    const [scope, setScope] = useState('all');
    const allScores = useMemo(() => {
        const ids = new Set(sourceScores.map(s=>s.id));
        const historical: Score[] = allHomeworkResults.filter(h=>h.id && !ids.has(h.id)).map(h=>({...h,id:h.id!,skill:h.skillSlug,context:'homework',homeworkDate:h.date,createdAt:typeof h.createdAt === 'string' ? h.createdAt : h.createdAt?.toDate().toISOString() || h.date}));
        return [...sourceScores,...historical].filter(s=>scope === 'all' || (scope === 'homework' ? s.context === 'homework' : s.context !== 'homework'));
    },[sourceScores,allHomeworkResults,scope]);

    const sortedStudents = useMemo(() => {
        const studentLastActivity: Record<string, number> = {};
        allScores.forEach(score => {
            const timestamp = new Date(score.createdAt).getTime();
            if (!studentLastActivity[score.userId] || timestamp > studentLastActivity[score.userId]) {
                studentLastActivity[score.userId] = timestamp;
            }
        });
        allWritingEntries.forEach(entry => {
            const timestamp = new Date(entry.createdAt).getTime();
             if (!studentLastActivity[entry.userId] || timestamp > studentLastActivity[entry.userId]) {
                studentLastActivity[entry.userId] = timestamp;
            }
        });
        allWritingFsNodes.forEach(node => {
            const timestamp = new Date(node.updatedAt).getTime();
            if (!studentLastActivity[node.userId] || timestamp > studentLastActivity[node.userId]) {
                studentLastActivity[node.userId] = timestamp;
            }
        });

        return students
            .filter(student => studentLastActivity[student.id]) // Only show students with activity
            .sort((a, b) => (studentLastActivity[b.id] || 0) - (studentLastActivity[a.id] || 0));
    }, [students, allScores, allWritingEntries, allWritingFsNodes]);


    const studentData = useMemo(() => {
        const data: Record<string, { scores: Score[], writings: WritingEntry[], fsNodes: FsNode[] }> = {};
        students.forEach(student => {
            data[student.id] = { scores: [], writings: [], fsNodes: [] };
        });
        allScores.forEach(score => {
            if (data[score.userId]) {
                data[score.userId].scores.push(score);
            }
        });
        allWritingEntries.forEach(entry => {
            if (data[entry.userId]) {
                data[entry.userId].writings.push(entry);
            }
        });
        allWritingFsNodes.forEach(node => {
            if (data[node.userId]) {
                data[node.userId].fsNodes.push(node);
            }
        });
        return data;
    }, [students, allScores, allWritingEntries, allWritingFsNodes]);


    const handleDeleteScore = async (scoreId: string) => {
        const result = await deleteScore(scoreId);
        if (result.success) {
            toast({ title: "Résultat supprimé", description: "Le score a été retiré de la base de données." });
            // onDataRefresh will be called automatically by the real-time listener now
        } else {
            toast({ variant: 'destructive', title: "Erreur", description: "Impossible de supprimer le score." });
        }
    };
    
    return (
        <div className="space-y-8">
            <label className="tc-field tc-report-filter">Résultats à afficher<select value={scope} onChange={e=>setScope(e.target.value)}><option value="all">Classe et devoirs</option><option value="classroom">En classe et résultats sans contexte</option><option value="homework">Devoirs</option></select></label>
            <details className="tc-surface tc-fold">
                <summary>Préparer un bilan</summary>
                <ReportGenerator students={students} allScores={allScores} />
            </details>
            <Card>
                <CardHeader>
                    <CardTitle>Résultats par élève</CardTitle>
                    <CardDescription>Choisis un prénom pour voir le détail.</CardDescription>
                </CardHeader>
                <CardContent>
                    {sortedStudents.length > 0 ? (
                    <Accordion type="multiple" className="w-full space-y-4">
                        {sortedStudents.map(student => {
                            const { scores, writings, fsNodes } = studentData[student.id];

                            const scoresBySkill = scores.reduce((acc, score) => {
                                (acc[score.skill] = acc[score.skill] || []).push(score);
                                return acc;
                            }, {} as Record<string, Score[]>);
                            
                            const lastActivityBySkill = Object.entries(scoresBySkill).reduce((acc, [skillSlug, skillScores]) => {
                                acc[skillSlug] = Math.max(...skillScores.map(s => new Date(s.createdAt).getTime()));
                                return acc;
                            }, {} as Record<string, number>);

                            const skillsByCategory: Record<string, string[]> = {};
                            const lastActivityByCategory: Record<string, number> = {};

                            Object.keys(scoresBySkill).forEach(skillSlug => {
                                const skill = getSkillBySlug(skillSlug);
                                if (skill) {
                                    if (!skillsByCategory[skill.category]) {
                                        skillsByCategory[skill.category] = [];
                                    }
                                    skillsByCategory[skill.category].push(skillSlug);

                                    const lastActivity = lastActivityBySkill[skillSlug];
                                    if (!lastActivityByCategory[skill.category] || lastActivity > lastActivityByCategory[skill.category]) {
                                        lastActivityByCategory[skill.category] = lastActivity;
                                    }
                                }
                            });

                            const sortedCategories = Object.keys(skillsByCategory).sort((a,b) => {
                                return (lastActivityByCategory[b] || 0) - (lastActivityByCategory[a] || 0);
                            });

                            return (
                            <AccordionItem value={student.id} key={student.id} className="border rounded-lg">
                                <AccordionTrigger className="text-lg font-medium px-6 py-4 hover:no-underline">
                                    {student.name}
                                </AccordionTrigger>
                                <AccordionContent className="px-6 pb-6 space-y-6">
                                    {sortedCategories.length > 0 ? (
                                        sortedCategories.map(category => {
                                            const categorySkills = skillsByCategory[category].sort((a, b) => (lastActivityBySkill[b] || 0) - (lastActivityBySkill[a] || 0));
                                            return (
                                                <div key={category}>
                                                    <h4 className="text-md font-semibold mb-3 border-b pb-2">{category}</h4>
                                                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                                                        {categorySkills.map(skillSlug => (
                                                            <SkillProgressChart
                                                                key={skillSlug}
                                                                skill={getSkillBySlug(skillSlug)!}
                                                                scores={scoresBySkill[skillSlug]}
                                                                onDeleteScore={handleDeleteScore}
                                                            />
                                                        ))}
                                                    </div>
                                                </div>
                                            )
                                        })
                                    ) : (
                                         <p className="text-center text-sm text-muted-foreground py-4">Aucun score d'exercice pour cet élève.</p>
                                    )}

                                    {fsNodes.length > 0 && (
                                        <div>
                                            <h4 className="text-md font-semibold mb-2 mt-4">Cahier d'écriture</h4>
                                            <WritingFilesViewer nodes={fsNodes} />
                                        </div>
                                    )}

                                    {writings.length > 0 && (
                                        <div>
                                            <h4 className="text-md font-semibold mb-2 mt-4">Anciens textes du jour (ancien outil)</h4>
                                            <Accordion type="single" collapsible className="w-full">
                                                {writings.map(entry => (
                                                    <AccordionItem value={entry.id} key={entry.id}>
                                                        <AccordionTrigger>
                                                            {format(new Date(entry.createdAt), "EEEE d MMMM yyyy", { locale: fr })}
                                                        </AccordionTrigger>
                                                        <AccordionContent className="p-4 bg-muted/50 rounded-md whitespace-pre-wrap font-body text-base">
                                                            {entry.text}
                                                        </AccordionContent>
                                                    </AccordionItem>
                                                ))}
                                            </Accordion>
                                        </div>
                                    )}
                                </AccordionContent>
                            </AccordionItem>
                        )})}
                    </Accordion>
                    ) : (
                        <p className="text-center text-muted-foreground py-8">Aucun résultat d'exercice n'a encore été enregistré.</p>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
