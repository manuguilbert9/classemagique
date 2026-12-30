'use client';

import { usePathname } from 'next/navigation';
import { UserProvider } from '@/context/user-context';
import { PeriodProvider } from '@/context/period-provider';
import { ChatProvider } from '@/context/chat-context';
import { Toaster } from '@/components/ui/toaster';
import { ErrorBoundary } from '@/components/error-boundary';
import { ThemeProvider } from '@/context/theme-context';

import { SnowEffect } from '@/components/theme/snow-effect';

export function ClientProviders({ children }: { children: React.ReactNode }) {
  const tablet = usePathname() === '/tablette';
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <SnowEffect />
        {tablet ? <>{children}<Toaster /></> : <UserProvider>
          <PeriodProvider>
            <ChatProvider>
              {children}
              <Toaster />
            </ChatProvider>
          </PeriodProvider>
        </UserProvider>}
      </ThemeProvider>
    </ErrorBoundary>
  );
}
