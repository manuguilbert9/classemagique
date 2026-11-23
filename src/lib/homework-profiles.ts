import type { HomeworkProfile, HomeworkProfiles } from './homework-plan';

/** Le cadrage nominatif récent définit les parcours de devoirs, pas les niveaux scolaires généraux. */
export function profileForStudent(student: { name: string; groupId?: string }): HomeworkProfiles | null {
  if (!student.groupId) return null;
  const name = student.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const roster: Record<string, HomeworkProfile> = {
    matteo: 'B-', helena: 'B', telyann: 'B', youssouf: 'B', leo: 'B', noham: 'B', jessy: 'B', ismael: 'B',
    mathis: 'B+', nolan: 'B+', stelina: 'C', emma: 'C', lenny: 'C', nessa: 'C', axelle: 'C', julie: 'C',
  };
  const profile = roster[name];
  return profile ? { reading: profile, spelling: profile, maths: name === 'axelle' ? 'B+' : profile, support: ['leo', 'helena'].includes(name) ? 'syllabes' : 'standard' } : null;
}
