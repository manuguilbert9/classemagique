// Calendrier distinct du filtrage des activités. La dernière remise reste
// possible après le vendredi sans prolonger l'accès au catalogue de la période.
const day = 86400000;
function shift(date: string, count: number) {
  return new Date(Date.parse(date) + count * day).toISOString().slice(0, 10);
}
export const P3_DATES = Array.from({length: 13}, (_, i) => {
  const monday = i % 2 === 1;
  const date = shift('2027-01-07', 7 * Math.floor(i / 2) + (monday ? 4 : 0));
  return {date, week: 15 + Math.floor(i / 2), opens: shift(date, monday ? -3 : -2), until: shift(date, 4)};
});
export const LAST_HOMEWORK_DAY = P3_DATES[P3_DATES.length - 1].until;

export function homeworkPeriod(date: string) {
  return date >= '2027-01-04' && date <= LAST_HOMEWORK_DAY;
}
const paris = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
  hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
});
export function parisClock(now: Date) {
  return paris.format(now).replace(' ', 'T');
}
export function availableDates(now: Date) {
  const local = parisClock(now);
  return P3_DATES.filter(d => local >= d.opens + 'T17:00' && local.slice(0,10) <= d.until);
}
export function labelDate(date: string) {
  return new Intl.DateTimeFormat('fr-FR', {weekday:'long',day:'numeric', month:'long',timeZone:'UTC'})
    .format(new Date(date)).replace(' 1 ', ' 1er ');
}

export type LessonPart = 'reading' | 'words' | 'maths';
export const parts: LessonPart[] = ['reading', 'words', 'maths'];
export type Word = {text: string; tiles?: string[]; pool?: string[]; given?: string; cuts?: number[]};
export type Drawing =
  | {kind:'blocks'; value:number; delta:number; signFirst?:boolean}
  | {kind:'sets'; groups:number[]; layout:'bags' | 'rows' | 'plus'}
  | {kind:'stock'; counts:number[]}
  | {kind:'deal'; start:number; change:number; action:string; material:'bills'|'blocks'|'cards'; sign:boolean}
  | {kind:'complement'; total:number; part:number; label:string; seek:string; currency?:boolean}
  | {kind:'receipt'; prices:number[]; stated?:number; budget?:number; missing?:boolean}
  | {kind:'orderBill'; count:number; price:number; budget?:number}
  | {kind:'hidden'; visible:number; total:number}
  | {kind:'fill'; value:number; target:number}
  | {kind:'band'; start:number; add:number; flip:boolean; euros?:boolean}
  | {kind:'place'; value:number; delta?:number; mark?:number; hideNumber?:boolean}
  | {kind:'cards'; value:number; delta:number; signFirst:boolean}
  | {kind:'path'; boxes:string[]}
  | {kind:'product'; value:number; by:number; wrong:boolean}
  | {kind:'cash'; piles:number[][]; labels:string[]; operator?:string}
  | {kind:'clock' | 'intervals'; times:number[]};
export type Question = {prompt:string; answer:string; hint:string; choices?:string[]; unit?:string};
export type Calculation = {visual:Drawing; steps:Question[]; example?:string};
export type Plan = {
  date:string; week:number;
  reading:{title:string; lines:string[]; ask?:string; arcs?:number[][][]};
  words:Word[];
  maths:Calculation[];
};
export type Format = {
  mode:'paper' | 'choice' | 'screen'; type:'cards' | 'cap' | 'script' | 'double'; alternate?:boolean;
  colors?: Record<string, [number, number][]>;
};
export type Inks = [string, string, boolean, boolean][];
export type Saved = Record<LessonPart,number> & {paper:boolean; held:LessonPart[]};
export function emptySaved(): Saved {
  return {reading:0,words:0,maths:0,paper:false,held:[]};
}
export function limits(plan: Plan) {
  return {reading:1,words:plan.words.length * 3,maths:plan.maths.length};
}
export function completed(saved: Saved, plan: Plan) {
  const target = limits(plan);
  return saved.paper || parts.every(p => saved.held.includes(p) || saved[p] >= target[p]);
}
export type Change =
  | {kind:'advance'; part:LessonPart; count:number}
  | {kind:'paper'; value:boolean}
  | {kind:'hold'; part:LessonPart; value:boolean};
export type Desk = Format & {
  palette: Inks; plans:Plan[]; teacher:boolean; today:string;
  saved:Record<string,Saved>; next?:string; unavailable?:boolean;
};
export type CheckRow = {id:string; mode:Format['mode']; paper:boolean; resume:Record<LessonPart,string>};
export type LoadedDesk = Desk | 'reconnect' | 'unavailable' | 'unknown' | 'outside';

// Les exercices ne valent pas bilan. Seuls les repères de reprise sont
// conservés. Une autre tablette ne peut pas faire reculer la progression.
export function updateSaved(row: Format, plan: Plan, previous: Saved, change: Change, teacher: boolean): Saved | null {
  if (!change || typeof change !== 'object') return null;
  if (change.kind === 'paper') {
    if (row.mode === 'screen' || typeof change.value !== 'boolean') return null;
    if (!teacher && (row.mode !== 'choice' || !change.value)) return null;
    return {...previous, paper:change.value};
  }
  if (!parts.includes(change.part)) return null;
  const part = change.part;
  if (change.kind === 'hold' && teacher && typeof change.value === 'boolean') {
    const held = previous.held.filter(k => k !== part);
    if (change.value) held.push(part);
    return {...previous, held};
  }
  if (change.kind !== 'advance' || teacher || previous.paper || previous.held.includes(part) || row.mode === 'paper') return null;
  const n = change.count;
  if (!Number.isInteger(n) || n < 1 || n > previous[part] + 1 || n > limits(plan)[part]) return null;
  return {...previous, [part]:Math.max(previous[part], n)};
}

export function sameAnswer(input: string, expected: string) {
  const clean = (s:string) => s.normalize('NFC').trim().replace(/\s+/gu,' ').replace(/’/g,"'").toLocaleLowerCase('fr-FR');
  return clean(input) === clean(expected);
}
