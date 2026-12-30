import worker from '@/lib/tablet/worker.cjs';

// Le déploiement autonome ne copie pas toujours les fichiers de public.
// Servir le script depuis la même compilation que la page et son protocole.
export const dynamic = 'force-dynamic';

export function GET() {
  return new Response(worker, {headers: {
    'Content-Type': 'text/javascript; charset=utf-8',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Service-Worker-Allowed': '/tablette',
    'X-Content-Type-Options': 'nosniff',
  }});
}
