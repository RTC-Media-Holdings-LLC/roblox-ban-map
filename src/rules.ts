import type { Status } from './data.ts';

/** What one look at a place came back with. */
export interface Evidence { publisher: string; url: string; quote: string; published: string | null; /** Whether the quote is really on the page. 'closed' when the page would not open for us. */ seen?: 'found' | 'missing' | 'closed' }
export interface Look { status: Status | 'none' | 'unclear'; evidence: Evidence[] }

/** Governments, courts and Roblox itself. Told by the address, so the model has no say in it. */
const OFFICIAL = /(^|\.)((gov|gob|gouv|gub|govt)(\.[a-z]{2})?|go\.(id|kr|jp|th|ke|tz|ug)|europa\.eu|myfloridalegal\.com|roblox\.com)$/;
/** Sites that repeat others, sell a way around a ban, or look for clients. They can point the way, but prove nothing. */
const WEAK = /vpn|proxy|unblock|wiki|fandom|reddit|quora|tiktok|youtube|facebook|instagram|threads\.|lawsuit|lawfirm|injury|classaction|coupon|bloxdownload|medium\.com|blogspot|substack/;

const host = (url: string) => new URL(url).hostname.toLowerCase().replace(/^www\./, '');
/** The name a site is registered under, so two pages of one paper count once. */
export function site(url: string) {
	const parts = host(url).split('.');
	return parts.slice(parts.length > 2 && /^(co|com|net|org|gov|gob|gouv|ac|edu)$/.test(parts.at(-2)!) ? -3 : -2).join('.');
}
export const official = (url: string) => OFFICIAL.test(host(url));
export const weak = (url: string) => !official(url) && WEAK.test(host(url));

export const usable = (url: string) => URL.canParse(url) && new URL(url).protocol === 'https:';
/** Sources that carry weight: a real address, not weak, and not missing the words they were quoted for. */
export const solid = (evidence: Evidence[]) => evidence.filter((e) => usable(e.url) && !weak(e.url) && e.seen !== 'missing');

/**
 * Whether a new status may be proposed. Two looks that know nothing of each other must agree, at least one quote must
 * have been read on its page, and it takes one official source or two different outlets.
 */
export function agreed(first: Look, second: Look): { ok: boolean; why: string } {
	if (first.status === 'unclear' || second.status === 'unclear') return { ok: false, why: 'The sources do not settle it.' };
	if (first.status !== second.status) return { ok: false, why: `The two looks disagree: ${first.status} and ${second.status}.` };
	const good = solid([...first.evidence, ...second.evidence]);
	if (!good.some((e) => e.seen === 'found')) return { ok: false, why: 'None of the quotes could be read on its page.' };
	const outlets = new Set(good.map((e) => site(e.url)));
	if (good.some((e) => official(e.url))) return { ok: true, why: 'Two looks agree, with an official source.' };
	if (outlets.size > 1) return { ok: true, why: `Two looks agree, with ${outlets.size} outlets.` };
	return { ok: false, why: 'Only one outlet reports it, and it is not official.' };
}
