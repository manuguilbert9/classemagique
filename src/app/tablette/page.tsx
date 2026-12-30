import { Suspense } from 'react';
import { ClassroomTablet } from '@/components/tablet/classroom-tablet';

// Page publique sans paramètres ni données d'élève. Les deux parcours utilisent
// ensuite les mêmes composants de classe, d'exercice et de correction.
export default function TabletPage() {
  return <div data-tablet-shell="1">
    <Suspense fallback={<p role="status">Ouverture de la classe…</p>}>
      <ClassroomTablet />
    </Suspense>
  </div>;
}
