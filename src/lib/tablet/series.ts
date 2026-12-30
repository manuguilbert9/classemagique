import { getPooledContent as loadSeries, getExerciseQuestions as loadQuestions, type PooledContentOptions } from '@/services/exercise-pool';
import type { PooledItem } from '@/lib/exercise-content-registry';
import { getSchoolDay } from '@/lib/school-day';
import { SHARED_GENERATORS } from '@/lib/exercise-content/shared';
import type { AllSettings, Question } from '@/lib/questions';
import type { Snapshot } from './model';

type Spec = [number, Record<string, unknown>?];
function specs(s: Snapshot): Record<string, Spec> {
  if (s.period) return {}; // Les paramètres de la période fournissent directement les séries.
  return {
    'letter-recognition': [20],
    'keyboard-count': [10, {numberLevel:{level:s.student.levels?.['keyboard-count'] ?? 'B'}}],
    'ecoute-les-nombres': [10],
    'denombrement': [10, {count:{maxNumber:10}}],
    'coded-path': [5, { level: s.student.levels?.['coded-path'] || 'A' }],
    'reading-direction': [1, { taille: 25 }],
    'comptage-pointage': [10],
    'lettres-et-sons': [10],
    'category-sorting': [1],
  };
}

const key = (slug: string) => 'classemagique.tablette.serie.v1.' + slug;
function batch(slug: string, count: number, options?: PooledContentOptions) {
  try {
    const item = JSON.parse(localStorage.getItem(key(slug)) || 'null');
    if (!options?.studentId || item?.id !== options.studentId || item?.items?.length !== count ||
        JSON.stringify(item.settings) !== JSON.stringify(options.settings)) return null;
    return item;
  } catch { return null; }
}

function keep(slug: string, items: PooledItem[], options: PooledContentOptions, preview: boolean) {
  try {
    localStorage.setItem(key(slug), JSON.stringify({
      id: options.studentId, settings: options.settings, day: getSchoolDay(), preview, items,
    }));
  } catch { /* La version disponible en ligne reste utilisable. */ }
}

export function hasSeries(slug: string) {
  return Object.prototype.hasOwnProperty.call(SHARED_GENERATORS, slug);
}

export async function prepareSeries(snapshot: Snapshot) {
  const featured = snapshot.student.misEnAvant ?? [];
  for (const [slug, [count, settings]] of Object.entries(specs(snapshot))) {
    if (!navigator.onLine || !featured.includes(slug)) continue;
    const options = {studentId: snapshot.student.id, settings, previewOnly:true};
    const stored = batch(slug, count, options);
    if (stored?.day === getSchoolDay() && stored.preview) continue;
    try {
      const items = await loadSeries(slug, count, options);
      if (items.length === count) keep(slug, items, options, true);
    } catch { /* La préparation reprend au prochain contact. */ }
  }
}

export async function getPooledContent<T extends PooledItem>(slug: string, count: number, options?: PooledContentOptions): Promise<T[]> {
  if (typeof window === 'undefined' || location.pathname !== '/tablette' || !options?.studentId) {
    return loadSeries<T>(slug, count, options);
  }
  const saved = batch(slug, count, options);
  const generate = hasSeries(slug) ? SHARED_GENERATORS[slug] : null;
  const fromDevice = async () => {
    if (saved?.preview) {
      keep(slug, saved.items, options, false);
      return saved.items as T[];
    }
    if (!generate) throw new Error('Cette activité a besoin d’Internet.');
    const items = await generate({count, settings:options.settings, level:options.level});
    return items.map((item, index) => 'id' in item ? {...item, id:index+1} : item) as T[];
  };
  if (!navigator.onLine) return fromDevice();
  let deadline = 0;
  try {
    const items = await Promise.race([
      loadSeries<T>(slug, count, options),
      new Promise<never>((_, reject) => {
        deadline = window.setTimeout(() => reject(new Error('Connexion interrompue')), 8000);
      }),
    ]);
    if (items.length === count) keep(slug, items, options, false);
    return items;
  } catch { return fromDevice(); }
  finally { window.clearTimeout(deadline); }
}

export function getExerciseQuestions(slug: string, count: number, options?: {settings?: AllSettings; studentId?: string|null}) {
  if (typeof window !== 'undefined' && location.pathname === '/tablette' && hasSeries(slug)) {
    return getPooledContent<Question>(slug,count,options);
  }
  return loadQuestions(slug,count,options);
}
