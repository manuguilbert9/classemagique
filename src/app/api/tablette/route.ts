import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getStudentById } from '@/services/students';
import { getScoresForUser, persistResult } from '@/services/scores-server';
import { inP3, parseP3Config, resolveP3, canOpen } from '@/lib/p3-selection';
import { SESSION_COOKIE, sessionIsCurrent } from '@/lib/p3-session';
import { parisDate } from '@/lib/homework-period';
import { exercicesAdaptesAuxNiveaux } from '@/lib/mise-en-avant';
import { getSkillBySlug } from '@/lib/skills';
import { PROTOCOL, schoolProfile, type Snapshot } from '@/lib/tablet/model';
import type { Payload } from '@/lib/result-outbox';

export const dynamic = 'force-dynamic';
const headers = {'Cache-Control':'private, no-store', 'X-Content-Type-Options':'nosniff'};
function reply(body: object, status = 200) { return NextResponse.json(body, {headers, status}); }

// Cette sonde publique ne donne aucun renseignement sur la session de l'appareil.
export function GET() { return reply({protocol: PROTOCOL}); }

const identity = z.string().min(1).max(128).regex(/^[A-Za-z0-9._-]+$/);
const envelope = z.object({
  action: z.enum(['sync', 'score']), userId: identity, protocol: z.number(), data: z.unknown().optional(),
  progressDay:z.string().optional(),
}).strict();
const score = z.object({
  sessionId:z.string().uuid(), userId:identity, context:z.literal('classroom'),
  skill:z.string().regex(/^[a-z0-9-]{1,80}$/), score:z.number().finite().min(0).max(100),
  completedAt:z.number().int().positive(),
  details:z.array(z.object({
    question:z.string(), userAnswer:z.string(), correctAnswer:z.string(),
    status:z.enum(['correct','corrected','incorrect','completed']),
  }).passthrough()).max(250).optional(),
  metadata:z.object({}).passthrough().optional(),
  numberLevelSettings:z.object({}).passthrough().optional(),
  countSettings:z.object({}).passthrough().optional(),
  calculationSettings:z.object({}).passthrough().optional(),
  currencySettings:z.object({}).passthrough().optional(),
  calculationState:z.object({}).passthrough().optional(),
}).strict();

// Point d'entrée stable entre deux publications. Le code de connexion ne transite
// que dans le formulaire habituel. La file d'attente n'est pas une authentification.
export async function POST(request: NextRequest) {
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return reply({}, 403);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply({}, 415);
  if (Number(request.headers.get('content-length')) > 256000) return reply({}, 413);
  let input;
  try {
    const raw = await request.text();
    if (raw.length > 256000) return reply({}, 413);
    input = envelope.parse(JSON.parse(raw));
  } catch { return reply({}, 400); }
  if (input.protocol !== PROTOCOL) return reply({}, 409);
  const config = parseP3Config(process.env.CLASSE_MAGIQUE_P3);
  if (!config) return reply({}, 501);
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const { userId } = input;
  const now = Date.now();
  if (!token || !sessionIsCurrent(config.sessionKey, userId, token, now)) return reply({}, 401);
  if (userId === config.teacher) return reply({}, 403);
  const day = parisDate(new Date(now));
  const period = inP3(day) ? resolveP3(config, userId) : null;

  if (input.action === 'score') {
    const parsed = score.safeParse(input.data);
    if (!parsed.success) return reply({}, 422);
    const data = parsed.data;
    const when = data.completedAt;
    if (data.userId !== userId || !getSkillBySlug(data.skill) ||
        when > now + 300000) return reply({}, 422);
    // Une séance réalisée avant un changement de période garde sa date réelle.
    const selection = inP3(parisDate(new Date(when))) ? resolveP3(config, userId) : null;
    if (!canOpen(selection, data.skill)) return reply({}, 422);
    const result = await persistResult(data as Payload);
    if (!result.success) return reply({}, 503);
    return reply({success:true, sessionId:data.sessionId, nuggetsEarned:result.nuggetsEarned});
  }

  const student = await getStudentById(userId);
  if (!student || student.id !== userId) return reply({}, 503);
  let featured = student.misEnAvant ?? (period ? [] : Object.keys(student.enabledSkills ?? {}).filter(slug => student.enabledSkills?.[slug]));
  if (!period && student.misEnAvantUpdatedAt !== day &&
      Number(new Intl.DateTimeFormat('fr-FR',{hour:'2-digit', timeZone:'Europe/Paris', hourCycle:'h23'}).format(now)) >= 17) {
    const adapted = exercicesAdaptesAuxNiveaux(student.niveauxParDomaine);
    if (adapted.length) featured = adapted;
  }
  const scores = input.progressDay === day ? [] : await getScoresForUser(student.id);
  const completed = scores.filter(item => canOpen(period, item.skill) && parisDate(new Date(item.createdAt)) === day);
  const snapshot: Snapshot = {
    protocol: PROTOCOL, day, received: now, expires: Number(token.split('.')[0]),
    student:schoolProfile(student, featured, period), period, completed:[...new Set(completed.map(item => item.skill))],
  };
  return reply({snapshot});
}
