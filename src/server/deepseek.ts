import 'server-only';

export interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export const isConfigured = (): boolean => Boolean(process.env.DEEPSEEK_API_KEY);

/** One chat completion. Throws on any upstream problem. */
export async function complete(messages: readonly Message[], maxTokens: number): Promise<string> {
  const base = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com';
  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL || 'deepseek-flash',
      // Short coaching answers do not need the slower, dearer thinking mode.
      thinking: { type: 'disabled' },
      messages,
      max_tokens: maxTokens,
      temperature: 0.4,
      stream: false,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`DeepSeek responded ${response.status}`);
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('DeepSeek returned nothing');
  return text;
}
