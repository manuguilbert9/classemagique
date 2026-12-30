

'use client';

import type { Skill, SkillLevel } from '@/lib/skills';
import { useState, useMemo, useEffect, useContext, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '../components/ui/button';
import { cn } from '@/lib/utils';
import { Check, Heart, Sparkles, Star, ThumbsUp, X, RefreshCw, Trash2, ArrowRight, Volume2, Keyboard, Gem } from 'lucide-react';
import { AnalogClock } from '@/components/analog-clock';
import { type Question, type AllSettings, type CalculationSettings as CalcSettings, type CurrencySettings as CurrSettings, type TimeSettings as TimeSettingsType, type CountSettings as CountSettingsType, type NumberLevelSettings, type PasseComposeSettings as PasseComposeSettingsType } from '@/lib/questions';
import { getExerciseQuestions } from '@/lib/tablet/series';
import {
  DELAI_NOUVEL_ESSAI,
  AnswerFeedback,
  HINT_CLASSES,
  useSecondChance,
  type FeedbackStatus,
} from '@/components/exercise/exercise-kit';
import { usePeriod } from '@/context/period-context';
import { periodChange, priceLabel } from '@/lib/p3-practice';
import { currency as currencyData, formatCurrency as standardCurrency } from '@/lib/currency';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { ScoreTube } from '@/components/score-tube';
import { CalculationSettings } from '@/components/calculation-settings';
import { CurrencySettings } from '@/components/currency-settings';
import { ChangeMakingSettings } from '@/components/change-making-settings';
import { TimeSettings } from '@/components/time-settings';
import { CountSettings } from '@/components/count-settings';
import { PasseComposeSettings } from '@/components/passe-compose-settings';
import { PriceTag } from '@/components/price-tag';
import { InteractiveClock } from '@/components/interactive-clock';
import { UserContext } from '@/context/user-context';
import { addScore, getScoresForUser, Score, type ScoreDetail, saveHomeworkResult } from '@/services/scores';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Label } from './ui/label';
import { VirtualKeyboard } from './virtual-keyboard';
import { useToast } from '@/hooks/use-toast';
import { Input } from './ui/input';


const motivationalMessages = [
  "Excellent travail !", "Bravo !", "Incroyable !", "Continue comme ça !", "Fantastique !", "Bien joué !"
];
const icons = [
  <Star key="star" className="h-8 w-8 text-yellow-400" />,
  <ThumbsUp key="thumbsup" className="h-8 w-8 text-blue-500" />,
  <Heart key="heart" className="h-8 w-8 text-red-500" />,
  <Sparkles key="sparkles" className="h-8 w-8 text-amber-500" />,
];



interface ExerciseWorkspaceProps {
  skill: Skill;
  isTableauMode?: boolean;
}

export function ExerciseWorkspace({ skill, isTableauMode = false }: ExerciseWorkspaceProps) {
  const { student, isLoading: isUserLoading } = useContext(UserContext);
  const selection = usePeriod();
  const change = !isTableauMode && skill.slug === 'change-making' && selection?.change;
  const formatCurrency = change ? priceLabel : standardCurrency;
  const searchParams = useSearchParams();
  const isHomework = searchParams.get('from') === 'devoirs';
  const homeworkDate = searchParams.get('date');
  const { toast } = useToast();

  // Tout le contenu passe par le stock partagé : le premier élève de la journée
  // génère, les suivants reçoivent exactement le même contenu.
  const fetchQuestions = useCallback(
    (settings?: AllSettings) =>
      getExerciseQuestions(skill.slug, 10, { settings, studentId: student?.id ?? null }),
    [skill.slug, student?.id]
  );

  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [correctAnswers, setCorrectAnswers] = useState(0);
  const [sessionDetails, setSessionDetails] = useState<ScoreDetail[]>([]);
  const [feedback, setFeedback] = useState<FeedbackStatus>(null);
  const [showConfetti, setShowConfetti] = useState(false);
  const [motivationalMessage, setMotivationalMessage] = useState('');
  const [isFinished, setIsFinished] = useState(false);
  const [hasBeenSaved, setHasBeenSaved] = useState(false);

  const [scoreHistory, setScoreHistory] = useState<Score[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [calculationSettings, setCalculationSettings] = useState<CalcSettings | null>(null);
  const [currencySettings, setCurrencySettings] = useState<CurrSettings | null>(null);
  const [timeSettings, setTimeSettings] = useState<TimeSettingsType | null>(null);
  const [countSettings, setCountSettings] = useState<CountSettingsType | null>(null);
  const [numberLevelSettings, setNumberLevelSettings] = useState<NumberLevelSettings | null>(null);
  const [passeComposeSettings, setPasseComposeSettings] = useState<PasseComposeSettingsType | null>(null);
  const [isReadyToStart, setIsReadyToStart] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  
  // State for compose-sum
  const [composedAmount, setComposedAmount] = useState(0);
  const [selectedCoins, setSelectedCoins] = useState<{ src: string; alt: string; value: number }[]>([]);

  // State for select-multiple
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  
  // State for count
  const [selectedCountIndices, setSelectedCountIndices] = useState<number[]>([]);
  
  // State for keyboard-count
  const [userKeyboardInput, setUserKeyboardInput] = useState('');

  // State for passe-compose QCM hover preview
  const [hoveredOption, setHoveredOption] = useState<string | null>(null);

  // State for written-to-audio-qcm: l'élève doit pouvoir écouter chaque
  // proposition autant de fois qu'il veut avant de valider son choix.
  const [selectedAudioOption, setSelectedAudioOption] = useState<string | null>(null);

  // Le droit à l'erreur : l'élève rejoue sa réponse jusqu'à trouver, et seule
  // la première tentative compte pour le score.
  const secondChance = useSecondChance();


  useEffect(() => {
    async function loadNonConfigurableQuestions() {
        if (change) {
            setQuestions(periodChange(change, currencyData));
            setIsReadyToStart(true);
            return;
        }
        if (!['calculation', 'currency', 'change-making', 'time', 'denombrement', 'lire-les-nombres', 'mental-calculation', 'keyboard-count', 'passe-compose'].includes(skill.slug)) {
            const generatedQuestions = await fetchQuestions();
            setQuestions(generatedQuestions);
            setIsReadyToStart(true);
        } else if(skill.slug === 'mental-calculation' || skill.slug === 'keyboard-count') {
             // These depend on student level but don't have a settings screen
             if (student && student.levels) {
                const level = student.levels[skill.slug] || 'B';
                startNumberLevelExercise({ level });
            } else if (!isUserLoading) {
                // Fallback for non-logged-in user
                startNumberLevelExercise({ level: 'B' });
            }
        } else if (skill.slug === 'currency') {
            if (student?.levels?.[skill.slug]) {
                const level = student.levels[skill.slug];
                const difficulty = level.charCodeAt(0) - 'A'.charCodeAt(0);
                startCurrencyExercise({ difficulty });
            }
            // If no level, the settings component will be shown
        } else if (skill.slug === 'time') {
            if (student?.levels?.[skill.slug]) {
                const level = student.levels[skill.slug];
                const difficulty = level.charCodeAt(0) - 'A'.charCodeAt(0);
                startTimeExercise({ difficulty, showMinuteCircle: difficulty < 3, matchColors: difficulty === 0, coloredHands: difficulty < 2 });
            }
            // If no level, the settings component will be shown
        }
    }
    if (!isUserLoading) {
        loadNonConfigurableQuestions();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skill.slug, isUserLoading, student, change]);
  
  const startCalculationExercise = async (settings: CalcSettings) => {
    setCalculationSettings(settings);
    const generatedQuestions = await fetchQuestions({ calculation: settings });
    setQuestions(generatedQuestions);
    setIsReadyToStart(true);
  };
  
  const startCurrencyExercise = async (settings: CurrSettings) => {
    setCurrencySettings(settings);
    const generatedQuestions = await fetchQuestions({ currency: settings });
    setQuestions(generatedQuestions);
    setIsReadyToStart(true);
  };

  const startTimeExercise = async (settings: TimeSettingsType) => {
    setTimeSettings(settings);
    const generatedQuestions = await fetchQuestions({ time: settings });
    setQuestions(generatedQuestions);
    setIsReadyToStart(true);
  }

  const startPasseComposeExercise = async (settings: PasseComposeSettingsType) => {
    setIsGenerating(true);
    setPasseComposeSettings(settings);
    const level = student?.levels?.[skill.slug] ?? 'B';
    setNumberLevelSettings({ level });
    try {
      const generatedQuestions = await fetchQuestions({ passeCompose: settings, numberLevel: { level } });
      setQuestions(generatedQuestions);
      setIsReadyToStart(true);
    } catch (error) {
      toast({ variant: 'destructive', title: 'Choisis une autre combinaison', description: error instanceof Error ? error.message : 'Les phrases ne sont pas disponibles. Tu peux réessayer.' });
    } finally {
      setIsGenerating(false);
    }
  };

  const startCountExercise = async (settings: CountSettingsType) => {
    setCountSettings(settings);
    const generatedQuestions = await fetchQuestions({ count: settings });
    setQuestions(generatedQuestions);
    setIsReadyToStart(true);
  }

  const startNumberLevelExercise = async (settings: NumberLevelSettings) => {
    setNumberLevelSettings(settings);
    const generatedQuestions = await fetchQuestions({ numberLevel: settings });
    setQuestions(generatedQuestions);
    setIsReadyToStart(true);
  }

  // Trouvée du premier coup ou après correction : dans les deux cas, l'écran
  // se met au vert. Seul le score fait la différence.
  const estReussi = feedback === 'correct' || feedback === 'corrected';

  const exerciseData = useMemo(() => {
    if (questions.length === 0) return null;
    return questions[currentQuestionIndex];
  }, [currentQuestionIndex, questions]);
  
  const handleSpeak = useCallback((text: string) => {
    if (!text || !('speechSynthesis' in window)) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'fr-FR';
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }, []);

  // Automatically speak the question if textToSpeak is available
  useEffect(() => {
    if (exerciseData?.textToSpeak) {
      setTimeout(() => handleSpeak(exerciseData.textToSpeak!), 300);
    }
  }, [exerciseData, handleSpeak]);

  const resetInteractiveStates = () => {
    setComposedAmount(0);
    setSelectedCoins([]);
    setSelectedIndices([]);
    setSelectedCountIndices([]);
    setUserKeyboardInput('');
    setFeedback(null);
    setHoveredOption(null);
    setSelectedAudioOption(null);
    secondChance.reset();
  }

  const handleNextQuestion = () => {
    setShowConfetti(false);
    secondChance.reset();
    resetInteractiveStates();
    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex(prev => prev + 1);
    } else {
      if (isTableauMode) {
        restartExercise();
      } else {
        setIsFinished(true);
      }
    }
  };
  
  const processCorrectAnswer = (answer?: string) => {
      // Trouvée du premier coup, la question rapporte son point ; trouvée après
      // une erreur, elle ne rapporte rien mais on félicite quand même l'élève
      // de s'être corrigé.
      const issue = secondChance.resultOnSuccess();
      const expected = exerciseData?.answer ?? String(exerciseData?.targetAmount ?? exerciseData?.correctValue ?? '');
      const response = answer ?? expected;
      setSessionDetails(previous => [...previous, { question: exerciseData?.question ?? '', userAnswer: response, correctAnswer: expected, status: issue, ...secondChance.getAttemptMetadata(response) }]);
      if (issue === 'correct') {
        setCorrectAnswers(prev => prev + 1);
        setMotivationalMessage(motivationalMessages[Math.floor(Math.random() * motivationalMessages.length)]);
        setShowConfetti(true);
      }
      setFeedback(issue);
      setTimeout(handleNextQuestion, 2500);
  }

  /**
   * Une erreur ne fait plus passer à la question suivante : on rend la main à
   * l'élève pour qu'il trouve, et écrive, la bonne réponse.
   */
  const processIncorrectAnswer = (wrongOption?: string) => {
    secondChance.registerError(wrongOption);
    setFeedback('retry');
    setTimeout(() => {
      setFeedback(null);
      // On fait table rase de la saisie fausse : l'élève doit écrire
      // lui-même la bonne réponse, c'est tout l'intérêt du second essai.
      setUserKeyboardInput('');
      setSelectedIndices([]);
      setSelectedCountIndices([]);
      setSelectedAudioOption(null);
    }, DELAI_NOUVEL_ESSAI);
  }

  const handleQcmAnswer = (option: string) => {
    if (!exerciseData || feedback || !exerciseData.answer) return;

    let isCorrect = option === exerciseData.answer;

     if (skill.slug === 'currency' && exerciseData.type === 'qcm') {
        const userAnswerNum = parseFloat(option.replace(/[^0-9,-]+/g, "").replace(',', '.'));
        const correctAnswerNum = parseFloat(exerciseData.answer.replace(/[^0-9,-]+/g, "").replace(',', '.'));
        isCorrect = userAnswerNum === correctAnswerNum;
    }


    if (isCorrect) {
      processCorrectAnswer();
    } else {
      processIncorrectAnswer(option);
    }
  };

  // Sur written-to-audio-qcm, un clic ne fait qu'écouter la proposition et la
  // surligner : l'élève peut réécouter chaque bouton autant de fois qu'il veut
  // avant de valider, la réponse n'est envoyée qu'au clic sur "Valider".
  const handleWrittenAudioPreview = (opt: { text: string; audio: string }) => {
    if (feedback) return;
    setSelectedAudioOption(opt.text);
    handleSpeak(opt.audio);
  };

  const handleWrittenAudioSubmit = () => {
    if (!selectedAudioOption) return;
    handleQcmAnswer(selectedAudioOption);
  };

  const handleComposeSumSubmit = () => {
    if (!exerciseData || feedback || typeof exerciseData.targetAmount === 'undefined') return;
    
    // Use a small epsilon for float comparison
    if (Math.abs(composedAmount - exerciseData.targetAmount) < 0.001) {
      processCorrectAnswer();
    } else {
      processIncorrectAnswer(String(composedAmount));
    }
  }

  const handleSelectMultipleSubmit = () => {
    if (!exerciseData || feedback || !exerciseData.items || typeof exerciseData.correctValue === 'undefined') return;
    
    // Find all indices of correct items
    const correctIndices = exerciseData.items.reduce((acc: number[], item, index) => {
        if (item.value === exerciseData.correctValue) {
            acc.push(index);
        }
        return acc;
    }, []);

    // Check if the selected indices match the correct indices perfectly
    const isCorrect = selectedIndices.length === correctIndices.length && 
                      selectedIndices.every(index => correctIndices.includes(index)) &&
                      correctIndices.every(index => selectedIndices.includes(index));

    if (isCorrect) {
        processCorrectAnswer();
    } else {
        processIncorrectAnswer();
    }
  }

  const handleSetTimeSubmit = (h: number, m: number) => {
    if (!exerciseData || feedback) return;
    const { hour, minute } = exerciseData;

    if (h === hour && m === minute) {
      processCorrectAnswer();
    } else {
      processIncorrectAnswer();
    }
  }
  
  const handleToggleCountItem = (index: number) => {
    setSelectedCountIndices(prev => {
        // If already selected, don't allow deselection
        if (prev.includes(index)) {
            return prev;
        }

        // Only allow selecting the next item in sequence (left to right)
        if (prev.length === index) {
            return [...prev, index];
        }

        // Invalid selection - not the next in sequence
        return prev;
    });
  };
  
  const handleKeyboardCountKeystroke = useCallback((key: string) => {
      if(feedback) return;

      let newAnswer = userKeyboardInput;
       if (key === 'Backspace' || key === '⌫') {
            newAnswer = newAnswer.slice(0, -1);
       } else if (/^\d$/.test(key) && newAnswer.length < 2) {
           newAnswer += key;
       }
       setUserKeyboardInput(newAnswer);

       if (newAnswer.length > 0 && newAnswer === exerciseData?.answer) {
            if (newAnswer === exerciseData.answer) {
                processCorrectAnswer();
            } else {
                processIncorrectAnswer();
            }
       }
  }, [feedback, userKeyboardInput, exerciseData, processCorrectAnswer, processIncorrectAnswer]);


  const handleAddToSum = (item: { name: string; value: number; image: string; hint?: string }) => {
    setComposedAmount(prev => parseFloat((prev + item.value).toFixed(2)));
    setSelectedCoins(prev => [...prev, {src: item.image, alt: item.name, value: item.value}].sort((a,b) => b.value - a.value));
  }
  
  const handleToggleSelectItem = (index: number) => {
    setSelectedIndices(prev =>
        prev.includes(index)
            ? prev.filter(i => i !== index)
            : [...prev, index]
    );
  };

  useEffect(() => {
    const saveScoreAndFetchHistory = async () => {
      if (isFinished && student && !hasBeenSaved && !isTableauMode) {
        setHasBeenSaved(true); // Prevent re-saving
        setIsLoadingHistory(true);
        
        const newScoreValue = (correctAnswers / questions.length) * 100;
        
        const scoreData: Omit<Score, 'id' | 'createdAt'> = {
            userId: student.id,
            skill: skill.slug,
            score: newScoreValue,
            details: sessionDetails,
        };

        if (skill.slug === 'calculation' && calculationSettings) {
            scoreData.calculationSettings = calculationSettings;
        }
        if (skill.slug === 'currency' && currencySettings) {
            scoreData.currencySettings = currencySettings;
        }
        if (skill.slug === 'time' && timeSettings) {
            scoreData.timeSettings = timeSettings;
        }
        if (skill.slug === 'denombrement' && countSettings) {
            scoreData.countSettings = countSettings;
        }
        if ((skill.slug === 'lire-les-nombres' || skill.slug === 'mental-calculation' || skill.slug === 'keyboard-count' || skill.slug === 'passe-compose') && numberLevelSettings) {
            scoreData.numberLevelSettings = numberLevelSettings;
        }

        let result;
        if (isHomework && homeworkDate) {
          result = await saveHomeworkResult({ userId: student.id, date: homeworkDate, skillSlug: skill.slug, score: newScoreValue, details: scoreData.details, numberLevelSettings: scoreData.numberLevelSettings, currencySettings: scoreData.currencySettings, timeSettings: scoreData.timeSettings, countSettings: scoreData.countSettings });
        } else {
          result = await addScore(scoreData);
        }

        if (result.success && result.nuggetsEarned && result.nuggetsEarned > 0) {
            toast({
                title: `+${result.nuggetsEarned} pépite${result.nuggetsEarned > 1 ? 's' : ''} !`,
                description: "Bravo pour tes efforts !",
                className: "bg-amber-100 border-amber-300 text-amber-800",
                icon: <Gem className="h-6 w-6 text-amber-500" />,
            });
        }

        try {
          if (!navigator.onLine) return;
          const userSkillHistory = await getScoresForUser(student.id, skill.slug);
          setScoreHistory(userSkillHistory);
        } catch (e) {
          console.error("Error fetching scores: ", e);
        } finally {
            setIsLoadingHistory(false);
        }
      }
    };
    
    saveScoreAndFetchHistory();
  }, [isFinished, student, skill.slug, hasBeenSaved, correctAnswers, calculationSettings, currencySettings, timeSettings, countSettings, numberLevelSettings, sessionDetails, isTableauMode, isHomework, homeworkDate, toast]);
  
  const restartExercise = async () => {
    setQuestions([]);
    setCurrentQuestionIndex(0);
    setCorrectAnswers(0);
    setSessionDetails([]);
    setFeedback(null);
    setIsFinished(false);
    setShowConfetti(false);
    setScoreHistory([]);
    setIsLoadingHistory(true);
    setHasBeenSaved(false);
    setIsReadyToStart(false);
    setCalculationSettings(null);
    setCurrencySettings(null);
    setTimeSettings(null);
    setCountSettings(null);
    setNumberLevelSettings(null);
    setPasseComposeSettings(null);
    resetInteractiveStates();

    if (change) {
      setQuestions(periodChange(change, currencyData));
      setIsReadyToStart(true);
      return;
    }
    if (!['calculation', 'currency', 'change-making', 'time', 'denombrement', 'lire-les-nombres', 'mental-calculation', 'keyboard-count', 'passe-compose'].includes(skill.slug)) {
      const newQuestions = await fetchQuestions();
      setQuestions(newQuestions);
      setIsReadyToStart(true);
    } else if (skill.slug === 'mental-calculation' || skill.slug === 'keyboard-count' || skill.slug === 'passe-compose') {
       if (student && student.levels) {
          const level = student.levels[skill.slug] || 'B';
          startNumberLevelExercise({ level });
      } else {
          startNumberLevelExercise({ level: 'B' });
      }
    } else if (skill.slug === 'currency') {
      // For currency, we want to show the settings screen again
      // unless the student has a pre-set level.
       if (student?.levels?.[skill.slug]) {
            const level = student.levels[skill.slug];
            const difficulty = level.charCodeAt(0) - 'A'.charCodeAt(0);
            startCurrencyExercise({ difficulty });
        }
    } else if (skill.slug === 'time') {
       if (student?.levels?.[skill.slug]) {
            const level = student.levels[skill.slug];
            const difficulty = level.charCodeAt(0) - 'A'.charCodeAt(0);
            startTimeExercise({ difficulty, showMinuteCircle: difficulty < 3, matchColors: difficulty === 0, coloredHands: difficulty < 2 });
        }
    }
  };

  const hasConfigurableSettings = useMemo(() => 
    ['calculation', 'currency', 'change-making', 'time', 'denombrement', 'lire-les-nombres', 'passe-compose'].includes(skill.slug),
  [skill.slug]);

  if (!change && !isReadyToStart && hasConfigurableSettings) {
      if (skill.slug === 'calculation') return <CalculationSettings onStart={startCalculationExercise} />;
      if (skill.slug === 'currency') return <CurrencySettings onStart={startCurrencyExercise} />;
      if (skill.slug === 'passe-compose') return <PasseComposeSettings onStart={startPasseComposeExercise} isLoading={isGenerating} />;
      if (skill.slug === 'change-making') return <ChangeMakingSettings onStart={startNumberLevelExercise} />;
      if (skill.slug === 'time') {
          const initialDifficulty = student?.levels?.[skill.slug]
              ? student.levels[skill.slug].charCodeAt(0) - 'A'.charCodeAt(0)
              : 0;
          return <TimeSettings onStart={startTimeExercise} initialDifficulty={initialDifficulty} />;
      }
      if (skill.slug === 'denombrement') return <CountSettings onStart={startCountExercise} />;
      if (skill.slug === 'lire-les-nombres') return (
          <Card className="w-full max-w-2xl mx-auto shadow-2xl">
            <CardHeader>
              <CardTitle className="font-headline text-3xl text-center">Choisis ton niveau</CardTitle>
              <CardDescription className="text-center text-lg">Sélectionne un niveau de difficulté pour commencer</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-4">
               <Label htmlFor="level-select" className="text-lg font-semibold">Niveau de difficulté</Label>
               <Select onValueChange={(level) => startNumberLevelExercise({level: level as SkillLevel})}>
                  <SelectTrigger id="level-select" className="w-80 text-base">
                    <SelectValue placeholder="Choisir un niveau..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="A">Niveau A (1 à 10)</SelectItem>
                    <SelectItem value="A+">Niveau A+ (10 à 20)</SelectItem>
                    <SelectItem value="A++">Niveau A++ (10 à 30)</SelectItem>
                    <SelectItem value="B">Niveau B (11 à 1 000)</SelectItem>
                    <SelectItem value="C">Niveau C (69 à 100 000)</SelectItem>
                    <SelectItem value="D">Niveau D (1 001 à 1 000 000)</SelectItem>
                  </SelectContent>
                </Select>
            </CardContent>
          </Card>
      );
  }

  if (questions.length === 0) {
       return (
            <Card className="w-full shadow-2xl p-8 text-center">
                Chargement de l'exercice...
            </Card>
        );
  }


  if (isFinished && !isTableauMode) {
    const score = (correctAnswers / questions.length) * 100;
    return (
      <Card className="w-full shadow-2xl text-center p-4 sm:p-8">
        <CardHeader>
          <CardTitle className="text-4xl font-headline mb-4">Exercice terminé !</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <p className="text-2xl">
            Tu as obtenu <span className="font-bold text-primary">{correctAnswers}</span> bonnes réponses sur <span className="font-bold">{questions.length}</span>.
          </p>
          
          <ScoreTube score={score} />
         
          {isLoadingHistory && (
            <div className="space-y-4 mt-6">
              <Skeleton className="h-8 w-1/3 mx-auto" />
              <Skeleton className="h-48 w-full" />
            </div>
          )}

          <Button onClick={restartExercise} variant="outline" size="lg" className="mt-4">
            <RefreshCw className="mr-2" />
            Recommencer un autre exercice
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!exerciseData) {
    return <Card className="w-full shadow-2xl p-8 text-center">Chargement des questions...</Card>;
  }

  const renderCount = () => {
    const maxNumber = exerciseData.countSettings?.maxNumber || 10;
    const nextIndex = selectedCountIndices.length;

    return (
      <>
        <div className="flex flex-wrap items-center justify-center gap-2 text-5xl">
          {Array.from({ length: exerciseData.countNumber! }).map((_, index) => {
            const isSelected = selectedCountIndices.includes(index);
            const isNext = index === nextIndex;
            const isPast = index < nextIndex;

            return (
              <button
                key={index}
                onClick={() => handleToggleCountItem(index)}
                disabled={!!feedback}
                className={cn(
                  "transition-all rounded-full p-1 relative",
                  isSelected && "ring-4 ring-green-500 opacity-50",
                  isNext && !feedback && "ring-4 ring-blue-400 animate-pulse cursor-pointer",
                  isPast && !isSelected && "opacity-30 cursor-not-allowed",
                  !isNext && !isSelected && !isPast && "opacity-30 cursor-not-allowed"
                )}
                aria-label={`Objet ${index + 1}`}
              >
                {exerciseData.countEmoji}
                {isSelected && (
                  <span className="absolute -top-1 -right-1 bg-green-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center font-bold">
                    {selectedCountIndices.indexOf(index) + 1}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-4 w-full max-w-lg pt-6">
          {Array.from({ length: maxNumber }, (_, i) => i + 1).map((num) => (
            <Button
              key={num}
              variant="outline"
              onClick={() => handleQcmAnswer(String(num))}
              className={cn(
                "text-3xl h-20 p-4 justify-center font-numbers",
                estReussi && String(num) === exerciseData.answer && 'bg-green-500/80 text-white border-green-600 scale-105',
                feedback === 'retry' && String(num) === secondChance.wrongAnswers[secondChance.wrongAnswers.length - 1] && 'bg-red-500/80 text-white border-red-600 animate-shake',
                secondChance.wrongAnswers.includes(String(num)) && !feedback && 'opacity-40',
                secondChance.showHint && !feedback && String(num) === exerciseData.answer && HINT_CLASSES
              )}
              disabled={!!feedback}
            >
              {num}
            </Button>
          ))}
        </div>
      </>
    );
  };

  const renderKeyboardCount = () => (
     <div className="flex flex-col items-center justify-center space-y-6">
        <div className="flex flex-wrap items-center justify-center gap-2 text-5xl">
            {Array.from({ length: exerciseData.countNumber! }).map((_, index) => (
                <span key={index}>{exerciseData.countEmoji}</span>
            ))}
        </div>
         <div className={cn("relative w-48 h-24 border-2 rounded-lg flex items-center justify-center",
            estReussi && 'border-green-500',
            feedback === 'retry' && 'border-red-500 animate-shake'
         )}>
            <span className="font-bold text-6xl">{userKeyboardInput}</span>
             {estReussi && <Check className="absolute right-2 top-2 h-6 w-6 text-green-500"/>}
             {feedback === 'retry' && <X className="absolute right-2 top-2 h-6 w-6 text-red-500"/>}
             {!feedback && <span className="absolute bottom-2 text-muted-foreground text-xs">Tape ta réponse</span>}
             {secondChance.showHint && <span className="absolute bottom-2 text-xs font-bold text-amber-600">Réponse : {exerciseData.answer}</span>}
         </div>
        <VirtualKeyboard onKeyPress={handleKeyboardCountKeystroke} numericOnly />
    </div>
  );

  const handleTextInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (feedback) return;
    setUserKeyboardInput(e.target.value);
  };

  const handleTextInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (feedback) return;

    if (userKeyboardInput.trim().toLowerCase() === exerciseData?.answer?.trim().toLowerCase()) {
        processCorrectAnswer();
    } else {
        processIncorrectAnswer();
    }
  };

  const renderTextInput = () => (
    <form onSubmit={handleTextInputSubmit} className="flex flex-col items-center justify-center space-y-6 w-full max-w-md mx-auto">
        {exerciseData.verbHint && (
          <div className="text-lg font-semibold text-muted-foreground">
            Verbe : <span className="text-primary font-bold">{exerciseData.verbHint}</span>
          </div>
        )}
        <div className="relative w-full">
            <Input
                autoFocus
                value={userKeyboardInput}
                onChange={handleTextInputChange}
                disabled={!!feedback}
                className={cn(
                    "text-center text-2xl h-16",
                    estReussi && 'border-green-500 bg-green-50 text-green-900',
                    feedback === 'retry' && 'border-red-500 bg-red-50 text-red-900 animate-shake'
                )}
                placeholder="Tape ta réponse ici"
            />
            {estReussi && <Check className="absolute right-4 top-1/2 -translate-y-1/2 h-6 w-6 text-green-500"/>}
            {feedback === 'retry' && <X className="absolute right-4 top-1/2 -translate-y-1/2 h-6 w-6 text-red-500"/>}
        </div>
        {/* Après deux essais infructueux, on montre le modèle : l'élève doit
            quand même le recopier lui-même pour valider. */}
        {secondChance.showHint && !estReussi && (
            <div className="rounded-[16px] border-2 border-dashed border-amber-300 bg-amber-50 px-4 py-2 text-lg font-bold text-amber-700">
                Réponse : {exerciseData.answer}
            </div>
        )}
        <Button
            type="submit"
            disabled={!!feedback || userKeyboardInput.trim() === ''}
            className="w-full h-12 text-lg"
        >
            Valider
        </Button>
    </form>
  );

  const renderQCM = () => (
    <>
      {skill.slug === 'time' && typeof exerciseData.hour === 'number' && typeof exerciseData.minute === 'number' ? (
        <AnalogClock
            hour={exerciseData.hour} 
            minute={exerciseData.minute} 
            showMinuteCircle={exerciseData.timeSettings?.showMinuteCircle}
            matchColors={exerciseData.timeSettings?.matchColors}
            coloredHands={exerciseData.timeSettings?.coloredHands}
        />
      ) : exerciseData.items ? (
         <div className="flex flex-wrap items-center justify-center gap-4 text-3xl">
          {exerciseData.items.map((item, index) => (
            <img key={index} src={item.image} alt={item.name} className="h-20 object-contain" />
          ))}
         </div>
      ) : exerciseData.image ? (
        <img
          src={exerciseData.image}
          alt={exerciseData.question}
          width={400}
          height={200}
          className="rounded-lg object-contain max-h-32 mx-auto"
          data-ai-hint={exerciseData.hint}
        />
      ) : null}

      <div className={cn(
        "grid gap-4 w-full",
        exerciseData.passeComposeSettings ? "grid-cols-3 max-w-2xl" : "grid-cols-1 sm:grid-cols-2 max-w-lg"
      )}>
        {exerciseData.options?.map((option: string, index: number) => {
          // Pour l'exercice GN/NI, appliquer des couleurs spéciales
          const isGnNiExercise = skill.slug === 'gn-ni';
          const gnNiColorClass = isGnNiExercise
            ? (option === 'gn' ? 'text-blue-600 font-bold' : option === 'ni' ? 'text-red-600 font-bold' : '')
            : '';

          const alreadyTried = secondChance.wrongAnswers.includes(option);
          const isWrongFeedback = feedback === 'retry' && option === secondChance.wrongAnswers[secondChance.wrongAnswers.length - 1];
          // Après deux erreurs, la bonne réponse se signale d'un halo.
          const isHinted = secondChance.showHint && !feedback && option === exerciseData.answer;

          return (
            <Button
              key={`${option}-${index}`}
              variant="outline"
              onClick={() => handleQcmAnswer(option)}
              onMouseEnter={() => exerciseData.passeComposeSettings && !feedback && !alreadyTried && setHoveredOption(option)}
              onMouseLeave={() => exerciseData.passeComposeSettings && setHoveredOption(null)}
              className={cn(
                "text-xl h-20 p-4 justify-center transition-all duration-300 transform active:scale-95",
                estReussi && option === exerciseData.answer && 'bg-green-500/80 text-white border-green-600 scale-105',
                isWrongFeedback && 'bg-red-500/80 text-white border-red-600 animate-shake',
                alreadyTried && !feedback && 'opacity-30 cursor-not-allowed',
                estReussi && option !== exerciseData.answer && 'opacity-50',
                alreadyTried && !feedback && 'opacity-40 line-through',
                isHinted && HINT_CLASSES,
              )}
              disabled={!!feedback || alreadyTried}
            >
              <span className={cn("flex items-center gap-4", gnNiColorClass)}>
                {estReussi && option === exerciseData.answer && <Check />}
                {isWrongFeedback && <X />}
                {option}
              </span>
            </Button>
          );
        })}
      </div>
    </>
  );

  const renderImageQCM = () => (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full max-w-2xl">
      {exerciseData.imageOptions?.map((option, index) => (
        <Button
          key={`${option.alt}-${index}`}
          aria-label={option.alt}
          variant="outline"
          onClick={() => handleQcmAnswer(option.value)}
          className={cn(
            "h-32 p-2 flex flex-col justify-center items-center transition-all duration-300 transform active:scale-95",
            estReussi && option.value === exerciseData.answer && 'bg-green-100/80 border-green-500 ring-4 ring-green-500 scale-105',
            feedback === 'retry' && option.value === secondChance.wrongAnswers[secondChance.wrongAnswers.length - 1] && 'bg-red-100/80 border-red-500 animate-shake',
            secondChance.wrongAnswers.includes(option.value) && !feedback && 'opacity-40',
            secondChance.showHint && !feedback && option.value === exerciseData.answer && HINT_CLASSES,
            feedback && option.value !== exerciseData.answer && 'opacity-30',
            feedback && option.value === exerciseData.answer && 'opacity-100'
          )}
          disabled={!!feedback}
        >
          <img src={option.src} alt={option.alt} className="max-h-24 object-contain" />
        </Button>
      ))}
    </div>
  );


  const renderComposeSum = () => (
    <div className="flex flex-col items-center justify-center w-full space-y-4">
        
        {/* Visual context for Level 4 */}
        {typeof exerciseData.cost !== 'undefined' && exerciseData.paymentImages && (
          <div className="w-full flex flex-col sm:flex-row items-center justify-around gap-4 mb-4 p-4 bg-muted/50 rounded-lg">
              <div className="flex flex-col items-center gap-2">
                  <p className="text-muted-foreground font-semibold">Prix de l'article</p>
                  <PriceTag price={formatCurrency(exerciseData.cost)} />
              </div>
              <ArrowRight className="h-8 w-8 text-muted-foreground hidden sm:block" />
              <div className="flex flex-col items-center gap-2">
                  <p className="text-muted-foreground font-semibold">Argent donné</p>
                  <div className="flex gap-2">
                  {exerciseData.paymentImages.map((item, index) => (
                      <img key={index} src={item.image} alt={item.name} className="h-16 object-contain" />
                  ))}
                  </div>
              </div>
          </div>
        )}

        {/* Current sum display */}
        <div className={cn("rounded-lg border-2 p-4 w-full text-center mb-4 transition-colors",
            estReussi ? 'bg-green-100 border-green-500' :
            feedback === 'retry' ? 'bg-red-100 border-red-500' :
            'bg-secondary'
        )}>
            <p className="text-muted-foreground">{change ? 'Tu rends' : 'Votre somme'}</p>
            <p className="text-4xl font-bold font-numbers">{formatCurrency(composedAmount)}</p>
            <div className="h-16 mt-2 flex flex-wrap gap-1 justify-center items-center overflow-y-auto">
                {selectedCoins.map((coin, index) => (
                    <img key={index} src={coin.src} alt={coin.alt} className="h-8 object-contain" />
                ))}
            </div>
        </div>

        {/* Currency selection */}
        <Card className="w-full p-4">
            <CardContent className="flex flex-wrap items-center justify-center gap-2 p-0">
                {currencyData.filter(item => !change || exerciseData.items?.some(coin => coin.name === item.name)).map((item) => (
                    <Button 
                        key={item.name} 
                        variant="ghost" 
                        onClick={() => handleAddToSum(item)}
                        disabled={!!feedback}
                        className="h-auto p-1 flex flex-col gap-1 items-center transform active:scale-95 hover:bg-accent/50"
                    >
                        <img src={item.image} alt={item.name} className="h-12 object-contain" />
                        <span className="text-xs font-numbers">{item.name}</span>
                    </Button>
                ))}
            </CardContent>
        </Card>

        {/* Action buttons */}
        <div className="flex w-full gap-4">
             <Button
                variant="outline"
                size="lg"
                className="w-full"
                onClick={() => { setComposedAmount(0); setSelectedCoins([]); }}
                disabled={!!feedback}
            >
                <Trash2 className="mr-2" />
                Effacer
            </Button>
            <Button
                size="lg"
                className="w-full bg-accent text-accent-foreground hover:bg-accent/90"
                onClick={handleComposeSumSubmit}
                disabled={!!feedback}
            >
                <Check className="mr-2" />
                Valider
            </Button>
        </div>
    </div>
);

const renderSelectMultiple = () => (
    <div className="flex flex-col items-center justify-center w-full space-y-4">
        {/* Item cloud */}
        <Card className="w-full p-4">
            <CardContent className="flex flex-wrap items-center justify-center gap-3 p-0">
                {exerciseData.items?.map((item, index) => (
                    <button
                        key={index}
                        onClick={() => handleToggleSelectItem(index)}
                        disabled={!!feedback}
                        className={cn("h-auto p-1 rounded-md transform active:scale-95 transition-all",
                            selectedIndices.includes(index) ? 'ring-4 ring-accent' : 'ring-2 ring-transparent',
                            estReussi && selectedIndices.includes(index) && 'ring-green-500',
                            feedback === 'retry' && selectedIndices.includes(index) && 'ring-red-500 animate-shake',
                            feedback && !selectedIndices.includes(index) && 'opacity-50'
                        )}
                    >
                        <img src={item.image} alt={item.name} className="h-14 object-contain" />
                    </button>
                ))}
            </CardContent>
        </Card>

        {/* Action buttons */}
        <div className="flex w-full gap-4 pt-4">
            <Button
                size="lg"
                className="w-full bg-accent text-accent-foreground hover:bg-accent/90"
                onClick={handleSelectMultipleSubmit}
                disabled={!!feedback || selectedIndices.length === 0}
            >
                <Check className="mr-2" />
                Valider
            </Button>
        </div>
    </div>
);

const renderSetTime = () => (
    <InteractiveClock
      hour={exerciseData.hour!}
      minute={exerciseData.minute!}
      onSubmit={handleSetTimeSubmit}
      settings={exerciseData.timeSettings!}
      feedback={feedback}
    />
);

const renderWrittenToAudioQCM = () => (
     <div className="flex flex-col items-center gap-6 w-full">
        <p className="font-numbers text-8xl font-bold">{exerciseData.textToSpeak}</p>
        <p className="text-sm text-muted-foreground -mt-4">Écoute chaque bouton, puis valide ta réponse.</p>
        <div className="grid grid-cols-2 gap-4 w-full max-w-md">
            {exerciseData.optionsWithAudio?.map(opt => {
                const alreadyTried = secondChance.wrongAnswers.includes(opt.text);
                const isWrongFeedback = feedback === 'retry' && opt.text === secondChance.wrongAnswers[secondChance.wrongAnswers.length - 1];
                const isHinted = secondChance.showHint && !feedback && opt.text === exerciseData.answer;
                const isSelected = selectedAudioOption === opt.text;

                return (
                    <Button
                        key={opt.text}
                        variant="outline"
                        className={cn(
                            "h-20 transition-all duration-300 transform active:scale-95",
                            isSelected && !feedback && 'border-primary ring-2 ring-primary',
                            estReussi && opt.text === exerciseData.answer && 'bg-green-500/80 text-white border-green-600 scale-105',
                            isWrongFeedback && 'bg-red-500/80 text-white border-red-600 animate-shake',
                            alreadyTried && !feedback && 'opacity-30 cursor-not-allowed',
                            estReussi && opt.text !== exerciseData.answer && 'opacity-50',
                            isHinted && HINT_CLASSES,
                        )}
                        onClick={() => handleWrittenAudioPreview(opt)}
                        disabled={!!feedback || alreadyTried}
                    >
                        {estReussi && opt.text === exerciseData.answer && <Check className="mr-2" />}
                        {isWrongFeedback && <X className="mr-2" />}
                        <Volume2 className={cn("mr-4 h-8 w-8", isSelected ? "text-current" : "text-muted-foreground")} />
                        <span className="sr-only">{opt.text}</span>
                    </Button>
                );
            })}
        </div>
        <Button
            size="lg"
            className="w-full max-w-md bg-accent text-accent-foreground hover:bg-accent/90"
            onClick={handleWrittenAudioSubmit}
            disabled={!!feedback || !selectedAudioOption}
        >
            <Check className="mr-2" />
            Valider
        </Button>
    </div>
);



  return (
    <div className={cn(!isTableauMode && "w-full")}>
      {!isTableauMode && <Progress value={((currentQuestionIndex + 1) / questions.length) * 100} className="w-full mb-4" />}
      <Card className={cn(
        "w-full relative overflow-hidden",
        isTableauMode ? "shadow-none border-0 bg-transparent" : "shadow-2xl"
      )}>
        {showConfetti && (
           <div className="absolute inset-0 pointer-events-none z-10">
            {[...Array(30)].map((_, i) => {
               const style = {
                left: `${Math.random() * 100}%`,
                animation: `fall ${Math.random() * 2 + 3}s linear ${Math.random() * 2}s infinite`,
                transform: `scale(${Math.random() * 0.5 + 0.5})`,
               };
               const Icon = icons[i % icons.length];
               return <div key={i} style={style} className="absolute top-[-10%]">{Icon}</div>
             })}
          </div>
        )}

        <CardHeader>
          <CardTitle className={cn(
            "text-center font-body text-xl sm:text-3xl",
            isTableauMode ? "text-5xl" : "text-3xl"
            )}>
              {exerciseData.passeComposeSettings && exerciseData.question.includes('_____') ? (
                <>
                  {exerciseData.question.split('_____')[0]}
                  <span className={cn(
                    "transition-all duration-150 px-1 rounded",
                    hoveredOption ? "text-primary font-bold underline underline-offset-4" : "text-muted-foreground"
                  )}>
                    {hoveredOption ?? '_____'}
                  </span>
                  {exerciseData.question.split('_____')[1]}
                </>
              ) : exerciseData.question}
              {exerciseData.textToSpeak && (
                <Button variant="ghost" size="icon" data-cm-speech={exerciseData.textToSpeak} data-cm-index={currentQuestionIndex} onClick={() => handleSpeak(exerciseData.textToSpeak!)} className="ml-2">
                    <Volume2 />
                </Button>
              )}
          </CardTitle>
           {exerciseData.syllable && (
                <CardDescription className="text-center font-bold text-5xl text-primary font-mono tracking-widest pt-2">
                    {exerciseData.syllable}
                </CardDescription>
            )}
        </CardHeader>
        <CardContent className="flex flex-col items-center justify-center space-y-8 min-h-[300px] p-4 sm:p-6">
          {exerciseData.type === 'qcm' && renderQCM()}
          {exerciseData.type === 'image-qcm' && renderImageQCM()}
          {exerciseData.type === 'audio-qcm' && renderQCM()}
          {exerciseData.type === 'compose-sum' && renderComposeSum()}
          {exerciseData.type === 'select-multiple' && renderSelectMultiple()}
          {exerciseData.type === 'set-time' && renderSetTime()}
          {exerciseData.type === 'count' && renderCount()}
          {exerciseData.type === 'keyboard-count' && renderKeyboardCount()}
          {exerciseData.type === 'written-to-audio-qcm' && renderWrittenToAudioQCM()}
          {exerciseData.type === 'text-input' && renderTextInput()}
        </CardContent>
        <CardFooter className="min-h-[6rem] flex items-center justify-center p-4">
          {/* La correction, au vocabulaire commun à tous les exercices. */}
          <AnswerFeedback status={feedback} hinted={secondChance.showHint} className="w-full max-w-xl">
            {feedback === 'correct' ? motivationalMessage : undefined}
          </AnswerFeedback>
        </CardFooter>
        <style jsx>{`
          @keyframes fall {
            0% { transform: translateY(-10vh) rotate(0deg); opacity: 1; }
            100% { transform: translateY(110vh) rotate(720deg); opacity: 0; }
          }
          @keyframes shake {
            0%, 100% { transform: translateX(0); }
            10%, 30%, 50%, 70%, 90% { transform: translateX(-5px); }
            20%, 40%, 60%, 80% { transform: translateX(5px); }
          }
          .animate-shake {
            animation: shake 0.5s ease-in-out;
          }
        `}</style>
      </Card>
    </div>
  );
}







