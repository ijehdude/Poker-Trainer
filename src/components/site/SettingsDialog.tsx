'use client';

import type { ReactNode } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { play } from '@/lib/sound';
import { type Motion, useSettings } from '@/store/settings';

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex min-h-[3.25rem] cursor-pointer items-center justify-between gap-6 border-b border-rule py-2.5 last:border-0">
      <span>
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-[0.9375rem] text-ink-soft">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

function Switch({ checked, onChange }: { checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <span className="relative inline-flex shrink-0">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer h-7 w-12 cursor-pointer appearance-none rounded-full bg-ink-faint transition-colors checked:bg-cloth"
      />
      <span className="pointer-events-none absolute left-1 top-1 h-5 w-5 rounded-full bg-white transition-transform peer-checked:translate-x-5" />
    </span>
  );
}

export function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useSettings();
  return (
    <Dialog open={open} onClose={onClose} title="Settings">
      <Row label="Numbers before you act" hint="Your chance of winning and the price of a call">
        <Switch checked={s.liveNumbers} onChange={(liveNumbers) => s.update({ liveNumbers })} />
      </Row>
      <Row
        label="Coach"
        hint={
          s.coachMode === 'cloud'
            ? 'Your questions and the hand are sent to DeepSeek'
            : 'Runs on this device, free'
        }
      >
        <select
          className="select"
          value={s.coachMode}
          onChange={(e) => s.update({ coachMode: e.target.value as 'offline' | 'cloud' })}
        >
          <option value="offline">Offline</option>
          <option value="cloud">Cloud (DeepSeek)</option>
        </select>
      </Row>
      <Row label="Four-color deck" hint="Green clubs and blue diamonds make flushes easy to spot">
        <Switch
          checked={s.fourColorDeck}
          onChange={(fourColorDeck) => s.update({ fourColorDeck })}
        />
      </Row>
      <Row label="Sound">
        <Switch
          checked={s.soundEnabled}
          onChange={(soundEnabled) => {
            s.update({ soundEnabled });
            if (soundEnabled) play('chips');
          }}
        />
      </Row>
      <Row label="Animation">
        <select
          className="select"
          value={s.motion}
          onChange={(e) => s.update({ motion: e.target.value as Motion })}
        >
          <option value="system">Follow my device</option>
          <option value="on">On</option>
          <option value="off">Off</option>
        </select>
      </Row>
      <p className="py-4 text-[0.9375rem] text-ink-soft">
        Opponents and stack size are chosen when you open a new table. Version{' '}
        {process.env.NEXT_PUBLIC_COMMIT}.
      </p>
    </Dialog>
  );
}
