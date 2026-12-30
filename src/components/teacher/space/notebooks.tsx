'use client';
import { useState } from 'react';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { WritingFilesViewer } from '../writing-files-viewer';
import { useRecords } from './records';
import { notebookPupils } from '@/services/teacher-class';
import { PupilGrid, PupilSelect, Load, useRemote } from './common';

function FileList({ id }: { id: string }) {
  const state = useRecords('cahier', id);
  return (
    <Load {...state}>
      {({ writingFsNodes, writingEntries }) => {
        const files = writingFsNodes.filter((n) => n.userId === id);
        const texts = writingEntries
          .filter((n) => n.userId === id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return (
          <div className="tc-surface tc-book">
            <h2>
              <BookOpen size={22} aria-hidden />
              Textes du cahier
            </h2>
            <WritingFilesViewer nodes={files} />
            {texts.length > 0 && (
              <details>
                <summary>Textes de l’ancien cahier ({texts.length})</summary>
                {texts.map((t) => (
                  <article key={t.id}>
                    <h3>
                      {t.createdAt
                        ? new Date(t.createdAt).toLocaleDateString('fr-FR', { dateStyle: 'long' })
                        : 'Texte'}
                    </h3>
                    <p className="whitespace-pre-wrap">{t.text}</p>
                  </article>
                ))}
              </details>
            )}
          </div>
        );
      }}
    </Load>
  );
}
export default function Notebooks({
  actor,
  pupil,
  pick,
}: {
  actor: string;
  pupil: string;
  pick: (id: string) => void;
}) {
  const state = useRemote(actor, () => notebookPupils(actor));
  return (
    <Load {...state}>
      {(pupils) => {
        if (!pupils.length) return <p>Aucun cahier à afficher.</p>;
        if (!pupils.some((p) => p.id === pupil))
          return <PupilGrid pupils={pupils} select={pick} heading="Quel cahier veux-tu lire ?" />;
        return (
          <>
            <div className="tc-controls">
              <PupilSelect pupils={pupils} pupil={pupil} select={pick} />
              <button type="button" className="tc-button" onClick={() => pick('')}>
                <ArrowLeft size={17} aria-hidden />
                Tous les cahiers
              </button>
            </div>
            <FileList key={pupil} id={pupil} />
          </>
        );
      }}
    </Load>
  );
}
