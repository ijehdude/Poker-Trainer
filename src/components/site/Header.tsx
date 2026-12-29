'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { SettingsIcon, SuitIcon } from '@/components/ui/icons';
import { cn } from '@/lib/cn';
import { SettingsDialog } from './SettingsDialog';

const LINKS = [
  ['/play', 'Play'],
  ['/drills', 'Drills'],
  ['/charts', 'Charts'],
  ['/history', 'Hands'],
  ['/stats', 'Stats'],
] as const;

/** One row at every width, so it never competes with the action buttons. */
export function Header() {
  const path = usePathname();
  const [settings, setSettings] = useState(false);
  const onCloth = path === '/' || path.startsWith('/play') || path.startsWith('/drills');
  const build = process.env.NEXT_PUBLIC_COMMIT;
  return (
    <header
      className={cn(
        'safe-top shrink-0',
        onCloth ? 'bg-cloth-deep text-white' : 'border-b border-rule bg-paper text-ink',
      )}
    >
      <div className="mx-auto flex h-[3.25rem] max-w-[100rem] items-center gap-1 px-2 sm:px-4">
        <Link
          href="/"
          className="flex h-11 items-center gap-2 rounded-lg px-1.5 font-sign text-xl font-extrabold"
          aria-label="Poker Trainer, home"
        >
          <span
            className={cn(
              'grid h-8 w-8 place-items-center rounded-full',
              onCloth ? 'bg-white text-cloth-deep' : 'bg-cloth text-white',
            )}
          >
            <SuitIcon suit={3} className="h-[1.1rem] w-[1.1rem]" />
          </span>
          <span className="hidden sm:inline">Poker Trainer</span>
        </Link>
        <nav aria-label="Main" className="flex min-w-0 flex-1 sm:ml-4">
          {LINKS.map(([href, name]) => {
            const here = path.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={here ? 'page' : undefined}
                className={cn(
                  'relative flex h-11 items-center rounded-lg px-[clamp(0.2rem,1.6vw,0.9rem)] font-sign text-[clamp(0.9375rem,4.6vw,1.125rem)] font-bold transition-colors',
                  onCloth
                    ? here
                      ? 'text-white'
                      : 'text-cloth-mist hover:text-white'
                    : here
                      ? 'text-ink'
                      : 'text-ink-soft hover:text-ink',
                  here &&
                    'after:absolute after:inset-x-[clamp(0.2rem,1.6vw,0.9rem)] after:bottom-1 after:h-[3px] after:rounded after:bg-chip',
                )}
              >
                {name}
              </Link>
            );
          })}
        </nav>
        {build && (
          <span
            className={cn(
              'hidden text-xs lg:inline',
              onCloth ? 'text-cloth-mist' : 'text-ink-faint',
            )}
            title="Live version"
          >
            {build}
          </span>
        )}
        <button
          type="button"
          onClick={() => setSettings(true)}
          aria-label="Settings"
          className={cn(
            'grid h-11 w-11 shrink-0 place-items-center rounded-lg',
            onCloth ? 'hover:bg-white/10' : 'hover:bg-sheet',
          )}
        >
          <SettingsIcon />
        </button>
      </div>
      <SettingsDialog open={settings} onClose={() => setSettings(false)} />
    </header>
  );
}
