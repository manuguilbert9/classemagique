

'use server';

import { cookies } from 'next/headers';
import { SESSION_COOKIE, SESSION_MAX_AGE, sessionFor } from '@/lib/p3-session';
import { parseP3Config } from '@/lib/p3-selection';
import { db, storage } from '@/lib/firebase';
import { collection, addDoc, query, where, getDocs, doc, getDoc, updateDoc, setDoc, deleteDoc, runTransaction, writeBatch } from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { skills } from '@/lib/skills';
import type { SkillCategory } from '@/lib/skills';
import type { NiveauScolaire } from '@/lib/niveaux-scolaires';
import { getGloballyEnabledSkills } from './teacher';

export type StudentPerformance = Record<string, {
    attempts: ('success' | 'failure')[];
}>;


export type SkillLevel = 'A' | 'A+' | 'A++' | 'B' | 'C' | 'D';

export interface ScheduleStep {
    id: string;
    text: string;
    icon: string;
}

export interface ThemeColors {
    background: string;
    primary: string;
    accent: string;
}

export interface Student {
    id: string;
    name: string;
    code: string;
    fcmToken?: string;
    photoURL?: string;
    showPhoto?: boolean; // Added this field
    groupId?: string; // Add groupId to student model
    levels?: Record<string, SkillLevel>;
    enabledSkills?: Record<string, boolean>;
    hasCustomSchedule?: boolean;
    schedule?: ScheduleStep[];
    themeColors?: ThemeColors;
    mentalMathPerformance?: StudentPerformance;
    nuggets?: number;
    isOnline?: boolean;
    lastSeenAt?: Date;
    accordProgressionIndex?: number; // Progression dans les 300 phrases du chemin des accords
    /** Liste de mots saisie par l enseignant pour l exercice de copie en capitales. */
    motsCopiePersonnalises?: string[];
    /** Niveau scolaire de l eleve dans chaque domaine, ex. { "Nombres et calcul": "CE1-milieu" }. */
    niveauxParDomaine?: Partial<Record<SkillCategory, NiveauScolaire>>;
    /**
     * Les exercices mis en avant pour cet eleve : ceux qui s affichent d emblee
     * sur sa page En classe. Tous les autres restent accessibles dans le tiroir.
     */
    misEnAvant?: string[];
    /** Date (yyyy-MM-dd, fuseau local) du dernier reglage de misEnAvant. */
    misEnAvantUpdatedAt?: string;
    /** D ou vient la selection actuelle : choisie a la main, appliquee a un groupe, ou generee faute de mise a jour avant 17h. */
    misEnAvantSource?: 'manuel' | 'groupe' | 'auto';
}


/**
 * Creates a new student with a specific code and default levels.
 * @param name The name of the student.
 * @param code The 4-digit code for the student.
 * @returns The newly created student object.
 */
export async function createStudent(name: string, code: string, groupId = ''): Promise<Student> {
    
    // Set default levels for all available skills to 'B'
    const defaultLevels: Record<string, SkillLevel> = {};
    skills.forEach(skill => {
        defaultLevels[skill.slug] = 'B';
    });

    // Use the globally defined enabled skills as the default for the new student
    const defaultEnabledSkills = await getGloballyEnabledSkills();

    const docRef = await addDoc(collection(db, 'students'), {
        name: name.trim(),
        code: code,
        ...(groupId ? { groupId } : {}),
        levels: defaultLevels,
        enabledSkills: defaultEnabledSkills,
        hasCustomSchedule: false,
        schedule: [],
        mentalMathPerformance: {},
        nuggets: 0,
        showPhoto: false, // Default to false - students can unlock with nuggets
        accordProgressionIndex: 0,
    });

    return {
        id: docRef.id,
        name: name.trim(),
        code: code,
        ...(groupId ? { groupId } : {}),
        levels: defaultLevels,
        enabledSkills: defaultEnabledSkills,
        hasCustomSchedule: false,
        schedule: [],
        mentalMathPerformance: {},
        nuggets: 0,
        showPhoto: false,
        accordProgressionIndex: 0,
    };
}

/**
 * Updates a student's data.
 * @param studentId The ID of the student to update.
 * @param data The data to update (name, code, levels).
 * @returns A promise that resolves to an object indicating success or failure.
 */
export async function updateStudent(studentId: string, data: Partial<Omit<Student, 'id'>>): Promise<{ success: boolean; error?: string }> {
    if (!studentId) {
        return { success: false, error: 'Student ID is required.' };
    }

    try {
        const studentDocRef = doc(db, 'students', studentId);
        await updateDoc(studentDocRef, data);
        return { success: true };
    } catch (error) {
        console.error("Error updating student in Firestore:", error);
        if (error instanceof Error) {
            return { success: false, error: error.message };
        }
        return { success: false, error: 'An unknown error occurred.' };
    }
}

/**
 * Applique la meme mise en avant ("Aujourd'hui") a plusieurs eleves d'un coup,
 * typiquement tous les eleves d'un ou plusieurs groupes.
 * @param studentIds Les eleves concernes.
 * @param slugs Les exercices a mettre en avant.
 * @param updatedAt La date du jour (yyyy-MM-dd), calculee cote appelant pour rester au fuseau local.
 * @param source D'ou vient ce reglage (par defaut : applique via un groupe).
 */
export async function applyMiseEnAvantToStudents(
    studentIds: string[],
    slugs: string[],
    updatedAt: string,
    source: Student['misEnAvantSource'] = 'groupe'
): Promise<{ success: boolean; error?: string }> {
    if (studentIds.length === 0) {
        return { success: false, error: 'Aucun élève sélectionné.' };
    }
    try {
        const batch = writeBatch(db);
        studentIds.forEach((studentId) => {
            batch.update(doc(db, 'students', studentId), {
                misEnAvant: slugs,
                misEnAvantUpdatedAt: updatedAt,
                misEnAvantSource: source,
            });
        });
        await batch.commit();
        return { success: true };
    } catch (error) {
        console.error('Error applying mise en avant to students:', error);
        return { success: false, error: error instanceof Error ? error.message : 'Une erreur inconnue est survenue.' };
    }
}

/**
 * Deletes a student from the database.
 * @param studentId The ID of the student to delete.
 * @returns A promise that resolves to an object indicating success or failure.
 */
export async function deleteStudent(studentId: string): Promise<{ success: boolean; error?: string }> {
    if (!studentId) {
        return { success: false, error: 'Student ID is required.' };
    }
    try {
        const studentDocRef = doc(db, 'students', studentId);
        await deleteDoc(studentDocRef);
        // Note: You might also want to delete associated scores and progress here.
        return { success: true };
    } catch (error) {
        console.error("Error deleting student from Firestore:", error);
        if (error instanceof Error) {
            return { success: false, error: error.message };
        }
        return { success: false, error: 'An unknown error occurred.' };
    }
}


/**
 * Retrieves all students from the database.
 * @returns A promise that resolves to an array of Student objects.
 */
export async function getStudents(): Promise<Student[]> {
     try {
        const q = query(collection(db, "students"));
        const querySnapshot = await getDocs(q);
        const students: Student[] = [];
        querySnapshot.forEach((doc) => {
            const data = doc.data();
            students.push({
                id: doc.id,
                name: data.name,
                code: data.code,
                fcmToken: data.fcmToken,
                photoURL: data.photoURL,
                showPhoto: data.showPhoto,
                groupId: data.groupId,
                levels: data.levels || {},
                enabledSkills: data.enabledSkills,
                hasCustomSchedule: data.hasCustomSchedule || false,
                schedule: data.schedule || [],
                themeColors: data.themeColors,
                mentalMathPerformance: data.mentalMathPerformance || {},
                nuggets: data.nuggets || 0,
                isOnline: Boolean(data.isOnline),
                lastSeenAt: typeof data.lastSeenAt?.toDate === 'function' ? data.lastSeenAt.toDate() : undefined,
                accordProgressionIndex: data.accordProgressionIndex || 0,
                motsCopiePersonnalises: data.motsCopiePersonnalises || [],
                niveauxParDomaine: data.niveauxParDomaine || {},
                misEnAvant: data.misEnAvant,
                misEnAvantUpdatedAt: data.misEnAvantUpdatedAt,
                misEnAvantSource: data.misEnAvantSource,
            });
        });
        return students.sort((a,b) => a.name.localeCompare(b.name));
    } catch (error) {
        console.error("Error loading students from Firestore:", error);
        return [];
    }
}


/**
 * Attempts to log in a student using their name and a 4-digit code.
 * The name check is case-insensitive.
 * @param name The student's name.
 * @param code The 4-digit code.
 * @returns The student object if login is successful, otherwise null.
 */
export async function loginStudent(name: string, code: string, _tablet = false): Promise<Student | null> {
    try {
        const studentsRef = collection(db, 'students');
        const querySnapshot = await getDocs(studentsRef);

        if (querySnapshot.empty) {
            // As a fallback, create the student if the list is empty
            return await createStudent(name, code);
        }

        for (const doc of querySnapshot.docs) {
            const studentData = doc.data();
            if (studentData.name.toLowerCase() === name.trim().toLowerCase() && studentData.code === code) {
                const config = parseP3Config(process.env.CLASSE_MAGIQUE_P3);
                // Les archives restent réservées à l’enseignant sur les deux supports.
                if (config) {
                    const jar = await cookies();
                    jar.set(SESSION_COOKIE, sessionFor(config.sessionKey, doc.id, Date.now()), {
                        httpOnly: true, secure: process.env.NODE_ENV === 'production',
                        sameSite: 'strict', path: '/', maxAge: SESSION_MAX_AGE,
                    });
                }
                return {
                    id: doc.id,
                    name: studentData.name,
                    code: studentData.code,
                    fcmToken: studentData.fcmToken,
                    photoURL: studentData.photoURL,
                    showPhoto: studentData.showPhoto,
                    groupId: studentData.groupId,
                    levels: studentData.levels || {},
                    enabledSkills: studentData.enabledSkills,
                    hasCustomSchedule: studentData.hasCustomSchedule || false,
                    schedule: studentData.schedule || [],
                    themeColors: studentData.themeColors,
                    mentalMathPerformance: studentData.mentalMathPerformance || {},
                    nuggets: studentData.nuggets || 0,
                    isOnline: Boolean(studentData.isOnline),
                    lastSeenAt: typeof studentData.lastSeenAt?.toDate === 'function' ? studentData.lastSeenAt.toDate() : undefined,
                    accordProgressionIndex: studentData.accordProgressionIndex || 0,
                    motsCopiePersonnalises: studentData.motsCopiePersonnalises || [],
                    niveauxParDomaine: studentData.niveauxParDomaine || {},
                    misEnAvant: studentData.misEnAvant,
                    misEnAvantUpdatedAt: studentData.misEnAvantUpdatedAt,
                    misEnAvantSource: studentData.misEnAvantSource,
                };
            }
        }
        
        return null; // No matching student found
    } catch (error) {
        console.error("Error during student login:", error);
        return null;
    }
}

/**
 * Gets a specific student by their ID.
 * @param studentId The unique ID of the student.
 * @returns The student object or null if not found.
 */
export async function getStudentById(studentId: string): Promise<Student | null> {
    try {
        const docRef = doc(db, 'students', studentId);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
            const data = docSnap.data();
            return {
                id: docSnap.id,
                name: data.name,
                code: data.code,
                fcmToken: data.fcmToken,
                photoURL: data.photoURL,
                showPhoto: data.showPhoto,
                groupId: data.groupId,
                levels: data.levels || {},
                enabledSkills: data.enabledSkills,
                hasCustomSchedule: data.hasCustomSchedule || false,
                schedule: data.schedule || [],
                themeColors: data.themeColors,
                mentalMathPerformance: data.mentalMathPerformance || {},
                nuggets: data.nuggets || 0,
                accordProgressionIndex: data.accordProgressionIndex || 0,
                motsCopiePersonnalises: data.motsCopiePersonnalises || [],
                niveauxParDomaine: data.niveauxParDomaine || {},
                misEnAvant: data.misEnAvant,
                misEnAvantUpdatedAt: data.misEnAvantUpdatedAt,
                misEnAvantSource: data.misEnAvantSource,
            };
        }
        return null;
    } catch (error) {
        console.error("Error getting student by ID:", error);
        return null;
    }
}

/**
 * Deducts a specified amount of nuggets from a student's balance.
 * This is done in a transaction to ensure atomicity.
 * @param studentId The ID of the student.
 * @param amount The number of nuggets to spend.
 * @returns A promise indicating success or failure.
 */
export async function spendNuggets(studentId: string, amount: number): Promise<{ success: boolean; error?: string }> {
    if (!studentId) return { success: false, error: "ID de l'élève requis." };
    if (amount <= 0) return { success: false, error: "Le montant doit être positif." };

    const studentRef = doc(db, "students", studentId);

    try {
        await runTransaction(db, async (transaction) => {
            const studentDoc = await transaction.get(studentRef);
            if (!studentDoc.exists()) {
                throw new Error("L'élève n'existe pas.");
            }

            const currentNuggets = studentDoc.data().nuggets || 0;
            if (currentNuggets < amount) {
                throw new Error("Pépites insuffisantes.");
            }

            const newNuggets = currentNuggets - amount;
            transaction.update(studentRef, { nuggets: newNuggets });
        });
        return { success: true };
    } catch (error) {
        console.error("Error spending nuggets:", error);
        if (error instanceof Error) {
            return { success: false, error: error.message };
        }
        return { success: false, error: "Une erreur inconnue est survenue." };
    }
}

/**
 * Adds nuggets to a student's balance.
 * @param studentId The ID of the student.
 * @param amount The number of nuggets to add.
 * @returns A promise indicating success or failure.
 */
export async function addNuggets(studentId: string, amount: number): Promise<{ success: boolean; error?: string }> {
    if (!studentId) return { success: false, error: "ID de l'élève requis." };
    if (amount <= 0) return { success: false, error: "Le montant doit être positif." };

    const studentRef = doc(db, "students", studentId);

    try {
        await runTransaction(db, async (transaction) => {
            const studentDoc = await transaction.get(studentRef);
            if (!studentDoc.exists()) {
                throw new Error("L'élève n'existe pas.");
            }

            const currentNuggets = studentDoc.data().nuggets || 0;
            const newNuggets = currentNuggets + amount;
            transaction.update(studentRef, { nuggets: newNuggets });
        });
        return { success: true };
    } catch (error) {
        console.error("Error adding nuggets:", error);
        if (error instanceof Error) {
            return { success: false, error: error.message };
        }
        return { success: false, error: "Une erreur inconnue est survenue." };
    }
}

/**
 * Saves the FCM token for a student to enable push notifications.
 * @param studentId The ID of the student.
 * @param token The FCM registration token.
 * @returns A promise indicating success or failure.
 */
export async function saveFcmToken(studentId: string, token: string): Promise<{ success: boolean; error?: string }> {
    if (!studentId) return { success: false, error: "ID de l'élève requis." };
    try {
        const studentRef = doc(db, "students", studentId);
        await updateDoc(studentRef, { fcmToken: token });
        return { success: true };
    } catch (error) {
        console.error("Error saving FCM token:", error);
        if (error instanceof Error) return { success: false, error: error.message };
        return { success: false, error: "Une erreur inconnue est survenue." };
    }
}


/**
 * Uploads a profile photo for a student.
 * @param studentId The ID of the student.
 * @param file The image file to upload.
 * @returns The public URL of the uploaded image.
 */
export async function uploadStudentPhoto(studentId: string, file: File): Promise<{ success: boolean; url?: string; error?: string }> {
  if (!studentId || !file) {
    return { success: false, error: 'Student ID and file are required.' };
  }

  const filePath = `student_photos/${studentId}/${Date.now()}_${file.name}`;
  const storageRef = ref(storage, filePath);

  try {
    const snapshot = await uploadBytes(storageRef, file);
    const downloadURL = await getDownloadURL(snapshot.ref);
    return { success: true, url: downloadURL };
  } catch (error) {
    console.error("Error uploading student photo:", error);
    if (error instanceof Error) {
        return { success: false, error: error.message };
    }
    return { success: false, error: 'An unknown error occurred during upload.' };
  }
}

/**
 * Unlocks the profile photo display for a student by spending nuggets.
 * @param studentId The ID of the student.
 * @param cost The number of nuggets to spend.
 * @returns A promise indicating success or failure.
 */
export async function unlockProfilePhoto(studentId: string, cost: number): Promise<{ success: boolean; error?: string }> {
  if (!studentId) return { success: false, error: "ID de l'élève requis." };

  const studentRef = doc(db, "students", studentId);

  try {
    await runTransaction(db, async (transaction) => {
      const studentDoc = await transaction.get(studentRef);
      if (!studentDoc.exists()) {
        throw new Error("L'élève n'existe pas.");
      }

      const currentNuggets = studentDoc.data().nuggets || 0;
      if (currentNuggets < cost) {
        throw new Error("Pépites insuffisantes.");
      }

      const newNuggets = currentNuggets - cost;
      transaction.update(studentRef, {
        nuggets: newNuggets,
        showPhoto: true
      });
    });
    return { success: true };
  } catch (error) {
    console.error("Error unlocking profile photo:", error);
    if (error instanceof Error) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "Une erreur inconnue est survenue." };
  }
}
