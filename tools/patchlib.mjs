// Dev helper: apply [old,new] replacements to a file; reports snippets that are not found exactly once.
import { readFileSync, writeFileSync } from 'node:fs';
export function patch(file, pairs) {
  let text = readFileSync(file, 'utf8');
  let bad = 0;
  for (const [a, b] of pairs) {
    const n = text.split(a).length - 1;
    if (n !== 1) { console.error(`FAIL (${n} matches) in ${file}: ${a.slice(0, 80).replace(/\n/g, '\n')}`); bad++; continue; }
    text = text.replace(a, () => b);
  }
  writeFileSync(file, text);
  console.log(`${file}: ${pairs.length - bad}/${pairs.length} applied`);
}
