'use client';

/** Talks to our own /api/coach route. The DeepSeek key never leaves the server. */

import type { Analysis, Grade } from '@/engine/analyze';
import { prettyCards } from '@/engine/cards';
import { STYLES } from '@/engine/policy';
import { bigBlinds, handName, optionLabel, percent, POSITION_NAMES } from './explain';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

/** Everything the model may rely on, as plain facts. */
export function describeSpot(a: Analysis, g: Grade): string {
  const v = a.villains[a.focus];
  return [
    `Street: ${a.street}. Blinds 1/${a.bb}.`,
    `Hero holds ${prettyCards(a.hero)} (${handName(a)}) in ${POSITION_NAMES[a.position]}, ${a.inPosition ? 'in' : 'out of'} position.`,
    a.board.length > 0 ? `Board: ${prettyCards(a.board)}.` : 'No board yet.',
    `Pot ${a.pot}, ${a.toCall} to call.${a.toCall > 0 ? ` Break-even equity ${percent(a.need)}.` : ''}`,
    `Hero wins about ${percent(a.equity)} against the opponents' estimated ranges.`,
    v
      ? `Main opponent: ${v.name}, a ${STYLES[v.style].name} (${STYLES[v.style].blurb}) with about ${percent(v.width)} of hands left.`
      : '',
    v?.mix
      ? `Their range: ${percent(v.mix.strong)} two pair or better, ${percent(v.mix.topPair)} top pair or overpair, ${percent(v.mix.pair)} smaller pairs, ${percent(v.mix.draw)} draws, ${percent(v.mix.air)} nothing.`
      : '',
    `Options by expected value: ${a.options.map((o) => `${optionLabel(o, a)} ${bigBlinds(o.ev)}`).join(', ')}.`,
    `Hero chose: ${optionLabel(a.options[g.chosen]!, a)}. Verdict: ${g.verdict}, giving up ${bigBlinds(g.loss)}.`,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Null when the cloud coach is off, unreachable, or out of budget. */
export async function askCloud(
  facts: string | null,
  turns: readonly ChatTurn[],
): Promise<string | null> {
  try {
    const response = await fetch('/api/coach', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ facts, turns: turns.slice(-6) }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { text?: string };
    return data.text ?? null;
  } catch {
    return null;
  }
}
