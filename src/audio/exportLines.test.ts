/**
 * Not a check: with EXPORT_LINES=path set, writes every spoken line (who,
 * text, clip key) as JSON, for scripts/voices/record.py. Skipped otherwise.
 */
import { it } from 'vitest';
import { DEVI } from '../content/devi';
import { IQBAL } from '../content/iqbal';
import { LAKSHMI } from '../content/lakshmi';
import { PRIYA } from '../content/priya';
import { RAMESH } from '../content/ramesh';
import { RAO } from '../content/rao';
import { STORY_CUSTOMERS } from '../sim/customers';
import { clipKey } from './clipKey';

const out = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.EXPORT_LINES;
it.skipIf(!out)('exports the spoken lines', async () => {
  const fs = 'node:fs';
  const { writeFileSync } = (await import(/* @vite-ignore */ fs)) as { writeFileSync(path: string, data: string): void };
  const seen = new Map<string, { key: string; who: string; text: string }>();
  const add = (text: string, who: string) => seen.set(clipKey(text, who), { key: clipKey(text, who), who, text });
  for (const d of [DEVI, IQBAL, LAKSHMI, PRIYA, RAMESH, RAO])
    for (const line of Object.values(d.lines)) {
      add(line.text, line.speaker);
      for (const t of Object.values(line.as ?? {})) if (t) add(t, line.speaker);
    }
  for (const c of STORY_CUSTOMERS) add(c.objection, c.name);
  add('Hello, like this?', 'Lakshmi');
  writeFileSync(out!, JSON.stringify([...seen.values()], null, 1));
});
