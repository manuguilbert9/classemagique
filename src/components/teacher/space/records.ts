'use client';
import { useEffect, useState } from 'react';
import {
  collection,
  onSnapshot,
  where,
  query,
  orderBy,
  type DocumentData,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Student } from '@/services/students';
import type { Group } from '@/services/groups';
import type { Score } from '@/services/scores';
import type { FsNode } from '@/services/writing-fs';
import type { WritingEntry } from '@/services/writing';
import type { Homework, HomeworkResult } from '@/services/homework';

type Tables = {
  students: Student[];
  groups: Group[];
  scores: Score[];
  writingFsNodes: FsNode[];
  writingEntries: WritingEntry[];
  homework: Homework[];
  homeworkResults: HomeworkResult[];
};
const sets = {
  cahier: ['writingFsNodes', 'writingEntries'],
  devoirs: ['students', 'groups', 'homework', 'homeworkResults'],
  resultats: ['students', 'scores', 'homeworkResults', 'writingFsNodes', 'writingEntries'],
} as const;
const iso = (value: unknown) => {
  if (value && typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function')
    return value.toDate().toISOString();
  return typeof value === 'string' ? value : undefined;
};
function row(table: keyof Tables, id: string, data: DocumentData) {
  if (table === 'students') {
    const { code, fcmToken, ...rest } = data;
    return { ...rest, id, code: '' };
  }
  if (table === 'groups' || table === 'homework') return { ...data, id };
  const createdAt = iso(data.createdAt) || data.date || '';
  return {
    ...data,
    id,
    createdAt,
    ...(table === 'writingFsNodes' ? { updatedAt: iso(data.updatedAt) || createdAt } : {}),
  };
}

// Les abonnements n’existent que le temps de la consultation demandée.
// Pour un cahier, les deux requêtes sont limitées à l’élève ouvert.
export function useRecords<K extends keyof typeof sets>(scope: K, userId = '') {
  const [attempt, run] = useState(0);
  const key = JSON.stringify([scope, userId, attempt]);
  type Selection = Pick<Tables, (typeof sets)[K][number]>;
  const [batch, save] = useState<{ key: string; value: Selection | null }>();
  useEffect(() => {
    let active = true;
    const pending: Partial<Tables> = {};
    const names = sets[scope];
    const subscriptions: (() => void)[] = [];
    const fail = () => {
      if (active) {
        active = false;
        save({ key, value: null });
      }
    };
    try {
      if (scope === 'cahier' && !userId) throw new Error('Choisir un cahier');
      for (const table of names) {
        const ref = collection(db, table);
        const source =
          scope === 'cahier'
            ? query(ref, where('userId', '==', userId))
            : table === 'students' || table === 'groups'
              ? query(ref, orderBy('name', 'asc'))
              : table === 'homework' || table === 'homeworkResults'
                ? ref
                : query(
                    ref,
                    orderBy(table === 'writingFsNodes' ? 'updatedAt' : 'createdAt', 'desc')
                  );
        subscriptions.push(
          onSnapshot(
            source,
            (snapshot) => {
              if (!active) return;
              try {
                const entries = snapshot.docs.map((d) => row(table, d.id, d.data()));
                Object.assign(pending, { [table]: entries });
                if (names.every((k) => pending[k]))
                  save({ key, value: { ...pending } as Selection });
              } catch {
                fail();
              }
            },
            fail
          )
        );
      }
    } catch {
      fail();
    }
    return () => {
      active = false;
      subscriptions.forEach((stop) => stop());
    };
  }, [scope, userId, key]);
  return { value: batch?.key === key ? batch.value : undefined, again: () => run((n) => n + 1) };
}
