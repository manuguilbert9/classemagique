'use client';

import { usePeriod } from '@/context/period-context';
import { Home, BarChart3, ListChecks, Gem, MessageSquare, Sparkles, BookMarked } from 'lucide-react';
import { FullscreenToggle } from '@/components/fullscreen-toggle';
import { PageBanner, PillIcon, PillLink, PillSlot } from '@/components/layout/page-banner';

interface PageHeaderProps {
    studentName: string;
    nuggets: number;
    hasCustomSchedule?: boolean;
    totalUnreadCount: number;
    onToggleChat: () => void;
}

/** L'en-tête de la page « En classe » : le bandeau commun, garni pour l'élève. */
export function EnClassePageHeader({ studentName, nuggets, hasCustomSchedule, totalUnreadCount, onToggleChat }: PageHeaderProps) {
    const period = usePeriod();
    return (
        <PageBanner
            icon={<Sparkles />}
            title={`Bonjour, ${studentName} !`}
            subtitle="Prêt(e) à relever un défi aujourd'hui ?"
            actions={
                <>
                    <PillLink href="/" icon={Home}>Accueil</PillLink>
                    <PillLink href="/devoirs" icon={BookMarked}>Mes devoirs</PillLink>
                    <PillLink href="/results" icon={BarChart3}>Mes progrès</PillLink>
                    {hasCustomSchedule && <PillLink href="/planning" icon={ListChecks}>Mon planning</PillLink>}
                    {period === null ? <PillLink href="/rewards" icon={Gem} className="border-amber-200/40 bg-amber-400/25">
                        {nuggets}
                    </PillLink> : <PillSlot><span className="inline-flex items-center gap-1"><Gem aria-label="Pépites" className="h-5 w-5" />{nuggets}</span></PillSlot>}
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
