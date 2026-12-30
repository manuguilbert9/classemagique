'use client';
import { useState, useContext, useEffect, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, KeyRound, Loader2 } from 'lucide-react';
import { usePeriod } from '@/context/period-context';
import { UserContext } from '@/context/user-context';
import { openTeacherSpace } from '@/services/teacher-space';
import { Brand, Busy } from '@/components/teacher/space/common';
import '@/components/teacher/space/space.css';

export default function TeacherLoginPage() {
  const router = useRouter();
  const period = usePeriod();
  const { student, setStudent, isLoading } = useContext(UserContext);
  const [code, setCode] = useState('');
  const [message, warn] = useState('');
  const [busy, wait] = useState(false);
  const teacher = !!student && period === null;
  useEffect(() => {
    if (teacher && !isLoading) router.replace('/teacher/dashboard');
  }, [isLoading, teacher, router]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || teacher) return;
    wait(true);
    warn('');
    try {
      const account = await openTeacherSpace(code);
      if (typeof account === 'string') {
        warn(
          account === 'invalid'
            ? 'Vérifie le code du compte M. Manu.'
            : 'Connexion indisponible. Réessaie dans un instant.'
        );
        setCode('');
        return;
      }
      setStudent({ ...account, code: '' });
      setCode('');
      // Revalider aussi si le compte local est resté le même après expiration.
      window.location.replace('/teacher/dashboard');
    } catch {
      warn('La connexion a été interrompue. Réessaie.');
    } finally {
      wait(false);
    }
  }
  return (
    <main className="tc-ui tc-login">
      <div className="tc-login-wrap">
        <Brand />
        {isLoading || period === undefined || teacher ? (
          <Busy label="Ouverture de ton espace…" />
        ) : (
          <form onSubmit={submit} className="tc-surface">
            <h1>Espace enseignant</h1>
            <p>Utilise le même code que sur l’accueil de la classe.</p>
            <label className="tc-field" htmlFor="teacher-code">
              Code de M. Manu
            </label>
            <div className="tc-code">
              <KeyRound size={20} aria-hidden />
              <input
                id="teacher-code"
                type="password"
                value={code}
                autoComplete="current-password"
                inputMode="numeric"
                pattern="[0-9]{4}"
                required
                maxLength={4}
                placeholder="4 chiffres"
                aria-describedby={message ? 'teacher-error' : undefined}
                aria-invalid={!!message}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, ''));
                  warn('');
                }}
              />
            </div>
            {message && (
              <p role="alert" className="tc-invalid" id="teacher-error">
                {message}
              </p>
            )}
            <button
              className="tc-button tc-primary"
              type="submit"
              disabled={busy || code.length !== 4}
            >
              {busy ? (
                <Loader2 size={20} className="animate-spin" aria-hidden />
              ) : (
                <ArrowRight size={20} aria-hidden />
              )}
              {busy ? 'Connexion…' : 'Ouvrir mon espace'}
            </button>
          </form>
        )}
        <Link href="/" className="tc-back">
          <ArrowLeft size={18} aria-hidden />
          Accueil de la classe
        </Link>
      </div>
    </main>
  );
}
