/**
 * What volunteers' phones and computers see when they open roblox.com, from OONI's open measurements. Free, and needs no key.
 * It never changes a status by itself: it only decides which places are looked at first.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export interface Row { probe_cc: string; probe_asn: number; ok_count: number; anomaly_count: number; confirmed_count: number }
export interface Seen { verdict: 'blocked' | 'open' | 'mixed' | 'too few'; ok: number; blocked: number; networks: number }
const DAYS = 45;

/** One network can be broken in its own way, so it takes most tests, and for a country with many networks more than one of them. */
export function verdicts(rows: Row[]): Record<string, Seen> {
	const by: Record<string, { ok: number; blocked: number; nets: { ok: number; blocked: number }[] }> = {};
	for (const r of rows) {
		const blocked = r.anomaly_count + r.confirmed_count, c = (by[r.probe_cc] ??= { ok: 0, blocked: 0, nets: [] });
		if (!blocked && !r.ok_count) continue;
		c.ok += r.ok_count; c.blocked += blocked; c.nets.push({ ok: r.ok_count, blocked });
	}
	return Object.fromEntries(Object.entries(by).map(([cc, { ok, blocked, nets }]) => {
		const all = ok + blocked, share = blocked / all, shut = nets.filter((n) => n.blocked > n.ok).length;
		const verdict = all < 8 ? 'too few' : share >= 0.6 && (shut > 1 || nets.length === 1) ? 'blocked' : share <= 0.15 ? 'open' : 'mixed';
		return [cc, { verdict, ok, blocked, networks: nets.length }];
	}));
}

/** Runs in the shape of OONI's Explorer, for people to look for themselves. */
export const explorer = (code: string) => `https://explorer.ooni.org/search?probe_cc=${code}&test_name=web_connectivity&domain=www.roblox.com`;

export async function measure(): Promise<Record<string, Seen>> {
	const day = (ago: number) => new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10);
	const url = `https://api.ooni.io/api/v1/aggregation?test_name=web_connectivity&domain=www.roblox.com&since=${day(DAYS)}&until=${day(0)}&axis_x=probe_cc&axis_y=probe_asn`;
	for (let i = 0; ; i++) {
		try {
			const r = await fetch(url, { signal: AbortSignal.timeout(60_000) });
			if (!r.ok) throw new Error(`OONI answered ${r.status}`);
			return verdicts(((await r.json()) as { result: Row[] }).result);
		} catch (e) { if (i === 2) throw e; await new Promise((done) => setTimeout(done, 5000 * (i + 1))); }
	}
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const seen = await measure();
	mkdirSync('.run', { recursive: true });
	writeFileSync('.run/network.json', JSON.stringify(seen, null, '\t'));
	for (const v of ['blocked', 'mixed'] as const) console.log(`${v}: ${Object.entries(seen).filter(([, s]) => s.verdict === v).map(([cc, s]) => `${cc} (${s.blocked} of ${s.ok + s.blocked})`).join(', ') || 'none'}`);
}
