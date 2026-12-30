'use client';

import { Home, ListChecks, MessageSquare, Sparkles, BookMarked } from 'lucide-react';
import { FullscreenToggle } from '@/components/fullscreen-toggle';
import { PageBanner, PillIcon, PillLink, PillSlot } from '@/components/layout/page-banner';

interface PageHeaderProps {
    studentName: string;
    hasCustomSchedule?: boolean;
    totalUnreadCount: number;
    onToggleChat: () => void;
}

/** L'en-tête de la page « En classe » : le bandeau commun, garni pour l'élève. */
export function EnClassePageHeader({ studentName, hasCustomSchedule, totalUnreadCount, onToggleChat }: PageHeaderProps) {
    return (
        <PageBanner
            icon={<Sparkles />}
            title={`Bonjour, ${studentName} !`}
            subtitle="Mes entraînements en classe"
            actions={
                <>
                    <PillLink href="/" icon={Home}>Accueil</PillLink>
                    <PillLink href="/devoirs" icon={BookMarked}>Mes devoirs</PillLink>
                    {hasCustomSchedule && <PillLink href="/planning" icon={ListChecks}>Mon planning</PillLink>}
                    <PillIcon
                        icon={MessageSquare}
                        onClick={onToggleChat}
                        ariaLabel="Ouvrir la messagerie"
                        badge={totalUnreadCount}
                    />
                    <PillSlot>
                        <FullscreenToggle />
                    </PillSlot>
                </>
            }
        />
    );
}
