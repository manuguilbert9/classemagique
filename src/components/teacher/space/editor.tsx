'use client';
import * as Dialog from '@radix-ui/react-dialog';
import { useState, useRef, type ReactNode } from 'react';
import { X, Trash2, Loader2 } from 'lucide-react';
import type { ClassResult } from '@/services/teacher-class';

type EditorProps = {
  title: string;
  children: ReactNode;
  close: () => void;
  save: () => Promise<ClassResult>;
  saved: (message: string) => void;
  success: string;
  action?: string;
  disabled?: boolean;
  remove?: { title: string; description: string; run: () => Promise<ClassResult> };
};

export function Editor({
  title,
  children,
  save,
  close,
  saved,
  success,
  remove,
  action = 'Enregistrer',
  disabled,
}: EditorProps) {
  const last = useRef<HTMLElement | null>(
    typeof document !== 'undefined' ? (document.activeElement as HTMLElement) : null
  );
  const [confirm, ask] = useState(false);
  const [pending, wait] = useState(false);
  const [failure, error] = useState('');
  const cancel = useRef<HTMLButtonElement>(null);
  const discard = useRef<HTMLButtonElement>(null);
  function change(value: boolean) {
    if (pending) return;
    ask(value);
    error('');
    requestAnimationFrame(() => (value ? cancel : discard).current?.focus());
  }
  const quit = () => {
    if (!pending) {
      if (confirm) change(false);
      else close();
    }
  };
  async function send() {
    if (pending || (!confirm && disabled)) return;
    wait(true);
    error('');
    let result: ClassResult;
    try {
      result = await (confirm && remove ? remove.run() : save());
    } catch {
      result = 'unavailable';
    }
    if (result === 'ok') {
      saved(confirm ? 'Suppression enregistrée.' : success);
      return;
    }
    wait(false);
    error(
      result === 'changed'
        ? 'Les données ont changé. Ferme cette fiche et actualise la liste.'
        : result === 'reconnect'
          ? 'Ta session a expiré. Reconnecte-toi.'
          : result === 'invalid'
            ? 'Vérifie les champs renseignés.'
            : 'Échec de l’enregistrement. Réessaie.'
    );
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) quit();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="tc-scrim">
          <Dialog.Content
            className="tc-ui tc-dialog"
            aria-describedby={undefined}
            onPointerDownOutside={(e) => e.preventDefault()}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              last.current?.focus({ preventScroll: true });
            }}
          >
            <div className="tc-dialog-head">
              <Dialog.Title>{confirm && remove ? remove.title : title}</Dialog.Title>
              <button
                type="button"
                className="tc-button tc-icon"
                onClick={quit}
                aria-label="Fermer"
                disabled={pending}
              >
                <X size={20} aria-hidden />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!confirm) send();
              }}
            >
              <div hidden={confirm} className="tc-dialog-scroll">
                <fieldset disabled={pending || confirm} className="tc-dialog-content">
                  {children}
                  {remove && (
                    <button
                      type="button"
                      className="tc-link tc-delete"
                      ref={discard}
                      onClick={() => change(true)}
                    >
                      <Trash2 size={16} aria-hidden />
                      {remove.title}
                    </button>
                  )}
                </fieldset>
              </div>
              {confirm && remove && (
                <div className="tc-dialog-scroll">
                  <p role="alert" className="tc-dialog-content">
                    {remove.description}
                  </p>
                </div>
              )}
              <div className="tc-dialog-bottom">
                {failure && (
                  <p className="tc-invalid" role="alert">
                    {failure}
                  </p>
                )}
                <div className="tc-row-actions">
                  <button
                    className="tc-button"
                    ref={cancel}
                    type="button"
                    disabled={pending}
                    onClick={quit}
                  >
                    Annuler
                  </button>
                  {confirm ? (
                    <button
                      type="button"
                      key="confirm"
                      className="tc-button tc-danger"
                      disabled={pending}
                      onClick={send}
                    >
                      Confirmer la suppression
                    </button>
                  ) : (
                    <button
                      type="submit"
                      key="save"
                      className="tc-button tc-primary"
                      disabled={disabled || pending}
                    >
                      {pending && <Loader2 className="animate-spin" size={18} aria-hidden />}
                      {action}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
