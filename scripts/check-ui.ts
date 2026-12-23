// Phase 5 UI smoke test: builds the app, serves it, and clicks through Maya's demo story and the
// edge-case students in a real browser. Usage: npm run check:ui
// First time only: npx playwright install chromium
import { chromium } from 'playwright';
import { build, preview } from 'vite';

let failures = 0;
function expect(label: string, ok: boolean, detail = '') {
  if (!ok) failures++;
  console.log(`  ${ok ? '✓' : '✗'} ${label}${detail ? `: ${detail}` : ''}`);
}
async function step(label: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    failures++;
    console.log(`  ✗ ${label} threw: ${(e as Error).message.split('\n')[0]}`);
  }
}

console.log('Building…');
await build({ logLevel: 'error' });
const server = await preview({ preview: { port: 4317, strictPort: false }, logLevel: 'error' });
const base = server.resolvedUrls!.local[0];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const consoleErrors: string[] = [];
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
page.on('pageerror', (e) => consoleErrors.push(e.message));

const go = async (hash: string) => {
  await page.goto(`${base}#${hash}`);
  await page.waitForLoadState('networkidle');
};
const text = async () => (await page.locator('main').innerText()).replace(/\s+/g, ' ');
const has = async (s: string) => (await text()).includes(s);
const viewAs = (name: string) => page.getByRole('combobox').first().selectOption({ label: name });
const dismissToast = async () => {
  const b = page.getByRole('button', { name: 'Dismiss' });
  if (await b.count()) await b.click();
};
/** No "what if" wording and no dashed borders on the current screen. */
async function copyAndStyle(screen: string) {
  const body = await page.locator('body').innerText();
  expect(`${screen}: no "what if" wording`, !/what[\s-]?if/i.test(body));
  const dashed = await page.evaluate(() =>
    [...document.querySelectorAll('*')].filter((el) => {
      const s = getComputedStyle(el);
      return [s.borderTopStyle, s.borderRightStyle, s.borderBottomStyle, s.borderLeftStyle, s.outlineStyle].some(
        (v) => v === 'dashed' || v === 'dotted',
      );
    }).length,
  );
  expect(`${screen}: no dashed lines`, dashed === 0, dashed ? `${dashed} elements` : '');
}

// Start from seed data.
await go('/');
await page.evaluate(() => localStorage.clear());
await page.reload();

console.log('\nEvery screen loads (Maya)');
const SCREENS: [string, string][] = [
  ['/', 'My Records'],
  ['/crosswalk', 'Data Crosswalk'],
  ['/transfer', 'Transfer Credits'],
  ['/progress', 'Degree Progress'],
  ['/planner', 'Pathway Planner'],
  ['/planner/compare', 'Compare plans'],
];
for (const [hash, title] of SCREENS) {
  await step(title, async () => {
    await go(hash);
    expect(`${title} heading`, (await page.getByRole('heading', { level: 1 }).innerText()) === title);
    await copyAndStyle(title);
  });
}

console.log('\nMy Records (demo steps 1 and 3)');
await step('My Records', async () => {
  await go('/');
  expect('Maya finishes in Spring 2029', await has('Projected finish Spring 2029'));
  expect('120 of 120 credits', await has('120 of 120 credits with your plan'));
  expect('Next step: 1 match to review', await has('1 transfer match needs your review'));
  await viewAs('Dev Patel');
  expect("Dev's gap shows as a term off", await has('Spring 2026') && (await has('Term off · no courses this term')));
  await viewAs('Maya Reyes');
});

console.log('\nData Crosswalk');
await step('Data Crosswalk', async () => {
  await go('/crosswalk');
  await page.getByText('M10').first().waitFor();
  expect('Rules M1–M10 listed', (await page.locator('tbody tr').count()) === 10);
  await page.getByRole('button', { name: 'Show raw record' }).click();
  expect('Raw Riverbend transcript shown', await has('riverbend/transcript.json'));
});

console.log('\nTransfer Credits: rejecting CS 160 ripples (demo step 2)');
await step('Transfer Credits', async () => {
  await go('/transfer');
  await page.getByRole('button', { name: 'Reject' }).click();
  expect('Toast confirms the rejection', await page.getByRole('status').filter({ hasText: 'Match rejected' }).isVisible());
  await dismissToast();
  await go('/planner');
  expect('Plan no longer finishes', await has('Projected finish Not yet'));
  expect('Banner says it is short', (await page.getByRole('alert').innerText()).includes('2.67 credits short'));
  await go('/transfer');
  await page.getByRole('button', { name: 'Undo decision' }).click();
  await dismissToast();
  await go('/planner');
  expect('Undo brings back Spring 2029', await has('Projected finish Spring 2029'));
  await go('/transfer');
  await page.getByRole('button', { name: /^Needs review/ }).click();
  expect('Needs review filter shows 1 row', (await page.locator('tbody tr').count()) === 2); // group heading + row
});

console.log('\nPathway Planner: finish by Fall 2028 (demo steps 4–5)');
await step('Finish by', async () => {
  await go('/planner');
  await page.getByLabel('Finish by term').selectOption({ label: 'Fall 2028' });
  await page.getByRole('group', { name: 'Finish by' }).getByRole('button', { name: 'Go' }).click();
  const card = page.getByRole('region', { name: 'AI suggestion' });
  await card.waitFor();
  const t = await card.innerText();
  expect('Suggestion: 3 moves', t.includes('Finish by Fall 2028: 3 moves'));
  expect('Confidence High · 86%', /High\s*·\s*86%/.test(t));
  expect('3 previews on the board', (await page.getByText(/^SUGGESTED · from/).count()) === 3);
  await page.getByRole('button', { name: 'Accept all 3' }).click();
  expect('Finish is now Fall 2028', await has('Projected finish Fall 2028 1 term sooner than original'));
  expect('No issues', await has('No issues found'));
  await dismissToast();
});

console.log('\nCompare (demo step 6)');
await step('Compare', async () => {
  await page.getByRole('button', { name: 'Compare with original →' }).click();
  await page.getByRole('heading', { level: 1, name: 'Compare plans' }).waitFor();
  expect('Finish Spring 2029 → Fall 2028', await has('Spring 2029 → Fall 2028'));
  expect('3 changes listed', await has('Changes (3)'));
  await page.getByRole('button', { name: 'Show as table' }).click();
  expect('Chart table view', (await page.getByRole('columnheader', { name: 'Edited' }).count()) === 1);
});

console.log('\nSave and reload (demo step 7)');
await step('Save', async () => {
  await page.getByLabel('Plan name').fill('Smoke test plan');
  await page.getByRole('button', { name: 'Save as new' }).click();
  await dismissToast();
  await page.reload();
  await go('/planner');
  const options = await page.getByRole('combobox').nth(1).locator('option').allInnerTexts();
  expect('Saved plan survives a reload', options.includes('Smoke test plan'));
});

console.log('\nTake a term off and turn it back on');
await step('Term off', async () => {
  await go('/planner');
  await page.getByRole('combobox').nth(1).selectOption({ label: 'Original plan' });
  await page.getByLabel('Term to take off').selectOption({ label: 'Spring 2028' });
  await page.getByRole('group', { name: 'Take a term off' }).getByRole('button', { name: 'Go' }).click();
  await page.getByRole('region', { name: 'AI suggestion' }).getByRole('button', { name: /^Accept/ }).last().click();
  expect('Off term shows "Turn back on"', await page.getByRole('button', { name: 'Turn back on' }).isVisible());
  await page.getByRole('button', { name: 'Turn back on' }).click();
  expect('Term is back on', (await page.getByRole('button', { name: 'Turn back on' }).count()) === 0);
  await page.getByRole('button', { name: 'Reset to original' }).click();
  await dismissToast();
});

console.log('\nTaylor: drag a course out of an over-max term');
await step('Drag', async () => {
  await viewAs('Taylor Brooks');
  expect('Starts over the limit', (await page.getByRole('alert').innerText()).includes('Spring 2027 is over the credit limit'));
  const handle = page.getByRole('button', { name: 'Drag GEN-2400' });
  await handle.scrollIntoViewIfNeeded();
  const grip = (await handle.boundingBox())!;
  const target = (await page.getByLabel(/^Fall 2027,/).boundingBox())!;
  await page.mouse.move(grip.x + 5, grip.y + 5);
  await page.mouse.down();
  await page.mouse.move(grip.x + 30, grip.y + 30, { steps: 5 });
  // Drop inside the Fall 2027 column at the handle's height, so the drop point is always on screen.
  await page.mouse.move(target.x + 60, Math.max(target.y + 40, grip.y), { steps: 15 });
  await page.mouse.up();
  expect('Toast confirms the move', await page.getByRole('status').filter({ hasText: 'Moved GEN-2400 to Fall 2027' }).isVisible());
  expect('Over-limit problem cleared', !(await has('Spring 2027 is over the credit limit')));
  await page.getByRole('button', { name: 'Undo' }).last().click();
  const back = await page
    .getByRole('alert')
    .filter({ hasText: 'Spring 2027 is over the credit limit' })
    .waitFor({ timeout: 3000 })
    .then(() => true, () => false);
  expect('Undo from the toast restores it', back);
});

console.log('\nChris: schedule unscheduled courses with the move button');
await step('Move button', async () => {
  await viewAs('Chris Alvarez');
  expect('Starts with 2 unscheduled', await has('Unscheduled (2)'));
  // Unscheduled cards have no "Unscheduled" option, so pick a card whose menu lacks it.
  const unscheduledMenus = page.locator('select[aria-label^="Move "]:not(:has(option[value="unscheduled"]))');
  expect('Unscheduled cards have a move button', (await unscheduledMenus.count()) === 2);
  await unscheduledMenus.first().selectOption({ label: 'Summer 2027' });
  expect('One left unscheduled', await has('Unscheduled (1)'));
  await page.getByRole('button', { name: 'Reset to original' }).click();
  await dismissToast();
});

console.log('\nShell');
await step('Shell', async () => {
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  expect('Collapsed sidebar keeps all 5 links', (await page.getByRole('navigation').getByRole('link').count()) === 5);
  await page.getByRole('button', { name: 'Expand sidebar' }).click();
  await page.getByRole('button', { name: 'Reset demo data' }).click();
  expect('Reset asks for a second click', await page.getByRole('button', { name: 'Reset demo data' }).innerText().then((t) => t.includes('Click again')));
  await page.getByRole('button', { name: 'Reset demo data' }).click();
  await viewAs('Maya Reyes');
  const options = await page.getByRole('combobox').nth(1).locator('option').allInnerTexts();
  expect('Reset removes saved plans', !options.includes('Smoke test plan'));
});

console.log('');
expect('No console errors on any screen', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));

await browser.close();
await new Promise<void>((r) => server.httpServer.close(() => r()));
console.log(failures ? `\n✗ ${failures} UI check${failures === 1 ? '' : 's'} failed` : '\n✓ All UI checks passed');
process.exit(failures ? 1 : 0);
