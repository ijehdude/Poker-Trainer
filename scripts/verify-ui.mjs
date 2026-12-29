/**
 * Plays real hands in a real browser at several screen sizes and fails if
 * anything overlaps, runs off the screen, or throws.
 *
 *   npm run build && npm start      (in one terminal)
 *   npm run verify:ui               (in another)
 *
 * Options: BASE_URL (default http://localhost:3000), CHROMIUM_PATH, SECONDS.
 */
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const PLAY_MS = Number(process.env.SECONDS ?? 40) * 1000;
const SIZES = [
  [320, 568],
  [375, 667],
  [390, 844],
  [844, 390],
  [768, 1024],
  [1024, 768],
  [1440, 900],
];

/** Runs in the page: parts of the table that collide or stick out. */
function layoutProblems() {
  const problems = [];
  const nodes = [...document.querySelectorAll('[data-part], main button, header a, header button')]
    .filter((n) => !n.closest('aside, dialog'))
    .map((n) => {
      const r = n.getBoundingClientRect();
      const name = `${n.dataset.part ?? 'button'} "${(n.textContent || n.ariaLabel || '').trim().slice(0, 24)}"`;
      return { n, r, name };
    })
    .filter(({ r }) => r.width > 0 && r.height > 0);
  for (const { n, r, name } of nodes) {
    if (n.closest('.overflow-x-auto')) continue;
    if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
      problems.push(`${name} is off the screen`);
    if (n.matches('button') && n.scrollWidth > n.clientWidth + 1)
      problems.push(`${name} is cut off`);
  }
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const [a, b] = [nodes[i], nodes[j]];
      if (a.n.contains(b.n) || b.n.contains(a.n)) continue;
      if (a.n.closest('.overflow-x-auto') || b.n.closest('.overflow-x-auto')) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 1.5 && h > 1.5) problems.push(`${a.name} overlaps ${b.name}`);
    }
  }
  if (document.documentElement.scrollWidth > innerWidth) problems.push('the page scrolls sideways');
  return problems;
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const results = await Promise.all(
  SIZES.map(async ([width, height]) => {
    const context = await browser.newContext({ viewport: { width, height } });
    // Opponents think ten times faster than usual, so a short run covers more hands.
    await context.addInitScript(() => {
      const wait = window.setTimeout;
      window.setTimeout = (fn, ms, ...rest) => wait(fn, ms / 10, ...rest);
    });
    const page = await context.newPage();
    const problems = new Set();
    page.on('pageerror', (e) => problems.add(`error: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && problems.add(`console: ${m.text()}`));
    const check = async (where) => {
      for (const p of await page.evaluate(layoutProblems)) problems.add(`${where}: ${p}`);
    };

    await page.goto(`${BASE}/play`);
    await page.getByRole('button', { name: 'Deal me in' }).click();
    const next = page.getByRole('button', { name: /^(Next hand|Buy back in)/ });
    const passive = page.getByRole('button', { name: /^(Check|Call)/ });
    const raise = page.getByRole('button', { name: /^(Bet \d|Raise to|All in \d)/ });
    const until = Date.now() + PLAY_MS;
    let hands = 0;
    let turns = 0;
    while (Date.now() < until) {
      await passive.or(next).first().waitFor({ timeout: 20_000 });
      await page.waitForTimeout(260);
      if (await passive.count()) {
        turns++;
        await check('your turn');
        const press = turns % 6 === 5 && (await raise.count()) ? raise : passive;
        await press.click();
      } else {
        await check('hand over');
        // The longest result the game can announce has to fit too.
        const result = page.locator('[data-part=pot]');
        const text = await result.textContent();
        await result.evaluate((n) => {
          n.textContent = 'Maverick wins 1000 with a full house, queens full of sevens';
        });
        await check('longest result');
        await result.evaluate((n, t) => {
          n.textContent = t;
        }, text);
        hands++;
        await next.click();
      }
    }
    await page.waitForTimeout(500);
    const saved = await page.evaluate(
      () => JSON.parse(localStorage.getItem('pt:hands-v2') ?? '[]').length,
    );
    if (saved < hands) problems.add(`played ${hands} hands but only ${saved} were saved`);
    await page.goto(`${BASE}/history`);
    await page
      .waitForFunction((n) => document.querySelectorAll('main li').length === n, saved, {
        timeout: 10_000,
      })
      .catch(() => problems.add(`the Hands page does not list all ${saved} saved hands`));

    for (const path of ['', 'charts', 'stats', 'history', 'drills', 'drills?c=pot-odds']) {
      await page.goto(`${BASE}/${path}`);
      await page.waitForTimeout(500);
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
        problems.add(`/${path} scrolls sideways`);
      if (path.startsWith('drills')) await check(`/${path}`);
      await page
        .getByRole('button', { name: 'Settings' })
        .click({ timeout: 2000 })
        .catch(() => problems.add(`/${path}: Settings cannot be tapped`));
      await page.keyboard.press('Escape');
    }
    await context.close();
    return { size: `${width}×${height}`, hands, turns, problems: [...problems] };
  }),
);
await browser.close();

for (const { size, hands, turns, problems } of results) {
  console.log(`${problems.length ? '✗' : '✓'} ${size}: ${hands} hands, ${turns} decisions`);
  for (const p of problems.slice(0, 12)) console.log(`    ${p}`);
}
process.exitCode = results.some((r) => r.problems.length) ? 1 : 0;
