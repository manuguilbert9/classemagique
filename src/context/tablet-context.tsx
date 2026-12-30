'use client';
import { createContext, useContext } from 'react';
import type { Snapshot } from '@/lib/tablet/model';

type TabletState = {
  snapshot: Snapshot;
  skill: string;
  completed: Set<string>;
  connected: boolean;
  pending: Set<string>;
  canRun: (slug: string) => boolean;
};
export const TabletContext = createContext<TabletState | null>(null);
export const useTablet = () => useContext(TabletContext);
