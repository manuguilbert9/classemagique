'use client';

import { useContext, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, Check, ChevronLeft, ChevronRight, RotateCcw, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ExerciseFinished, ExerciseProgress, useSecondChance } from '@/components/exercise/exercise-kit';
import { UserContext } from '@/context/user-context';
import lots from '@/lib/objets-trouves.json';
import { cn } from '@/lib/utils';
import { saveHomeworkResult } from '@/services/homework';
import { addScore, type ScoreDetail } from '@/services/scores';

const MEDIA = '/objets-trouves';
const recordingUrl = (clip: string) => `${MEDIA}/audio/${clip}.mp3?v=2`;
const imageUrl = (board: number, objectNumber: number) =>
  `${MEDIA}/images/${board}-${objectNumber}.webp${board === 1 ? '?v=2' : ''}`;
type RoundDetail = ScoreDetail & { status: 'correct' | 'corrected' };

// Reuse the audio element unlocked by the first tap, including between clips on tablets.
function useRecordedMessages() {
  const player = useRef<HTMLAudioElement | null>(null);
  const request = useRef(0);
  const [failedClips, setFailedClips] = useState<string[]>([]);

  function stop() {
    request.current++;
    if (player.current) {
      player.current.onended = null;
      player.current.onerror = null;
      player.current.pause();
    }
  }
  useEffect(() => stop, []);

  function cancel() {
    stop();
    setFailedClips([]);
  }
  function play(...clips: string[]) {
    cancel();
    const id = request.current;
    const audio = player.current ??= new Audio();
    function playAt(index: number) {
      if (id !== request.current || index >= clips.length) return;
      const failed = () => {
        if (id === request.current) setFailedClips(clips.slice(index));
      };
      audio.onended = () => playAt(index + 1);
      audio.onerror = failed;
      audio.src = recordingUrl(clips[index]);
      void audio.play().catch(failed);
    }
    playAt(0);
  }
  return { play, cancel, failedClips };
}

export function ObjetsTrouvesExercise() {
  const { student, isLoading } = useContext(UserContext);
  const params = useSearchParams();
  const homework = params.get('from') === 'devoirs';
  const date = params.get('date');
  const [boardIndex, setBoardIndex] = useState(0);
  const [interactive, setInteractive] = useState(false);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'finished'>('ready');
  const [round, setRound] = useState(0);
  const [details, setDetails] = useState<RoundDetail[]>([]);
  const attempt = useSecondChance();
  const recorded = useRecordedMessages();
  const actionButton = useRef<HTMLButtonElement>(null);
  const submitted = useRef(false);
  const board = lots[boardIndex];
  const message = board.messages[round];
  const total = board.messages.length;
  const solved = Boolean(details[round]);
  const correct = details.filter(detail => detail.status === 'correct').length;
  const completed = details.length === total;
  const clip = (index: number) => `${board.id}-${index + 1}`;

  useEffect(() => { setInteractive(true); }, []);

  // The shared result outbox stores the attempt locally and handles retries.
  useEffect(() => {
    if (!completed || isLoading || !student || submitted.current || (homework && !date)) return;
    submitted.current = true;
    const result = { userId: student.id, score: Math.round(100 * correct / total), details };
    if (homework && date) {
      void saveHomeworkResult({ ...result, date, skillSlug: 'objets-trouves' });
    } else {
      void addScore({ ...result, skill: 'objets-trouves' });
    }
  }, [completed, correct, date, details, homework, isLoading, student, total]);

  function choose(number: number) {
    if (phase !== 'playing' || solved) return;
    const answer = `Objet ${number}`;
    if (number !== message.answer) {
      attempt.registerError(answer);
      recorded.play('reessaie', clip(round));
      return;
    }
    setDetails([...details, {
      question: `Planche ${board.id} · ${board.name} · ${message.owner} — ${message.text}`,
      correctAnswer: answer, userAnswer: answer, status: attempt.resultOnSuccess(),
      ...attempt.getAttemptMetadata(answer, false),
    }]);
    recorded.play('bravo', 'suivant');
    actionButton.current?.focus({ preventScroll: true });
  }

  function listenOrContinue() {
    if (phase === 'ready') {
      setPhase('playing');
      recorded.play('consigne', clip(0));
    } else if (!solved) {
      recorded.play(clip(round));
    } else if (completed) {
      setPhase('finished');
      recorded.play('termine');
    } else {
      attempt.reset();
      setRound(round + 1);
      recorded.play(clip(round + 1));
    }
  }

  function restart() {
    recorded.cancel();
    setPhase('ready');
    setRound(0);
    setDetails([]);
    attempt.reset();
    submitted.current = false;
  }

  const audioRetry = recorded.failedClips.length > 0 && (
    <div role="alert" className="flex flex-wrap items-center justify-center gap-2">
      <span>Le son n’a pas pu démarrer.</span>
      <Button variant="outline" onClick={() => recorded.play(...recorded.failedClips)}>
        <Volume2 className="mr-2 h-5 w-5" /> Réessayer le son
      </Button>
    </div>
  );

  if (phase === 'finished') return (
    <ExerciseFinished correct={correct} corrected={total - correct} total={total}
      canRestart={!homework} onRestart={restart}
      returnHref={homework ? '/devoirs' : '/en-classe'}
      returnLabel={homework ? 'Retour aux devoirs' : 'Retour en classe'}>
      {audioRetry}
      {homework && !date && <p role="alert">Enregistrement impossible. Ouvre cet exercice depuis le devoir daté.</p>}
    </ExerciseFinished>
  );

  const actionLabel = phase === 'ready' ? 'Écouter et jouer'
    : !solved ? 'Réécouter le message' : completed ? 'Voir mon bilan' : 'Objet suivant';

  return (
    <fieldset disabled={!interactive} aria-label="Retrouver les objets" className="min-w-0 space-y-4 rounded-2xl bg-card p-3 sm:p-6">
      {phase === 'ready' ? (
        <div className="mx-auto max-w-md">
          <label htmlFor="objets-planche" className="mb-1 block text-center text-sm font-semibold text-muted-foreground">
            Choisir une planche
          </label>
          <div className="flex items-center gap-2">
            <Button size="icon" variant="outline" aria-label="Planche précédente" disabled={boardIndex === 0}
              onClick={() => setBoardIndex(boardIndex - 1)} className="h-12 w-12 shrink-0">
              <ChevronLeft />
            </Button>
            <select id="objets-planche" value={boardIndex} onChange={event => setBoardIndex(Number(event.target.value))}
              className="h-12 min-w-0 flex-1 rounded-xl border bg-background px-2 text-center text-lg font-bold">
              {lots.map((lot, index) => <option key={lot.id} value={index}>{lot.id} · {lot.name}</option>)}
            </select>
            <Button size="icon" variant="outline" aria-label="Planche suivante" disabled={boardIndex === lots.length - 1}
              onClick={() => setBoardIndex(boardIndex + 1)} className="h-12 w-12 shrink-0">
              <ChevronRight />
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-exercise text-xl sm:text-2xl">{board.name}</h2>
          <ExerciseProgress current={round} total={total} results={details.map(detail => detail.status)} />
        </div>
      )}
      <div className="flex flex-col items-center gap-2 text-center">
        <Button ref={actionButton} onClick={listenOrContinue} size="lg"
          className="h-auto min-h-14 rounded-2xl bg-cyan-800 px-6 py-3 text-lg text-white hover:bg-cyan-900 sm:text-xl">
          {solved ? <ArrowRight className="mr-3 h-7 w-7" /> : <Volume2 className="mr-3 h-7 w-7" />}
          {actionLabel}
        </Button>
        <p role="status" className="font-medium">
          {phase === 'ready' ? 'Écoute les indices, puis touche le bon objet.'
            : solved ? 'Tu as retrouvé l’objet !'
            : attempt.hasFailed ? 'Écoute encore et essaie un autre objet.'
            : `Écoute le message de ${message.owner}.`}
        </p>
        {audioRetry}
      </div>
      <div role="group" aria-label={`Les huit objets de la planche ${board.id}`}
        className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {Array.from({ length: total }, (_, index) => {
          const number = index + 1;
          const found = solved && number === message.answer;
          const missed = attempt.wrongAnswers.includes(`Objet ${number}`);
          const description = board.messages.find(entry => entry.answer === number)!.text;
          return (
            <button key={number} type="button" disabled={phase === 'ready' || solved || missed}
              aria-label={`Objet ${number}. ${description}`} onClick={() => choose(number)}
              className={cn('relative overflow-hidden rounded-xl border-2 border-border bg-white p-1 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary',
                'enabled:hover:border-primary enabled:active:scale-[0.98]',
                found && 'border-emerald-600 ring-2 ring-emerald-600',
                missed && 'border-amber-500 opacity-60')}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageUrl(board.id, number)} alt="" width={480} height={344}
                draggable={false} className="block h-auto w-full" />
              <span className="absolute bottom-1 left-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-white/95 px-1 text-sm font-bold text-slate-700">
                {number}
              </span>
              {(found || missed) && (
                <span className={cn('absolute right-1 top-1 rounded-full p-1.5 text-white', found ? 'bg-emerald-700' : 'bg-amber-700')}>
                  {found ? <Check className="h-5 w-5" /> : <RotateCcw className="h-5 w-5" />}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
