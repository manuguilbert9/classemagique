import {
  ArrowRight,
  Archive,
  BookOpenText,
  ChevronRight,
  UsersRound,
  Settings2,
} from 'lucide-react';
import { labelDate } from '@/lib/p3-homework';
import { initialCapital, weekRange } from '@/lib/teacher-space';
import { LessonArt, HomeworkArt } from './illustrations';

const tools = [
  { href: '#classe', title: 'Élèves et groupes', Icon: UsersRound },
  { href: '#cahiers', title: 'Cahiers d’écriture', Icon: BookOpenText },
  { href: '#archives', title: 'Archives', Icon: Archive },
  { href: '#reglages', title: 'Réglages', Icon: Settings2 },
];
export function TeacherHome({ week, day }: { week: number; day: string }) {
  return (
    <>
      <nav className="tc-primary-grid" aria-label="Travail de la période">
        <a className="tc-feature tc-feature-blue" href="#entrainements">
          <LessonArt />
          <h2>Entraînements</h2>
          <p>
            Semaine {week} · {weekRange(week)}
          </p>
          <span className="tc-feature-action">
            Préparer la séance
            <ArrowRight size={19} aria-hidden />
          </span>
        </a>
        <a className="tc-feature tc-feature-green" href="#devoirs">
          <HomeworkArt />
          <h2>Devoirs</h2>
          <p>{initialCapital(labelDate(day))}</p>
          <span className="tc-feature-action">
            Voir les devoirs
            <ArrowRight size={19} aria-hidden />
          </span>
        </a>
      </nav>
      <nav className="tc-tools" aria-label="Gestion de la classe">
        {tools.map(({ href, title, Icon }) => (
          <a key={href} href={href} className="tc-tile">
            <Icon size={24} aria-hidden />
            <span>{title}</span>
            <ChevronRight size={18} aria-hidden />
          </a>
        ))}
      </nav>
    </>
  );
}
