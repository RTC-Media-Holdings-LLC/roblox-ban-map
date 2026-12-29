import type { Place } from './data.ts';
import type { Seen } from './network.ts';

/** The tests disagree with the record: open where it is said to be blocked, or the other way round. */
export const odd = (p: Pick<Place, 'status'>, s?: Seen) => !!s && ((p.status === 'blocked' && s.verdict === 'open') || (p.status !== 'blocked' && s.verdict === 'blocked'));

/** The day the checker last looked at each place, whether or not it could settle anything. In data/looked.json. */
export type Looked = Record<string, string>;

/** Whose turn it is: the longest unseen first. A few that the network tests disagree with may jump the queue, once every five days each. */
export function queue(places: Place[], seen: Record<string, Seen>, looked: Looked, count: number, day: string): Place[] {
	const last = (p: Place) => looked[p.code] ?? '';
	const old = places.toSorted((a, b) => last(a).localeCompare(last(b)) || a.checked.localeCompare(b.checked) || a.code.localeCompare(b.code));
	const first = old.filter((p) => odd(p, seen[p.code]) && Date.parse(day) - Date.parse(last(p) || p.checked) > 4.5 * 864e5).slice(0, Math.ceil(count / 4));
	return [...first, ...old.filter((p) => !first.includes(p))].slice(0, count);
}

const SIZE = 25;
/** The places without a record, in groups that take turns by the day. One the network tests call blocked is in every group. */
export function groups<T extends { code: string }>(names: T[], places: Pick<Place, 'code'>[], seen: Record<string, Seen>, day: string): T[] {
	const have = new Set(places.map((p) => p.code)), rest = names.filter((n) => !have.has(n.code));
	if (!rest.length) return [];
	const n = Math.ceil(rest.length / SIZE), i = Math.floor(Date.parse(day) / 864e5) % n;
	const now = rest.slice(i * SIZE, (i + 1) * SIZE);
	return [...now, ...rest.filter((r) => seen[r.code]?.verdict === 'blocked' && !now.includes(r))];
}
