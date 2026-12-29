/** Makes everything that follows from the records: data/all.json, data/places.csv, the map, and the lists in the README. */
import { readFileSync, writeFileSync } from 'node:fs';
import { MEANING, STATUSES, file, load } from './data.ts';
import { draw } from './map.ts';

const places = load(), checked = places.map((p) => p.checked).sort().at(-1)!;
const cell = (s: string) => (/[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s);
writeFileSync('data/all.json', JSON.stringify({ checked, places }, null, '\t') + '\n');
writeFileSync('data/places.csv', [['code', 'name', 'status', 'what', 'when', 'checked', 'source'], ...places.map((p) => [p.code, p.name, p.status, p.tag, p.date, p.checked, p.sources[0].url])].map((row) => row.map(cell).join(',')).join('\n') + '\n');
writeFileSync('assets/map.svg', draw(places));

const day = new Date(`${checked}T12:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });
const link = (p: (typeof places)[number]) => `<a href="${file(p.code)}">${p.name.replaceAll(' ', '&nbsp;')}</a>`;
const parts: Record<string, string> = {
	// Written as HTML, because only that keeps an icon and its name on one line.
	now: `Last checked on ${day}.\n\n<table>\n<tr><th align="left">Status</th><th align="left">Places</th></tr>\n${STATUSES.map((s) => { const here = places.filter((p) => p.status === s); return `<tr>\n<td nowrap><img src="assets/${s}.svg" width="16" alt="">&nbsp;&nbsp;<b>${MEANING[s].label}</b> (${here.length})</td>\n<td>${here.map(link).join(', ') || 'None'}</td>\n</tr>`; }).join('\n')}\n</table>`,
	means: STATUSES.map((s) => `- **${MEANING[s].label}:** ${MEANING[s].means}.`).join('\n')
};
let readme = readFileSync('README.md', 'utf8');
for (const [name, text] of Object.entries(parts)) {
	const spot = new RegExp(`(<!-- ${name} -->\\n)[\\s\\S]*?(<!-- /${name} -->)`);
	if (!spot.test(readme)) throw new Error(`README.md has no place for "${name}"`);
	readme = readme.replace(spot, (_, a, z) => `${a}${text}\n${z}`);
}
writeFileSync('README.md', readme);
console.log(`${places.length} places, last checked ${checked}`);
