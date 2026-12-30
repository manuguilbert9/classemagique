'use client';

import { createContext, useContext } from 'react';
import type { PeriodAccess } from '@/lib/p3-selection';

export const PeriodContext = createContext<PeriodAccess>(null);
export const usePeriod = () => useContext(PeriodContext);
