'use client';

import { useState, type ReactNode } from 'react';
import { ArrowRight, Check, Lightbulb, Undo2 } from 'lucide-react';
import { Text, Listen } from '../p3-homework/text';

export const range = (length: number) => Array.from({ length }, (_, i) => i);
export function Next({ go, label = 'Suite' }: { go: () => void; label?: string }) {
  return (
    <button type="button" className="p3-primary" data-action="next" onClick={go}>
      <Text s={label} />
      <ArrowRight aria-hidden size={22} />
    </button>
  );
}
export function Undo({
  undo,
  disabled,
  label = 'Annuler',
}: {
  undo: () => void;
  disabled: boolean;
  label?: string;
}) {
  return (
    <button type="button" disabled={disabled} onClick={undo} data-action="undo">
      <Undo2 aria-hidden size={19} />
      <Text s={label} />
    </button>
  );
}
export function Hint({ s }: { s: string }) {
  const [shown, show] = useState(false);
  return shown ? (
    <div className="tr-tip" role="status">
      <Text s={s} />
      <Listen s={s} />
    </div>
  ) : (
    <button type="button" className="p3-subtle" onClick={() => show(true)}>
      <Lightbulb size={20} aria-hidden />
      <Text s="Un indice" />
    </button>
  );
}

export type Progress = { go: () => void; hint?: string };
type CheckProps = Progress & {
  ready?: boolean;
  correct: boolean;
  feedback?: string;
  revision: string;
  wrong?: string;
  solution?: ReactNode;
  onSuccess?: () => void;
};
export function Verify({
  ready = true,
  correct,
  go,
  hint,
  wrong,
  feedback,
  solution,
  revision,
  onSuccess,
}: CheckProps) {
  const [attempt, check] = useState<string>();
  const [review, toggle] = useState(false);
  const tested = revision === attempt;
  return (
    <div className="tr-check">
      {tested && correct ? (
        <>
          <div role="status" className="p3-note">
            <Check aria-hidden size={24} />
            <Text s={feedback || 'C’est juste.'} />
          </div>
          <Next go={go} />
        </>
      ) : (
        <>
          <div className="p3-controls">
            <button
              type="button"
              data-action="verify"
              className="p3-primary"
              disabled={!ready}
              onClick={() => {
                check(revision);
                toggle(false);
                if (correct) onSuccess?.();
              }}
            >
              <Text s="Vérifier" />
            </button>
            {!tested && hint && <Hint s={hint} />}
          </div>
          {tested && (
            <div role="status" className="tr-tip">
              <Text s={wrong || hint || 'Observe encore et essaie une autre réponse.'} />
              {(wrong || hint) && <Listen s={wrong || hint || ''} />}
              {solution && !review && (
                <button type="button" onClick={() => toggle(true)}>
                  <Text s="Voir une solution" />
                </button>
              )}
              {solution && review && <div className="tr-solution">{solution}</div>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
