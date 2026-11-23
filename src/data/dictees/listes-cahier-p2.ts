/** Listes distribuées dans les cahiers de la classe en P2 (S8 à S14).
 * La fiche courte contient le niveau 1, la fiche complète y ajoute le niveau 2.
 * Chaque entrée est dictée ou mémorisée en entier.
 */
export const LISTES_CAHIER_P2 = {
  8: {
    niveau1: ['des journées joyeuses', 'à travers la campagne', 'les enfants jouent'],
    niveau2: ['un délicieux gâteau', 'les noix', 'ils aident', 'Nous préparons une délicieuse salade aux noix.'],
  },
  9: {
    niveau1: ['la salle de concert', 'les fans impatients', 'il ovationne', 'les musiciens entrent'],
    niveau2: ['un solo endiablé', 'tu joues de la guitare'],
  },
  10: {
    niveau1: ['un cours de musique', 'elles récupèrent', 'sous la direction', 'ils interprètent'],
    niveau2: ["j'écoute avec attention", 'il corrige'],
  },
  11: {
    niveau1: ['le ciel est dégagé', 'une lumière orangée', 'tu défiles doucement', 'au-dessus du paysage'],
    niveau2: ['ils déclinent', 'il brille désormais'],
  },
  12: {
    niveau1: ['ils installent', 'le marché de Noël', 'une guirlande hivernale', 'les passants regardent', 'ils chantent'],
    niveau2: ['des châtaignes grillées', 'tu prépares'],
  },
  13: {
    niveau1: ["j'observe", 'les animations de rue', 'tout autour de moi', 'des croissants chauds', 'est-ce que'],
    niveau2: ['ils traversent', 'sans prêter attention'],
  },
  14: {
    niveau1: ['un animal de compagnie', 'prendre soin de lui', 'tu aimes', 'ils demandent', 'préfères-tu', 'son bien-être'],
    niveau2: ['un panier douillet', 'nous avons besoin'],
  },
} satisfies Record<number, { niveau1: string[]; niveau2: string[] }>;

export function aUneFicheP2(semaine: number): semaine is keyof typeof LISTES_CAHIER_P2 {
  return Object.hasOwn(LISTES_CAHIER_P2, semaine);
}

export function listeCahierP2(semaine: number, complete: boolean): string[] | undefined {
  if (!aUneFicheP2(semaine)) return;
  const liste = LISTES_CAHIER_P2[semaine];
  return complete ? [...liste.niveau1, ...liste.niveau2] : [...liste.niveau1];
}
