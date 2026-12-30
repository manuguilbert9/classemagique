'use server';

import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  query,
  runTransaction,
  where,
} from 'firebase/firestore';
import { z } from 'zod';
import { db } from '@/lib/firebase';
import { parseP3Config } from '@/lib/p3-selection';
import { currentPeriodSelection } from './p3';
import {
  createStudent,
  deleteStudent,
  updateStudent,
  uploadStudentPhoto,
  type Student,
} from './students';
import type { Group } from './groups';

export type Profile = Pick<
  Student,
  | 'id'
  | 'name'
  | 'photoURL'
  | 'showPhoto'
  | 'groupId'
  | 'levels'
  | 'enabledSkills'
  | 'niveauxParDomaine'
>;
export type ClassRoster = { students: Profile[]; groups: Group[]; p3: string[] };
export type ClassResult = 'ok' | 'reconnect' | 'invalid' | 'changed' | 'unavailable';

const key = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[^/]+$/);
const group = key.or(z.literal(''));
const name = z.string().trim().min(1).max(100);
const levels = z.record(z.enum(['A', 'A+', 'A++', 'B', 'C', 'D']));
const switches = z.record(z.boolean());
const edits = z
  .object({
    name: name.optional(),
    code: z
      .string()
      .regex(/^[0-9]{4}$/)
      .optional(),
    groupId: group.optional(),
    showPhoto: z.boolean().optional(),
    levels: levels.optional(),
    enabledSkills: switches.optional(),
    niveauxParDomaine: z.record(z.string().max(40)).optional(),
  })
  .strict();

async function authorized(actor: string) {
  return key.safeParse(actor).success && (await currentPeriodSelection(actor)) === null;
}

// La liste des cahiers n’a besoin que des prénoms et des identifiants.
export async function notebookPupils(
  actor: string
): Promise<{ id: string; label: string }[] | 'reconnect' | 'unavailable'> {
  try {
    if (!(await authorized(actor))) return 'reconnect';
    const accounts = await getDocsFromServer(collection(db, 'students'));
    return accounts.docs
      .map((d) => ({ id: d.id, label: d.data().name }))
      .filter((p) => p.id !== actor && typeof p.label === 'string')
      .sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  } catch {
    return 'unavailable';
  }
}

export async function classRoster(
  actor: string
): Promise<ClassRoster | 'reconnect' | 'unavailable'> {
  try {
    if (!(await authorized(actor))) return 'reconnect';
    const config = parseP3Config(process.env.CLASSE_MAGIQUE_P3);
    if (!config) return 'unavailable';
    const [accounts, classes] = await Promise.all(
      ['students', 'groups'].map((table) => getDocsFromServer(collection(db, table)))
    );
    const alphabetic = (a: { name: string }, b: { name: string }) =>
      a.name.localeCompare(b.name, 'fr');
    const students = accounts.docs
      .map((record) => {
        const { name, groupId, photoURL, showPhoto, levels, enabledSkills, niveauxParDomaine } =
          record.data();
        return {
          id: record.id,
          name,
          groupId,
          photoURL,
          showPhoto,
          levels,
          enabledSkills,
          niveauxParDomaine,
        };
      })
      .filter((s) => typeof s.name === 'string')
      .sort(alphabetic);
    const groups = classes.docs
      .map((g) => ({ id: g.id, name: g.data().name }))
      .filter((g) => typeof g.name === 'string')
      .sort(alphabetic);
    return { students, groups, p3: config.rows.map((r) => r.id) };
  } catch {
    return 'unavailable';
  }
}

// Seule une demande explicite sur une fiche donne le code de cet élève.
export async function pupilCode(actor: string, id: string): Promise<string | null> {
  try {
    if (!(await authorized(actor)) || !key.safeParse(id).success || actor === id) return null;
    const code = (await getDocFromServer(doc(db, 'students', id))).data()?.code;
    return typeof code === 'string' && /^\d{4}$/.test(code) ? code : null;
  } catch {
    return null;
  }
}

export type ProfileEdit = Partial<Omit<Profile, 'id' | 'photoURL'>> & { code?: string };
export async function saveProfile(
  actor: string,
  id: string,
  changes: ProfileEdit,
  photo?: File
): Promise<ClassResult> {
  try {
    if (!(await authorized(actor))) return 'reconnect';
    const data = edits.safeParse(changes);
    if (!data.success || !group.safeParse(id).success) return 'invalid';
    const patch: Partial<Student> = { ...data.data };
    if (id === actor && Object.keys(patch).some((k) => !['name', 'code', 'showPhoto'].includes(k)))
      return 'invalid';
    if (patch.groupId && !(await getDocFromServer(doc(db, 'groups', patch.groupId))).exists())
      return 'changed';
    if (!id) {
      if (!patch.name || !patch.code || photo) return 'invalid';
      return (await createStudent(patch.name, patch.code, patch.groupId)).id ? 'ok' : 'unavailable';
    }
    if (photo) {
      if (!/^image\/(png|jpe?g|webp)$/.test(photo.type)) return 'invalid';
      const uploaded = await uploadStudentPhoto(id, photo);
      if (!uploaded.success || !uploaded.url) return 'unavailable';
      patch.photoURL = uploaded.url;
    }
    if (!Object.keys(patch).length) return 'ok';
    return (await updateStudent(id, patch)).success ? 'ok' : 'unavailable';
  } catch {
    return 'unavailable';
  }
}

export async function removeProfile(actor: string, id: string): Promise<ClassResult> {
  try {
    if (!(await authorized(actor))) return 'reconnect';
    if (!key.safeParse(id).success || id === actor) return 'invalid';
    return (await deleteStudent(id)).success ? 'ok' : 'unavailable';
  } catch {
    return 'unavailable';
  }
}

const groupEdits = z
  .object({
    id: group,
    previous: z.string(),
    name: name,
    moves: z.array(z.object({ id: key, from: group, include: z.boolean() }).strict()).max(400),
    remove: z.boolean().optional(),
  })
  .strict();
export type GroupEdit = z.infer<typeof groupEdits>;

// Un seul enregistrement pour le nom et les élèves déplacés. Si une autre
// personne les a déplacés entre-temps, laisser intacte sa modification.
export async function saveClassGroup(actor: string, edit: GroupEdit): Promise<ClassResult> {
  try {
    if (!(await authorized(actor))) return 'reconnect';
    const input = groupEdits.safeParse(edit);
    if (!input.success) return 'invalid';
    const { id, previous, name, moves, remove } = input.data;
    if (
      (remove && !id) ||
      moves.some((m) => m.id === actor || (!m.include && (!id || m.from !== id)))
    )
      return 'invalid';
    const target = id ? doc(db, 'groups', id) : doc(collection(db, 'groups'));
    let changes = moves;
    if (remove) {
      const members = await getDocsFromServer(
        query(collection(db, 'students'), where('groupId', '==', id))
      );
      changes = members.docs.map((d) => ({ id: d.id, from: id, include: false }));
    }
    return await runTransaction<ClassResult>(db, async (tx) => {
      if (id && (await tx.get(target)).data()?.name !== previous) return 'changed';
      const members = await Promise.all(changes.map((m) => tx.get(doc(db, 'students', m.id))));
      if (
        members.some(
          (member, i) => !member.exists() || (member.data()?.groupId || '') !== changes[i].from
        )
      )
        return 'changed';
      if (remove) tx.delete(target);
      else if (!id) tx.set(target, { name, createdAt: new Date() });
      else if (previous !== name) tx.update(target, { name });
      members.forEach((member, i) =>
        tx.update(member.ref, { groupId: changes[i].include ? target.id : '' })
      );
      return 'ok';
    });
  } catch {
    return 'unavailable';
  }
}

// Les anciens réglages s'appliquent seulement aux exercices effectivement
// modifiés. Les autres choix individuels restent intacts.
export async function editGroupArchive(
  actor: string,
  id: string,
  ids: string[],
  difficulty: Profile['levels'],
  enabled: Profile['enabledSkills']
): Promise<ClassResult> {
  try {
    if (!(await authorized(actor))) return 'reconnect';
    if (
      !key.safeParse(id).success ||
      !z.array(key).min(1).max(400).safeParse(ids).success ||
      ids.includes(actor) ||
      !levels.safeParse(difficulty).success ||
      !switches.safeParse(enabled).success
    )
      return 'invalid';
    return await runTransaction<ClassResult>(db, async (tx) => {
      if (!(await tx.get(doc(db, 'groups', id))).exists()) return 'changed';
      const records = await Promise.all(ids.map((i) => tx.get(doc(db, 'students', i))));
      if (records.some((d) => d.data()?.groupId !== id)) return 'changed';
      records.forEach((d) => {
        const data = d.data()!;
        tx.update(d.ref, {
          levels: { ...data.levels, ...difficulty },
          enabledSkills: { ...data.enabledSkills, ...enabled },
        });
      });
      return 'ok';
    });
  } catch {
    return 'unavailable';
  }
}
