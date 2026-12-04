import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { buildPlan } from '../app/src/data/plan.js';

// The browser and local mentor use the same source. Keep the archived PDF unchanged.
const root = new URL('../', import.meta.url);
const script = await readFile(new URL('study-days-data.js', root), 'utf8');
const archive = JSON.parse(script.slice(script.indexOf('{'), script.lastIndexOf('}') + 1));
const plan = buildPlan(archive);
const target = new URL('tracker/curriculum-v2.json', root);
await writeFile(target, JSON.stringify(plan, null, 2) + '\n');
console.log(`Curriculum v${plan.version}: ${plan.days.length} core sessions, ${plan.optionalDays.length} optional → ${fileURLToPath(target)}`);
