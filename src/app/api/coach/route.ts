import { NextResponse } from 'next/server';
import { complete, isConfigured } from '@/server/deepseek';
import { allow, isSameSite, parseCoachRequest } from '@/server/guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const INSTRUCTIONS = `You are a No-Limit Hold'em coach talking to a player who is still learning.
Rely only on the facts given about the spot. The numbers come from the app's own engine: never contradict them or invent new ones. If something is not in the facts, say you do not know.
Answer the question first, then give the one or two reasons that matter most. Use plain words, explain any jargon you need, and stay under 120 words. No headings, no lists.
Only discuss poker strategy and this app. Politely decline anything else.`;

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  if (!isSameSite(request.headers)) return fail(403, 'forbidden');
  if (!isConfigured()) return fail(503, 'not-configured');
  const visitor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  if (!allow(visitor)) return fail(429, 'slow-down');
  const body = parseCoachRequest(await request.text());
  if (!body) return fail(400, 'bad-request');
  try {
    const system = body.facts
      ? `${INSTRUCTIONS}\n\nThe spot being discussed:\n${body.facts}`
      : INSTRUCTIONS;
    return NextResponse.json({
      text: await complete([{ role: 'system', content: system }, ...body.turns], 350),
    });
  } catch (error) {
    console.error('Cloud coach failed:', error instanceof Error ? error.message : error);
    return fail(502, 'upstream');
  }
}
