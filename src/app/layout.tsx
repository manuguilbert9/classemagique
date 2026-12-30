import './globals.css';
import { ClientProviders } from '@/components/client-providers';
import localFont from 'next/font/local';
import { Pangolin } from 'next/font/google';
import type { Metadata } from 'next';

// Chargement des polices personnalisées
const andika = localFont({
  src: '../../public/fonts/andika.ttf',
  variable: '--font-andika',
  display: 'swap',
});

// Même ressource versionnée sur App Hosting et dans la copie hors ligne de la tablette.
// Le fichier d’origine et sa licence sont sous public/fonts.
const marelle = localFont({
  src: '../../public/fonts/marelle-baton.woff2',
  variable: '--font-marelle',
  weight: '400',
  display: 'swap',
  adjustFontFallback: false,
  preload: false,
});

const monof = localFont({
  src: '../../public/fonts/monof55.ttf',
  variable: '--font-monof',
  display: 'swap',
});

// Police des titres d'exercices : ronde et manuscrite, mais bien plus lisible
// que l'ancienne cursive attachée (lettres détachées, pas de jambages fondus).
const pangolin = Pangolin({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-pangolin',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Classe Magique',
  description: 'Les entraînements de la semaine, le cahier et les devoirs de la classe.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" className={`${andika.variable} ${marelle.variable} ${monof.variable} ${pangolin.variable}`}>
      <body className="font-body antialiased">
        <ClientProviders>
          {children}
        </ClientProviders>
      </body>
    </html>
  );
}
