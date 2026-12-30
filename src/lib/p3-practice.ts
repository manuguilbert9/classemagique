import type { P3Selection } from './p3-selection';
import type { Question } from './questions';
import type { LevelData, Tile } from './exercise-content/chemin-code';

type Preset<Key extends keyof P3Selection> = NonNullable<P3Selection[Key]>;

// Séries courtes. L'étiquette technique du moteur de scores ne sert jamais
// à tirer une difficulté. On ne réutilise pas les énoncés des bilans.
const additions: Record<Preset<'sums'>, [number, number][]> = {
  bande: [[11, 2], [12, 2], [11, 3], [17, 2]],
  dix: [[34, 10], [38, 10], [61, 10], [68, 10]],
  'dix-70': [[76, 10], [71, 10], [85, 10], [87, 10]],
  'passage-centaine': [[96, 10], [192, 10], [297, 10], [398, 10]],
  rangs: [[3082, 100], [4206, 10], [4206, 100], [5036, 100]],
  'petits-ajouts': [[14, 3], [23, 4], [15, 4], [26, 2]],
};

export function periodSums(key: Preset<'sums'>, level: Question['level']): Question[] {
  return additions[key].map(([a, b], id) => ({
    id, level, type: 'text-input', question: a + ' + ' + b, answer: String(a + b),
  }));
}

const places: Record<Preset<'places'>, number[]> = {
  dizaines: [34, 38, 48, 68],
  'vers-80': [69, 76, 79, 89],
  centaines: [196, 206, 297, 307],
  zeros: [4052, 4502, 5010, 5100],
};

export function periodPlaces(key: Preset<'places'>, level: Question['level']): Question[] {
  return places[key].map((number, id) => {
    const digits = String(number);
    const columns = ['M', 'C', 'D', 'U'].slice(-digits.length);
    const decomposition = Object.fromEntries(columns.map((col, i) => [col, digits[i]]));
    const displayNumber = number.toLocaleString('fr-FR');
    return {
      id, level, type: 'text-input', question: 'Place chaque chiffre dans le tableau.',
      answer: JSON.stringify(decomposition),
      description: JSON.stringify({ number, columns, decomposition, displayNumber }),
    };
  });
}

// Toutes les valeurs sont en centimes. Une seule famille de pièces à la fois.
const money: Record<Preset<'money'>, {coins: number[]; targets: number[]}> = {
  euros: { coins: [100, 200, 500, 1000], targets: [1100, 1200, 1500] },
  'vingt-centimes': { coins: [20], targets: [40, 60, 80] },
  'cent-centimes': { coins: [10, 20, 50], targets: [100] },
  prix: { coins: [10, 20, 50, 100, 200], targets: [240, 310, 460] },
};

export function periodMoney(key: Preset<'money'>) {
  return money[key];
}

export function priceLabel(amount: number) {
  const cents = Math.round(amount * 100);
  const euros = Math.floor(cents / 100);
  const rest = cents % 100;
  if (!rest) return euros + ' €';
  return (euros ? euros + ' € ' : '') + rest + ' c';
}

// Prix et paiement en centimes. La caisse suit la série choisie.
const purchases: Record<Preset<'change'>, [number, number][]> = {
  complement: [[270, 300], [160, 200], [430, 500]],
  achats: [[260, 500], [325, 500], [435, 500]],
  mixte: [[1400, 2000], [460, 500], [700, 1000]],
};

type Cash = { name: string; image: string; value: number; type: 'pièce' | 'billet' };
export function periodChange(key: Preset<'change'>, currency: Cash[]): Question[] {
  return purchases[key].map(([cost, paid], id) => {
    const payment = paid === 300 ? [200, 100] : [paid];
    const paymentImages = payment.map(value => {
      const coin = currency.find(c => Math.round(c.value * 100) === value)!;
      return { name: coin.name, image: coin.image };
    });
    const allowed = cost % 100 === 0 ? [100, 200, 500]
      : key === 'achats' ? [5, 10, 20, 50, 100, 200] : [10, 20, 50];
    return {
      id, level: 'C', type: 'compose-sum',
      question: 'Le prix est de ' + priceLabel(cost / 100) + '. On te donne ' +
        priceLabel(paid / 100) + '. Prépare la monnaie à rendre.',
      cost: cost / 100, targetAmount: (paid - cost) / 100, paymentImages,
      items: currency.filter(c => allowed.includes(Math.round(c.value * 100))),
    };
  });
}

export function periodOperation(key: Preset<'operation'>, round: number) {
  const start = (key === 'dizaine' ? [16, 25, 16, 25] : [14, 17, 17, 14])[round];
  const change = key === 'dizaine' ? 10 : [2, 3, 3, 2][round];
  const add = round === 0 || round === 2;
  const story = 'Il y a ' + start + ' fleurs dans le vase. ' +
    (add ? 'On ajoute ' : 'On retire ') + change + ' fleurs.';
  return { start, change, sign: add ? '+' : '−', result: add ? start + change : start - change, story };
}

// Seuls les déplacements du pion et la longueur du code varient. Ni mur,
// ni piège. Deux cases pour le premier pas. Trois par trois au maximum.
const steps: Record<Preset<'path'>, number[]> = {
  un: [1, 1], progressif: [1, 2], deux: [2, 2],
  trois: [3, 3], 'trois-quatre': [3, 4], quatre: [4, 4],
};

export function periodPaths(key: Preset<'path'>): LevelData[] {
  return steps[key].map((distance, index) => {
    const width = distance === 1 && index === 1 ? 1 : Math.min(3, distance + 1);
    const height = distance - width + 2;
    const grid: Tile[][] = Array.from({length: height}, () => Array<Tile>(width).fill('empty'));
    const playerStart = { x: index ? width - 1 : 0, y: height - 1 };
    const keyPos = { x: index ? 0 : width - 1, y: 0 };
    grid[playerStart.y][playerStart.x] = 'player';
    grid[keyPos.y][keyPos.x] = 'key';
    return { grid, playerStart, keyPos };
  });
}

export function periodNouns(key: Preset<'noun'>) {
  return key === 'la'
    ? ['LA [PORTE]', 'LA [TABLE]', 'LA [ROBE]', 'LA [POMME]']
    : ['Le [livre]', 'Les [vélos]', 'Une petite [boîte]', 'Les [bottes] rouges'];
}

export const shortEvidence = [
  { sentences: ['Lina prend un livre.', 'Son goûter reste sur la table.'], assertion: 'Le goûter est dans le sac.', truth: false, evidence: 1 },
  { sentences: ['Tom arrose les salades.', 'Puis il range ses bottes.'], assertion: 'Tom arrose les salades.', truth: true, evidence: 0 },
  { sentences: ['Les enfants montent dans le car.', 'Ils vont à la ferme.'], assertion: 'Les enfants vont à la piscine.', truth: false, evidence: 1 },
  { sentences: ['La pluie commence.', 'Mila ouvre son parapluie.'], assertion: 'Il pleut.', truth: true, evidence: 0 },
];

export const pluralGroup = {
  ending: 'tombent au sol.', rule: 'Avec « les », on écrit « petits » et « livres » au pluriel.',
  words: [
    { role: 'Déterminant', initial: 'Les', correct: 'Les', choices: ['Le', 'Les'] },
    { role: 'Adjectif', initial: 'petit', correct: 'petits', choices: ['petits', 'petit'] },
    { role: 'Nom', initial: 'livre', correct: 'livres', choices: ['livre', 'livres'] },
  ],
};

export function periodPronoun(key: Preset<'pronoun'>, round: number) {
  const female = key === 'elle' || (key === 'personnages' && round % 2 === 0);
  const pronoun = female ? 'Elle' : 'Il';
  const [girl, boy, action] = [
    ['Lina', 'Tom', 'porte un sac.'], ['Inès', 'Hugo', 'ouvre la porte.'],
    ['Zoé', 'Sami', 'prend le bus.'], ['Anna', 'Jules', 'range le ballon.'],
  ][round];
  const people = round >= 2 ? [boy, girl] : [girl, boy];
  const answer = female ? girl : boy;
  return { sentences: [people[0] + ' rejoint ' + people[1] + '.', pronoun + ' ' + action],
    pronoun, people, answer, pronounSentence: 1, evidence: 0, explanation: pronoun + ' désigne ' + answer + '.' };
}
