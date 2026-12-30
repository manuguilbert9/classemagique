'use client';
import { useState, type ReactNode } from 'react';
import {
  ChevronDown,
  MessagesSquare,
  Palette,
  CalendarDays,
  Settings2,
  Database,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react';
import {
  ChatSettingsManager,
  GeneralSettingsManager,
  DatabaseManager,
  MaintenanceManager,
} from '../database-manager';
import { ThemeSettings } from '../theme-settings';

function Panel({
  title,
  Icon,
  children,
}: {
  title: string;
  Icon: LucideIcon;
  children: ReactNode;
}) {
  const [expanded, show] = useState(false);
  const [visited, visit] = useState(false);
  // Un réglage refermé garde les saisies locales jusqu'à la sortie de cette page.
  return (
    <section className="tc-panel tc-surface">
      <h2>
        <button
          className="tc-tile"
          aria-expanded={expanded}
          type="button"
          onClick={() => {
            visit(true);
            show(!expanded);
          }}
        >
          <Icon aria-hidden />
          <span>{title}</span>
          <ChevronDown size={20} aria-hidden />
        </button>
      </h2>
      {visited && (
        <div hidden={!expanded} className="tc-panel-body">
          {children}
        </div>
      )}
    </section>
  );
}

export default function Settings() {
  return (
    <div className="tc-stack">
      <Panel title="Messagerie des élèves" Icon={MessagesSquare}>
        <ChatSettingsManager />
      </Panel>
      <Panel title="Apparence du site" Icon={Palette}>
        <ThemeSettings />
      </Panel>
      <Panel title="Année scolaire" Icon={CalendarDays}>
        <GeneralSettingsManager />
      </Panel>
      <Panel title="Options avancées" Icon={Settings2}>
        <div className="tc-stack">
          <Panel title="Sauvegarder ou restaurer" Icon={Database}>
            <DatabaseManager onDataRefresh={() => window.location.reload()} />
          </Panel>
          <Panel title="Maintenance" Icon={ShieldAlert}>
            <MaintenanceManager onDataRefresh={() => {}} />
          </Panel>
        </div>
      </Panel>
    </div>
  );
}
