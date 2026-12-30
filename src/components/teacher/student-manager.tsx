

'use client';

import { useState, FormEvent, ChangeEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, UserPlus, Pencil, Trash2, Camera, Archive } from 'lucide-react';
import { createStudent, type Student, updateStudent, deleteStudent, uploadStudentPhoto } from '@/services/students';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { skills as availableSkills, type SkillLevel, type SkillCategory, allSkillCategories } from '@/lib/skills';
import { ECHELLE_SCOLAIRE, difficultesDuDomaine, libelleNiveauScolaire, type NiveauScolaire } from '@/lib/niveaux-scolaires';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { User } from 'lucide-react';

interface StudentManagerProps {
    students: Student[];
}

export function StudentManager({ students }: StudentManagerProps) {
    const { toast } = useToast();
    const [newStudentName, setNewStudentName] = useState('');
    const [newStudentCode, setNewStudentCode] = useState('');
    const [isCreatingStudent, setIsCreatingStudent] = useState(false);

    // Editing states
    const [editingStudent, setEditingStudent] = useState<Student | null>(null);
    const [editedName, setEditedName] = useState('');
    const [editedCode, setEditedCode] = useState('');
    const [editedPhotoURL, setEditedPhotoURL] = useState<string | undefined>('');
    const [editedShowPhoto, setEditedShowPhoto] = useState(true);
    const [isUploading, setIsUploading] = useState(false);
    const [editedLevels, setEditedLevels] = useState<Record<string, SkillLevel>>({});
    const [editedNiveaux, setEditedNiveaux] = useState<Partial<Record<SkillCategory, NiveauScolaire>>>({});
    const [isUpdating, setIsUpdating] = useState(false);


    const handleCreateStudent = async (e: FormEvent) => {
        e.preventDefault();
        if (!newStudentName.trim() || !newStudentCode.trim()) {
            toast({ variant: 'destructive', title: "Champs requis", description: "Le prénom et le code sont obligatoires." });
            return;
        };

        if (newStudentCode.length !== 4 || !/^\d{4}$/.test(newStudentCode)) {
            toast({ variant: 'destructive', title: "Code invalide", description: "Le code secret doit être composé de 4 chiffres." });
            return;
        }

        setIsCreatingStudent(true);
        try {
            await createStudent(newStudentName, newStudentCode);
            toast({
                title: "Élève créé !",
                description: `L'élève ${newStudentName} a été ajouté.`,
            });
            setNewStudentName('');
            setNewStudentCode('');
        } catch (error) {
            toast({
                variant: 'destructive',
                title: "Erreur",
                description: "Impossible de créer l'élève. Ce prénom est peut-être déjà utilisé.",
            });
        } finally {
            setIsCreatingStudent(false);
        }
    }

    const openEditModal = (student: Student) => {
        setEditingStudent(student);
        setEditedName(student.name);
        setEditedCode(student.code);
        setEditedPhotoURL(student.photoURL);
        setEditedShowPhoto(student.showPhoto ?? true);
        setEditedLevels(student.levels || {});
        setEditedNiveaux(student.niveauxParDomaine || {});

    };

    const closeEditModal = () => {
        setEditingStudent(null);
    };

    const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files || e.target.files.length === 0 || !editingStudent) return;

        const file = e.target.files[0];
        setIsUploading(true);

        const result = await uploadStudentPhoto(editingStudent.id, file);

        if (result.success && result.url) {
            setEditedPhotoURL(result.url);
            toast({ title: 'Photo téléversée !', description: 'La nouvelle photo est prête à être enregistrée.' });
        } else {
            toast({ variant: 'destructive', title: 'Erreur de téléversement', description: result.error });
        }
        setIsUploading(false);
    };


    const handleUpdateStudent = async () => {
        if (!editingStudent) return;

        if (editedCode.length !== 4 || !/^\d{4}$/.test(editedCode)) {
            toast({ variant: 'destructive', title: "Code invalide", description: "Le code secret doit être composé de 4 chiffres." });
            return;
        }

        setIsUpdating(true);
        const result = await updateStudent(editingStudent.id, {
            name: editedName,
            code: editedCode,
            photoURL: editedPhotoURL,
            showPhoto: editedShowPhoto,
            levels: editedLevels,
        });

        if (result.success) {
            toast({ title: "Élève mis à jour", description: `Les informations de ${editedName} ont été modifiées.` });
            closeEditModal();
        } else {
            toast({ variant: 'destructive', title: "Erreur", description: result.error || "Impossible de mettre à jour les informations." });
        }
        setIsUpdating(false);
    };

    const handleDeleteStudent = async (studentId: string) => {
        const result = await deleteStudent(studentId);
        if (result.success) {
            toast({ title: "Élève supprimé", description: "L'élève a bien été supprimé de la liste." });
        } else {
            toast({ variant: 'destructive', title: "Erreur", description: result.error || "Impossible de supprimer l'élève." });
        }
    }

    /**
     * Renseigner le niveau d'un domaine règle d'un coup la difficulté de tous ses
     * exercices historiques. Le programme P3 est indépendant.
     */
    const handleNiveauDomaineChange = (domaine: SkillCategory, niveau: NiveauScolaire) => {
        setEditedNiveaux(prev => ({ ...prev, [domaine]: niveau }));
        setEditedLevels(prev => ({ ...prev, ...difficultesDuDomaine(domaine, niveau) }));
    };

    return (
        <>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-1">
                    <Card>
                        <CardHeader>
                            <CardTitle>Créer un nouvel élève</CardTitle>
                            <CardDescription>Ajoutez un élève avec son prénom et un code secret à 4 chiffres.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleCreateStudent} className="space-y-4">
                                <Input
                                    placeholder="Prénom de l'élève"
                                    value={newStudentName}
                                    onChange={e => setNewStudentName(e.target.value)}
                                    required
                                />
                                <Input
                                    placeholder="Code à 4 chiffres"
                                    value={newStudentCode}
                                    onChange={e => setNewStudentCode(e.target.value.replace(/[^0-9]/g, ''))}
                                    maxLength={4}
                                    required
                                />
                                <Button type="submit" disabled={isCreatingStudent} className="w-full">
                                    {isCreatingStudent ? <Loader2 className="animate-spin mr-2" /> : <UserPlus className="mr-2" />}
                                    Ajouter l'élève
                                </Button>
                            </form>
                        </CardContent>
                    </Card>
                </div>
                <div className="lg:col-span-2">
                    <Card>
                        <CardHeader>
                            <CardTitle>Liste des élèves</CardTitle>
                            <CardDescription>Consultez la liste des élèves, leurs codes et leurs niveaux.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            {students.length === 0 ? (
                                <p className="text-center text-muted-foreground py-8">Aucun élève n'a encore été créé.</p>
                            ) : (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead className="w-16"></TableHead>
                                            <TableHead>Prénom</TableHead>
                                            <TableHead>Code Secret</TableHead>
                                            <TableHead>Anciens réglages</TableHead>
                                            <TableHead className="text-right">Actions</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {students.map(student => (
                                            <TableRow key={student.id}>
                                                <TableCell>
                                                    <Avatar>
                                                        <AvatarImage src={student.photoURL} alt={student.name} />
                                                        <AvatarFallback><User /></AvatarFallback>
                                                    </Avatar>
                                                </TableCell>
                                                <TableCell className="font-medium">{student.name}</TableCell>
                                                <TableCell className="font-mono font-bold">{student.code}</TableCell>
                                                <TableCell>
                                                    <div className="flex gap-1 flex-wrap">
                                                        {(student.levels && Object.entries(student.levels).length > 0) ? (
                                                            Object.entries(student.levels).map(([skillSlug, level]) => {
                                                                const skillInfo = availableSkills.find(s => s.slug === skillSlug);
                                                                if (skillInfo && !skillInfo.isFixedLevel && !skillInfo.progressionLabel) {
                                                                    return (
                                                                        <Tooltip key={skillSlug}>
                                                                            <TooltipTrigger asChild>
                                                                                <Badge variant="secondary">{level}</Badge>
                                                                            </TooltipTrigger>
                                                                            <TooltipContent>
                                                                                <p>{skillInfo.name}</p>
                                                                            </TooltipContent>
                                                                        </Tooltip>
                                                                    )
                                                                }
                                                                return null;
                                                            })
                                                        ) : (
                                                            <span className="text-muted-foreground text-xs">Aucun</span>
                                                        )}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex gap-1 justify-end">
                                                        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openEditModal(student)}>
                                                            <Pencil />
                                                        </Button>
                                                        <AlertDialog>
                                                            <AlertDialogTrigger asChild>
                                                                <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive hover:text-destructive">
                                                                    <Trash2 />
                                                                </Button>
                                                            </AlertDialogTrigger>
                                                            <AlertDialogContent>
                                                                <AlertDialogHeader>
                                                                    <AlertDialogTitle>Êtes-vous sûr ?</AlertDialogTitle>
                                                                    <AlertDialogDescription>
                                                                        Cette action est irréversible. Toutes les données de l'élève {student.name}, y compris ses scores, seront définitivement supprimées.
                                                                    </AlertDialogDescription>
                                                                </AlertDialogHeader>
                                                                <AlertDialogFooter>
                                                                    <AlertDialogCancel>Annuler</AlertDialogCancel>
                                                                    <AlertDialogAction onClick={() => handleDeleteStudent(student.id)}>
                                                                        Supprimer
                                                                    </AlertDialogAction>
                                                                </AlertDialogFooter>
                                                            </AlertDialogContent>
                                                        </AlertDialog>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>

            <Dialog open={!!editingStudent} onOpenChange={(isOpen) => !isOpen && closeEditModal()}>
                <DialogContent className="max-w-4xl h-[90vh]">
                    <DialogHeader>
                        <DialogTitle>Modifier les informations de {editingStudent?.name}</DialogTitle>
                    </DialogHeader>
                    <ScrollArea className="h-[calc(80vh-150px)]">
                        <div className="space-y-6 py-4 pr-6">
                            <div className='grid grid-cols-1 sm:grid-cols-[150px,1fr] gap-6 items-start'>
                                <div className="space-y-2">
                                    <Label>Photo de profil</Label>
                                    <div className="relative group w-32 h-32">
                                        <Avatar className="w-32 h-32 text-4xl">
                                            <AvatarImage src={editedPhotoURL} alt={editedName} />
                                            <AvatarFallback className="text-4xl"><User /></AvatarFallback>
                                        </Avatar>
                                        <label htmlFor="photo-upload" className="absolute inset-0 bg-black/50 flex items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer rounded-full">
                                            {isUploading ? <Loader2 className="animate-spin" /> : <Camera />}
                                        </label>
                                        <input id="photo-upload" type="file" accept="image/*" className="sr-only" onChange={handlePhotoUpload} disabled={isUploading} />
                                    </div>
                                </div>

                                <div className='space-y-4'>
                                    <div className="space-y-2">
                                        <Label htmlFor="edit-name">Prénom</Label>
                                        <Input id="edit-name" value={editedName} onChange={(e) => setEditedName(e.target.value)} />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="edit-code">Code Secret</Label>
                                        <Input id="edit-code" value={editedCode} onChange={(e) => setEditedCode(e.target.value.replace(/[^0-9]/g, ''))} maxLength={4} />
                                    </div>
                                    <div className="flex items-center space-x-2 pt-2">
                                        <Switch id="show-photo-switch" checked={editedShowPhoto} onCheckedChange={setEditedShowPhoto} />
                                        <Label htmlFor="show-photo-switch">Afficher la photo de profil côté élève</Label>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-4">
                                <div className="border-b pb-2 mb-4">
                                    <h3 className="font-semibold">Niveau scolaire par domaine</h3>
                                    <p className="text-xs text-muted-foreground">
                                        Ces réglages concernent les anciens exercices. La sélection individuelle de P3 se prépare dans les entraînements.
                                    </p>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {allSkillCategories.map(domaine => (
                                        <div key={domaine} className="flex items-center gap-2">
                                            <Label className="flex-1 text-xs">{domaine}</Label>
                                            <Select
                                                value={editedNiveaux[domaine] || 'non-renseigne'}
                                                onValueChange={(valeur) => {
                                                    if (valeur !== 'non-renseigne') {
                                                        handleNiveauDomaineChange(domaine, valeur as NiveauScolaire);
                                                    }
                                                }}
                                            >
                                                <SelectTrigger className="w-40 h-8 text-xs">
                                                    <SelectValue placeholder="Non renseigné" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="non-renseigne" className="text-muted-foreground">
                                                        Non renseigné
                                                    </SelectItem>
                                                    {ECHELLE_SCOLAIRE.map(niveau => (
                                                        <SelectItem key={niveau} value={niveau}>
                                                            {libelleNiveauScolaire(niveau)}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <details className="rounded-xl border p-4">
                                <summary className="cursor-pointer font-semibold">
                                    <Archive className="mr-2 inline h-4 w-4" />
                                    Exercices archivés
                                </summary>
                                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                                    {availableSkills.filter(skill => !skill.isTool).map(skill => (
                                        <div key={skill.slug} className="flex justify-between gap-2 border-b p-2 text-sm">
                                            <span>{skill.name}</span>
                                            <span>{editingStudent?.enabledSkills?.[skill.slug] === false
                                                ? 'Désactivé' : (editedLevels[skill.slug] || '—')}</span>
                                        </div>
                                    ))}
                                </div>
                            </details>
                        </div>
                    </ScrollArea>
                    <DialogFooter>
                        <DialogClose asChild>
                            <Button type="button" variant="secondary">Annuler</Button>
                        </DialogClose>
                        <Button onClick={handleUpdateStudent} disabled={isUpdating}>
                            {isUpdating && <Loader2 className="animate-spin mr-2" />}
                            Enregistrer les modifications
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
