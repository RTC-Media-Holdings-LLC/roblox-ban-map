import type { z } from 'zod';
import type { LookShape } from './ask.ts';
import type { Place, Status } from './data.ts';
import { agreed, solid, type Evidence } from './rules.ts';

export type Found = Omit<z.infer<typeof LookShape>, 'evidence'> & { evidence: Evidence[] };
interface Who { code: string; name: string }
export interface Result {
	day: string; model: string; spent: number;
	/** Still true. */
	same: string[];
	/** Two looks agree on something else. `to` is null when the place no longer belongs on the map. */
	changes: (Who & { from: Status | null; to: Status | null; why: string; look: Found; evidence: Evidence[] })[];
	/** Something is off, but not proven. For people. */
	unsure: (Who & { from: Status | null; why: string; evidence: Evidence[] })[];
	failed: (Who & { why: string })[];
}

/** Sorts what was found into the result. */
export function finish(result: Result, { code, name }: Who, place: Place | undefined, a: Found, b: Found | null) {
	const from = place?.status ?? null, now = a.status === 'none' ? null : a.status;
	if (!b) {
		if (!place) return;
		// "Still true" needs something to stand on as well.
		if (solid(a.evidence).length) result.same.push(code);
		else result.unsure.push({ code, name, from, why: 'No good source was found for what the record says.', evidence: a.evidence });
		return;
	}
	const evidence = [...a.evidence, ...b.evidence].filter((e, i, all) => all.findIndex((o) => o.url === e.url && o.quote === e.quote) === i);
	const { ok, why } = agreed(a, b);
	if (!ok) result.unsure.push({ code, name, from, why: a.news ? `${why} The first look says: ${a.news}` : why, evidence });
	else if (now === 'unclear' || (now === from && !a.news)) return;
	else if (now === from) result.unsure.push({ code, name, from, why: `The status is right, but there is news: ${a.news}`, evidence });
	else result.changes.push({ code, name, from, to: now, why, look: a, evidence });
}
