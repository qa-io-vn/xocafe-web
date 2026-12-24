import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { test, expect } from './fixtures.js';
import { root } from './endpoint-helpers.js';
import { pxToRem, strip } from '../../scripts/css.mjs';

/* The build's px -> rem step (scripts/css.mjs). ISTQB: boundary values around 4 px, partitions of where a length can stand. */
test.describe('unit: pxToRem', () => {
  for (const [from, to] of [
    ['a { width: 4px }', 'a { width: 0.25rem }'],
    ['a { width: 3.5px }', 'a { width: 3.5px }'],
    ['a { width: 16px; height: .5px }', 'a { width: 1rem; height: .5px }'],
    ['a { margin: -56px 0 -2px }', 'a { margin: -3.5rem 0 -2px }'],
    ['a { width: calc(50% - 116px) }', 'a { width: calc(50% - 7.25rem) }'],
    ['a { width: min(16.5px, 1.32vw) }', 'a { width: min(1.03125rem, 1.32vw) }'],
    ['@media (min-width: 900px) { a { top: 80px } }', '@media (min-width: 900px) { a { top: 5rem } }'],
    ['@media (max-height: 480px) and (orientation: landscape) { a { top: 8px } }', '@media (max-height: 480px) and (orientation: landscape) { a { top: 0.5rem } }'],
    ["a { background: url('art/x-16px.svg') }", "a { background: url('art/x-16px.svg') }"],
  ]) {
    test(from, () => expect(pxToRem(from)).toBe(to));
  }
  test('comments and blank lines are left at home', () => {
    expect(strip('/* a\n b */\n\na { top: 0 }\n\n  b { top: 0 }\n')).toBe('a { top: 0 }\nb { top: 0 }\n');
  });
  test('the published stylesheet keeps every breakpoint of the source and names no outside host', async () => {
    const src = await readFile(path.join(root, 'src', 'css', 'main.css'), 'utf8');
    const out = await readFile(path.join(root, 'dist', 'assets', 'main.css'), 'utf8');
    const media = (s) => s.match(/@media[^{]*/g).map((m) => m.trim());
    expect(media(out)).toEqual(media(src));
    expect(out).not.toMatch(/https?:|@import/);
    expect(out.match(/font-display: swap/g)).toHaveLength(12);
  });
});
