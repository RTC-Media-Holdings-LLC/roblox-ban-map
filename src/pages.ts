import type { Evidence } from './rules.ts';

const plain = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[‘’‚‛′`]/g, "'").replace(/[“”„‟«»″]/g, '"').replace(/[‐-―−]/g, '-').replace(/[\s\u00a0\u200b-\u200f\ufeff]+/g, ' ').trim();
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…' };
const decode = (s: string) => s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) => (dec || hex ? String.fromCodePoint(Math.min(parseInt(dec ?? hex, dec ? 10 : 16), 0x10ffff)) : (NAMED[name] ?? all)));

/** What a reader would see on a page, without its tags. */
export const words = (html: string) => plain(decode(html.replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<\/?(a|b|i|em|strong|span|u|mark|sup|sub)\b[^>]*>/gi, '').replace(/<[^>]+>/g, ' ')));

/** Whether a page has a quote. A quote with … in it counts when every part of it is there. */
export function has(html: string, quote: string) {
	const text = words(html), parts = plain(quote).split(/\s*(?:\.\.\.|…|\[[^\]]*\])\s*/).map((p) => p.replace(/^["']|["'.,]$/g, '')).filter((p) => p.length > 11);
	return parts.length > 0 && parts.every((p) => text.includes(p));
}

const pages = new Map<string, Promise<string | null>>();
async function open(url: string): Promise<string | null> {
	try {
		if (!url.startsWith('https://')) return null;
		const r = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; roblox-ban-map)', accept: 'text/html' } });
		if (!r.ok || !/html|text\/plain/.test(r.headers.get('content-type') ?? '')) return null;
		const text = (await r.text()).slice(0, 5_000_000);
		// A page that is nearly empty is a wall or needs scripts: it says nothing about the quote.
		return words(text).length > 600 ? text : null;
	} catch { return null; }
}

/** Reads every quoted page and notes whether the quote is on it. */
export const read = (evidence: Evidence[]): Promise<Evidence[]> => Promise.all(evidence.map(async (e) => {
	if (!pages.has(e.url)) pages.set(e.url, open(e.url));
	const html = await pages.get(e.url)!;
	return { ...e, seen: html === null ? 'closed' : has(html, e.quote) ? 'found' : 'missing' } as const;
}));
