import type { Calculation, Drawing, Format, Inks, Word } from './p3-homework';

export type Scene =
  | { kind: 'text' | 'oral'; lines: string[]; arcs?: number[][][] }
  | { kind: 'timetable'; rows: string[][]; notice?: string }
  | { kind: 'visual'; visual: Drawing }
  | { kind: 'board'; width: number; height: number };

export type Game =
  | {
      kind: 'exchange';
      counts: number[];
      wanted: number[];
      euro?: boolean;
      level: number;
      free: boolean;
    }
  | { kind: 'build'; target: number; start: number; columns: number }
  | { kind: 'lots'; groups: number; each: number }
  | { kind: 'split'; total: number; different: boolean; adapt?: boolean }
  | { kind: 'house'; values: number[] }
  | { kind: 'grow'; start: number; target: number }
  | { kind: 'match'; a: number; b: number; select?: boolean }
  | { kind: 'pay'; coins: number[]; paid: number; target: number; exact?: number[] }
  | { kind: 'walk'; start: number; amount: number; flip: boolean }
  | { kind: 'hands'; hour: number; minute: number }
  | { kind: 'elapsed'; start: number; end: number; step: number }
  | { kind: 'column' | 'multiply'; first: number; second: number }
  | {
      kind: 'route';
      width: number;
      height: number;
      count: number;
      mode: 'code' | 'fix' | 'missing' | 'guide' | 'follow';
      initial: string;
      guide: string;
    }
  | { kind: 'angle'; rotation: number; opening: number }
  | { kind: 'shape'; wide: boolean }
  | { kind: 'position'; where: 'above' | 'right' };

export type Step = {
  scene?: Scene;
  feedback?: string;
  hint?: string;
  sound?: string;
} & (
  | { kind: 'calculate'; item: Calculation }
  | ({ prompt: string } & (
      | { kind: 'play'; game: Game }
      | { kind: 'word'; word: Word }
      | { kind: 'conversation' }
      | { kind: 'choice'; choices: string[]; answer: string; icons?: string[] }
      | { kind: 'order'; choices: string[]; answer: string }
      | { kind: 'pick'; choices: string[]; correct: number[]; lines?: boolean }
      | { kind: 'input'; answer: string; accept?: string[] }
      | { kind: 'writing'; model: string; verify: string[]; draft?: string }
      | { kind: 'act' | 'say'; model: string }
    ))
);
export const codes = ['F1', 'F2', 'M1', 'M2', 'M3', 'O1', 'O2', 'V', 'G', 'L', 'P'] as const;
export type Code = (typeof codes)[number];
export type Activity = {
  code: Code;
  title: string;
  example: string;
  aim?: string;
  steps: Step[];
  scene?: Scene;
  condition?: string;
  guided?: boolean;
  pair?: boolean;
  inclusion?: boolean;
  reserve?: boolean;
};
export type Week = { week: number; title: string; dates: string; activities: Activity[] };
export type WeekInfo = Omit<Week, 'activities'>;
export type Classroom = Pick<Format, 'type' | 'colors'> & {
  palette: Inks;
  oneLine: boolean;
  mathFirst: boolean;
  lesson: Week;
};
export type AccountOption = { id: string; label: string };
export type Training = Classroom & {
  weeks: WeekInfo[];
  // Seul le compte enseignant reçoit ces propriétés.
  roster?: AccountOption[];
  preview?: string;
  hidden?: Code[];
  goals?: string[];
};
export type AccessProblem = 'unknown' | 'outside' | 'reconnect' | 'unavailable' | 'future';
export type TrainingResponse = Training | AccessProblem;

export function currentWeek(day: string): number | undefined {
  if (day < '2027-01-04' || day > '2027-02-19' || !/^2027-0[12]-\d\d$/.test(day)) return;
  const stamp = Date.parse(day);
  if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 10) !== day) return;
  return 15 + Math.floor((stamp - Date.UTC(2027, 0, 4)) / 604800000);
}

export function asMoney(cents: number) {
  const euros = Math.floor(cents / 100),
    rest = cents % 100;
  return [euros && euros + ' €', (rest || !euros) && rest + ' c'].filter(Boolean).join(' ');
}
export function asHour(minutes: number) {
  return (
    Math.floor(minutes / 60) + ' h' + (minutes % 60 ? ' ' + String(minutes % 60).padStart(2, '0') : '')
  );
}
export function sameSet<T>(a: T[], b: T[]) {
  return a.length === b.length && [...a].sort().every((s, i) => s === [...b].sort()[i]);
}
export function trace(path: string, width: number, height: number) {
  let x = 0,
    y = 0;
  const visited = [0];
  for (const dir of path) {
    if (!'URDL'.includes(dir)) break;
    x += Number(dir === 'R') - Number(dir === 'L');
    y += Number(dir === 'D') - Number(dir === 'U');
    if (x < 0 || x >= width || y < 0 || y >= height) return { visited, inside: false, arrived: false };
    visited.push(y * width + x);
  }
  return { visited, inside: true, arrived: x === width - 1 && y === height - 1 };
}
