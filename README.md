# Poker Trainer

A No-Limit Texas Hold'em trainer. You play five-handed against four opponents with different habits.
After every decision you see how good it was, what each option was worth, and which hands your
opponent was likely to have.

Built with Next.js, React, TypeScript, Tailwind and Zustand. Everything runs in the browser: no
account, no database, no API keys.

## What is in it

- **Play.** Full hands with blinds, side pots and all-ins against Nit, Solid, Maniac, Caller and
  Regular opponents. See your chance of winning before you act, or turn the numbers off.
- **Coach.** Each decision gets a verdict (best, good, inaccurate, mistake, blunder), a plain
  explanation, and a grid of what the opponent can hold. Ask follow-up questions.
- **Drills.** Endless fresh spots in six categories, from opening hands to river calls.
- **Charts.** Opening hands by position, and how to respond when someone raises first.
- **Hands.** Step through any saved hand again, with everyone's cards face up if you like.
- **Stats.** Accuracy by street, results, and your most expensive habits, each linked to a drill.

It works on phones (upright or sideways), tablets and desktops, installs as an app, and can be
played with the keyboard: `F` fold, `C` check or call, `R` bet or raise, `1` to `4` bet sizes, arrow
keys to adjust, `Space` for the next hand.

## Run it

Needs Node 20 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

| Command               | What it does                                                         |
| --------------------- | -------------------------------------------------------------------- |
| `npm run dev`         | Development server                                                   |
| `npm run build`       | Production build                                                     |
| `npm start`           | Serve the production build                                           |
| `npm test`            | Engine, coach, saved-data and API tests                              |
| `npm run verify:ui`   | Play hands in a real browser at seven screen sizes and check layout  |
| `npm run typecheck`   | TypeScript                                                           |
| `npm run lint`        | ESLint                                                               |
| `npm run format`      | Prettier                                                             |
| `npm run gen:preflop` | Recompute the 169×169 preflop table (about 20 seconds)               |
| `npm run gen:icons`   | Redraw the app icons                                                 |

`verify:ui` needs the app running, plus a browser from `npx playwright install chromium`.

## Cloud coach (optional)

The offline coach is the default and is free. The cloud coach answers open questions through
DeepSeek, using the same numbers the app shows you. To enable it, copy `.env.example` to `.env.local`
and set the key, then pick **Cloud** in Settings.

| Variable            | Needed | Purpose                          |
| ------------------- | ------ | -------------------------------- |
| `DEEPSEEK_API_KEY`  | No     | Turns the cloud coach on         |
| `DEEPSEEK_BASE_URL` | No     | A different API address          |
| `DEEPSEEK_MODEL`    | No     | Defaults to `deepseek-flash`     |

The key stays on the server. The route only answers requests from the app's own pages, limits their
size, and allows 12 questions a minute per visitor. That limit is kept in memory per server instance,
so treat it as a speed bump and also set a spending limit in your DeepSeek account. If the cloud coach
does not answer, the app says so and uses the offline coach.

## How the coach decides

1. **Ranges.** Every opponent starts with all possible hands. Each action they take narrows that down,
   using the same rules the opponent actually plays by. The coach never sees their cards.
2. **Value.** For each option it works out who folds, who calls and who raises, then how often you win
   against the hands that continue. After the flop it counts every possible run-out.
3. **Later streets.** Future betting is estimated with a small adjustment that was fitted by replaying
   sampled hands against the same opponents.
4. **Verdict.** The gap between your choice and the best one, compared with the size of the pot.

Before anyone has raised, standard opening charts decide which hands to play.

**What it is not.** This is not a solver. The advice is tuned to these opponents, so it exploits their
habits and does not aim for perfect balance. Values on the river are close to exact; on the flop, and
with several players in the pot, they are estimates and tend to understate big hands.

## Layout of the code

```
src/engine/      Cards, rules, opponents, ranges, analysis, drills, charts. No React.
src/coach/       Turns an analysis into words, offline or through the cloud
src/server/      DeepSeek client and request checks (server only)
src/workers/     Runs the engine off the main thread
src/store/       Settings, table, current hand, drill progress
src/lib/         Saved hands, statistics, storage, sound
src/components/  Table, coach panels, shared controls
src/app/         Pages and the /api/coach route
scripts/         Table and icon generators, browser check
```

Saved data lives in this browser's local storage under `pt:`. Hands from version 1 are left alone but
not shown, because their verdicts were calculated incorrectly.

## Deploy

Import the repository at [vercel.com/new](https://vercel.com/new); no settings are needed. Pushes to
`main` then deploy automatically. The short code in the header is the live version.

For study and entertainment. No real money is involved.
