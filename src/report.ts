import { MEANING, Place, STATUSES } from './data.ts';
import { official, site, solid, usable, type Evidence } from './rules.ts';
import type { Result } from './result.ts';

type Change = Result['changes'][number];
const label = (s: Change['to']) => (s ? MEANING[s].label.toLowerCase() : 'nothing on record');
export const title = (c: Pick<Change, 'name' | 'from' | 'to'>) => `${c.name}: ${label(c.from)} to ${label(c.to)}`;

/** Words from the web and from the model, made harmless: no mentions, no HTML, no links of their own. */
export const safe = (s: string) => s.replace(/\s+/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/([\\`*_[\]#|~])/g, '\\$1').replace(/@/g, '@\u200b').replace(/https?:\/\//g, '').trim();
const link = (e: Evidence) => (usable(e.url) ? `[${safe(e.publisher)}](${new URL(e.url).href.replace(/[()]/g, (c) => (c === '(' ? '%28' : '%29'))})` : safe(e.publisher));
const seen = { found: 'read on the page', missing: 'not found on the page', closed: 'page would not open for the checker' };

/** The sources that end up in a record: official ones first, then one page for every outlet. */
export const sources = (evidence: Evidence[]) => solid(evidence)
	.toSorted((a, b) => +official(b.url) - +official(a.url) || +(b.seen === 'found') - +(a.seen === 'found'))
	.filter((e, i, all) => all.findIndex((o) => site(o.url) === site(e.url)) === i).slice(0, 4).map((e) => ({ name: e.publisher, url: e.url }));

export function changed(c: Change, map: string, day: string): Place | null {
	if (!c.to) return null;
	if (!STATUSES.includes(c.to)) throw new Error(`Unknown status ${c.to}`);
	const { tag, since, lead, text } = c.look;
	return Place.parse({ code: c.code, map, name: c.name, status: c.to, tag: tag.slice(0, 32).trim(), date: since || 'Date unknown', lead, ...(text && { text }), sources: sources(c.evidence), checked: day });
}

export function issue(c: Pick<Change, 'name' | 'why' | 'evidence' | 'from'> & Partial<Pick<Change, 'to' | 'look'>>, { day, model }: Pick<Result, 'day' | 'model'>, compare?: string) {
	return [
		c.look && compare ? `**${safe(c.look.lead)}**\n\n${safe(c.look.text)}` : `The record says **${label(c.from)}**.`,
		safe(c.why),
		...(c.evidence.length ? ['### Sources', c.evidence.map((e) => `- ${link(e)}${e.published ? `, ${safe(e.published)}` : ''}: “${safe(e.quote)}” (${seen[e.seen ?? 'closed']})`).join('\n')] : []),
		...(compare ? ['### If this is right', `[Look at the change](${compare}), open a pull request there and merge it. That closes this issue.`] : ['### What to do', 'Read the sources. If the record needs a change, edit its file in `data`. Then close this issue.']),
		`Checked on ${day} by ${safe(model)}. It can be wrong.`
	].join('\n\n') + '\n';
}
