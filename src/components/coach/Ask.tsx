'use client';

import { type FormEvent, useEffect, useRef, useState } from 'react';
import { askCloud, type ChatTurn, describeSpot } from '@/coach/cloud';
import { answerOffline } from '@/coach/explain';
import type { Analysis, Grade } from '@/engine/analyze';
import { Button } from '@/components/ui/Button';
import { useSettings } from '@/store/settings';

const QUICK = ['What can they have?', 'What are my odds?', 'Which bet size?'];

/** Questions about one decision. Resets when the decision changes. */
export function Ask({ analysis, grade }: { analysis: Analysis; grade: Grade }) {
  const cloud = useSettings((s) => s.coachMode === 'cloud');
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const spot = useRef(analysis);

  useEffect(() => {
    spot.current = analysis;
    setTurns([]);
    setNote(null);
    setBusy(false);
  }, [analysis]);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || busy) return;
    const next: ChatTurn[] = [...turns, { role: 'user', content: q }];
    setTurns(next);
    setText('');
    setNote(null);
    let answer: string | null = null;
    if (cloud) {
      setBusy(true);
      // Six turns at most, and the first one kept has to be a question.
      answer = await askCloud(describeSpot(analysis, grade), next.slice(-5));
      if (spot.current !== analysis) return;
      setBusy(false);
      if (!answer) setNote('The cloud coach did not answer, so this is the offline coach.');
    }
    setTurns([
      ...next,
      { role: 'assistant', content: answer ?? answerOffline(q, analysis, grade) },
    ]);
  };

  return (
    <section className="space-y-3 border-t border-rule pt-4" aria-label="Ask the coach">
      {turns.map((t, i) => (
        <p
          key={i}
          className={t.role === 'user' ? 'font-semibold' : 'whitespace-pre-line text-ink-soft'}
        >
          {t.content}
        </p>
      ))}
      {busy && <p className="text-ink-soft">Thinking…</p>}
      {note && <p className="text-[0.9375rem] text-verdict-mistake">{note}</p>}
      {turns.length === 0 && (
        <div className="flex flex-wrap gap-1.5">
          {QUICK.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => void ask(q)}
              className="min-h-10 rounded-lg bg-sheet px-3 text-[0.9375rem] font-semibold hover:bg-rule"
            >
              {q}
            </button>
          ))}
        </div>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void ask(text);
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={400}
          aria-label="Ask about this hand"
          placeholder="Ask about this hand"
          className="min-h-11 min-w-0 flex-1 rounded-lg bg-paper px-3 ring-1 ring-inset ring-rule placeholder:text-ink-faint"
        />
        <Button type="submit" disabled={busy || !text.trim()}>
          Ask
        </Button>
      </form>
    </section>
  );
}
