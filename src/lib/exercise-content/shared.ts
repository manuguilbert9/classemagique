// Même tirage et mêmes paramètres dans le stock du serveur et dans la page
// synchronisée. Ce module n'importe aucun service distant ni secret de serveur.
import type { PooledContentGenerator } from '../exercise-content-registry';
import { generateDénombrementQuestion } from '../count-questions';
import { generateKeyboardCountQuestion } from '../keyboard-count-questions';
import { generateEcouteLesNombresQuestion } from '../number-listening-questions';
import { generateLettresEtSonsQuestions } from './lettres-et-sons';
import { progressionDesChoix, tirerSerie } from '../mots-images';
import { generateGrillesDeLecture, generateLettresAReconnaitre } from './lettres-et-grilles';
import { generateManchesComptage } from './comptage';
import { generateSeancesDeTri } from './tri-categories';
import { generateTiragesDeCouleurs } from './algorithme-couleurs';
import { generateCheminsCodes } from './chemin-code';

export const SHARED_GENERATORS: Record<string, PooledContentGenerator> = {
  'denombrement': async ({count,settings}) => settings?.count
    ? Promise.all(Array.from({length:count}, () => generateDénombrementQuestion(settings.count))) : [],
  'keyboard-count': async ({count}) => Promise.all(Array.from({length:count}, () => generateKeyboardCountQuestion())),
  'ecoute-les-nombres': async ({count}) => Promise.all(Array.from({length:count}, () => generateEcouteLesNombresQuestion())),
  'lettres-et-sons': async ({ count }) => generateLettresEtSonsQuestions(count),

  // Les manches de désignation sont tirées par séries cohérentes : un lot
  // correspond exactement à une séance, la progression du nombre de choix est
  // donc préservée pour chaque élève.
  'mot-image': async ({ count, settings }) =>
    tirerSerie(settings?.theme ?? 'tous', count, 3),
  'montre-image': async ({ count, settings }) =>
    tirerSerie(settings?.theme ?? 'tous', count, progressionDesChoix),

  'letter-recognition': async ({ count }) => generateLettresAReconnaitre(count),
  'reading-direction': async ({ count, settings }) => generateGrillesDeLecture(count, settings?.taille ?? 25),
  'comptage-pointage': async ({ count }) => generateManchesComptage(count),
  'category-sorting': async ({ count }) => generateSeancesDeTri(count),
  'color-algorithm': async ({ count, settings }) =>
    generateTiragesDeCouleurs(count, settings?.cles ?? [], settings?.combien ?? 2),
  'coded-path': async ({ count, settings }) => generateCheminsCodes(settings?.level ?? 'A', count),
};
