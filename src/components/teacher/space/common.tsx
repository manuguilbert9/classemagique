'use client';
import { useState, useEffect, useRef, type ReactNode } from 'react';
import { X, ChevronLeft, ChevronRight, Loader2, RotateCw, Sparkles, UserRound } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import { FullscreenToggle } from '@/components/fullscreen-toggle';
import type { AccountOption } from '@/lib/p3-training';

export function Brand() {
  return (
    <span className="tc-brand">
      <span className="tc-logo">
        <Sparkles size={24} aria-hidden />
      </span>
      Classe Magique
    </span>
  );
}

export function Busy({ label = 'Chargement…' }: { label?: string }) {
  return (
    <div className="tc-busy" role="status">
      <Loader2 aria-hidden className="animate-spin" size={24} />
      {label}
    </div>
  );
}

export function Failure({ retry, expired = false }: { retry: () => void; expired?: boolean }) {
  return (
    <div className="tc-error tc-surface" role="alert">
      {expired ? (
        <>
          Ta session a expiré.{' '}
          <a className="tc-button" href="/teacher/login">
            Se reconnecter
          </a>
        </>
      ) : (
        <>
          Impossible de charger cette page.{' '}
          <button className="tc-button" onClick={retry}>
            <RotateCw size={17} aria-hidden />
            Réessayer
          </button>
        </>
      )}
    </div>
  );
}

export function Load<T>({
  value,
  again,
  children,
}: {
  value: T | null | undefined;
  again: () => void;
  children: (data: Exclude<T, string | null | undefined>) => ReactNode;
}) {
  if (value === undefined) return <Busy />;
  if (!value || typeof value === 'string')
    return <Failure retry={again} expired={value === 'reconnect'} />;
  return children(value as Exclude<T, string | null | undefined>);
}

// Pendant un changement de compte, de semaine ou de prénom, ne jamais
// présenter la réponse d’une demande plus ancienne sous la nouvelle sélection.
export function useRemote<T>(key: string, fetcher: () => Promise<T>) {
  const [attempt, retry] = useState(0);
  const [entry, put] = useState<{ key: string; value: T | null }>();
  const request = useRef(fetcher);
  request.current = fetcher;
  const id = JSON.stringify([key, attempt]);
  useEffect(() => {
    let stopped = false;
    request
      .current()
      .then((value) => {
        if (!stopped) put({ key: id, value });
      })
      .catch(() => {
        if (!stopped) put({ key: id, value: null });
      });
    return () => {
      stopped = true;
    };
  }, [id]);
  return { value: entry?.key === id ? entry.value : undefined, again: () => retry((n) => n + 1) };
}

export function PupilSelect({
  pupils,
  pupil,
  select,
  blocked,
}: {
  pupils: AccountOption[];
  pupil: string;
  select: (id: string) => void;
  blocked?: boolean;
}) {
  return (
    <label className="tc-field tc-pupil-select">
      Élève
      <select value={pupil} disabled={blocked} onChange={(e) => select(e.currentTarget.value)}>
        <option value="">{pupil ? 'Revoir la liste' : 'Choisir un élève'}</option>
        {pupils.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function PupilGrid({
  pupils,
  select,
  heading = 'Choisir un élève',
}: {
  pupils: AccountOption[];
  select: (id: string) => void;
  heading?: string;
}) {
  return (
    <section className="tc-pick" aria-label={heading}>
      <h2>{heading}</h2>
      <div className="tc-grid">
        {pupils.map((p) => (
          <button type="button" className="tc-pupil" key={p.id} onClick={() => select(p.id)}>
            <span className="tc-avatar" aria-hidden>
              {p.label.trim().charAt(0).toUpperCase() || <UserRound size={16} />}
            </span>
            <span>{p.label}</span>
            <ChevronRight size={17} aria-hidden />
          </button>
        ))}
      </div>
    </section>
  );
}

export type Choice = { value: string; label: string };
export function Stepper({
  label,
  options,
  value,
  select,
  blocked,
}: {
  label: string;
  options: Choice[];
  value: string;
  select: (value: string) => void;
  blocked?: boolean;
}) {
  const i = options.findIndex((o) => o.value === value);
  const noun = label === 'Semaine' ? 'Semaine' : 'Date';
  return (
    <div className="tc-field tc-step">
      <label htmlFor="tc-select-date">{label}</label>
      <div className="tc-step-inner">
        <button
          type="button"
          aria-label={noun + ' précédente'}
          onClick={() => select(options[i - 1].value)}
          disabled={blocked || i <= 0}
        >
          <ChevronLeft size={20} aria-hidden />
        </button>
        <select
          id="tc-select-date"
          value={value}
          onChange={(e) => select(e.currentTarget.value)}
          disabled={blocked}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label={noun + ' suivante'}
          onClick={() => select(options[i + 1].value)}
          disabled={blocked || i < 0 || i === options.length - 1}
        >
          <ChevronRight size={20} aria-hidden />
        </button>
      </div>
    </div>
  );
}

export function Presentation({
  close,
  children,
  title = 'Vue élève',
}: {
  close: () => void;
  children: ReactNode;
  title?: string;
}) {
  const returnTo = useRef<HTMLElement | null>(
    typeof document !== 'undefined' ? (document.activeElement as HTMLElement) : null
  );
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="tc-overlay">
          <Dialog.Content
            className="tc-stage tc-ui"
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              returnTo.current?.focus({ preventScroll: true });
            }}
          >
            <div className="tc-stage-head">
              <Dialog.Close className="tc-button">
                <X size={18} aria-hidden />
                Fermer
              </Dialog.Close>
              <Dialog.Title className="tc-stage-title">{title}</Dialog.Title>
              <FullscreenToggle />
            </div>
            <Dialog.Description className="sr-only">
              Les essais dans cet aperçu restent sans enregistrement.
            </Dialog.Description>
            {children}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
