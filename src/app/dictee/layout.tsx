import type { ReactNode } from 'react';
import { PeriodGate } from '@/components/period-gate';

export default function ActivityLayout({ children }: { children: ReactNode }) {
  return <PeriodGate>{children}</PeriodGate>;
}
