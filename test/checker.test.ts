import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { LookShape } from '../src/ask.ts';
import { Claude, OutOfBudget, type Send } from '../src/claude.ts';
import { config, load, store, STATUSES, type Place } from '../src/data.ts';
import { verdicts } from '../src/network.ts';
import { has } from '../src/pages.ts';
import { publish } from '../src/publish.ts';
import { changed, issue, safe } from '../src/report.ts';
import { finish, type Found, type Result } from '../src/result.ts';
import { agreed, official, site, solid, weak, type Evidence } from '../src/rules.ts';
import { groups, queue } from '../src/turns.ts';

const proof = (url: string, seen: Evidence['seen'] = 'found'): Evidence => ({ publisher: 'Paper', url, quote: 'The ministry has blocked Roblox.', published: null, seen });
const found = (status: Found['status'], ...urls: string[]): Found => ({ status, since: 'Dec 2026', tag: 'Blocked', lead: 'It is blocked.', text: 'The ministry said so.', news: null, evidence: urls.map((u) => proof(u)) });
/** Records of the tests' own: the real ones change every day. */
const codes: { code: string; map: string; name: string }[] = JSON.parse(readFileSync('data/codes.json', 'utf8'));
const record = (code: string, status: Place['status'] = 'blocked'): Place => { const { map, name } = codes.find((c) => c.code === code)!; return { code, map, name, status, tag: 'Test', date: 'Dec 2026', lead: 'It is a test.', sources: [{ name: 'Paper', url: 'https://paper.com' }], checked: '2026-12-29' }; };
const empty = (): Result => ({ day: '2026-12-30', model: 'test', spent: 0, same: [], changes: [], unsure: [], failed: [] });

test('every record is valid, and every code is known', () => {
	const places = load();
	assert.ok(places.length);
	for (const p of places) assert.equal(codes.find((c) => c.code === p.code)?.map, p.map, p.name);
	assert.equal(new Set(codes.map((c) => c.code)).size, codes.length);
	for (const s of STATUSES) assert.ok(existsSync(`assets/${s}.svg`));
});

test('files the README names are there', () => {
	const readme = readFileSync('README.md', 'utf8'), all = JSON.parse(readFileSync('data/all.json', 'utf8'));
	for (const [, path] of readme.matchAll(/(?:\]\(|(?:src|srcset|href)=")((?:data|assets|config)[^)"]*)/g)) // A record that was just taken out leaves the README with the next build.
		if (!/^data\/(countries|states)\/./.test(path)) assert.ok(existsSync(path), path);
	assert.ok(all.places.length);
});

test('official and weak sources are told by their address', () => {
	for (const u of ['https://www.ftc.gov/x', 'https://komdigi.go.id/a', 'https://www.gov.br/mj', 'https://www.gob.mx/a', 'https://www.esafety.gov.au/a', 'https://en.help.roblox.com/a']) assert.ok(official(u), u);
	for (const u of ['https://notgov.com/x', 'https://ftc.gov.evil.com/x', 'https://roblox.com.evil.net']) assert.ok(!official(u), u);
	for (const u of ['https://protonvpn.com/blog', 'https://en.wikipedia.org/wiki/X', 'https://www.reddit.com/r/roblox']) assert.ok(weak(u), u);
	assert.equal(site('https://news.bbc.co.uk/a'), site('https://www.bbc.co.uk/b'));
	assert.deepEqual(solid([proof('nonsense'), proof('http://paper.com'), proof('https://paper.com', 'missing')]), []);
});

test('a change needs two looks that agree and sources that hold', () => {
	const a = found('blocked', 'https://paper.com/1'), b = found('blocked', 'https://other.com/2');
	assert.ok(agreed(a, b).ok);
	assert.ok(!agreed(a, found('limited', 'https://other.com/2')).ok);
	assert.ok(!agreed(a, found('unclear')).ok);
	assert.ok(!agreed(a, found('blocked', 'https://www.paper.com/3')).ok, 'one outlet twice');
	assert.ok(agreed(found('blocked', 'https://moc.gov.iq/1'), found('blocked')).ok, 'one official source');
	assert.ok(!agreed({ ...a, evidence: [proof('https://paper.com/1', 'closed')] }, { ...b, evidence: [proof('https://other.com/2', 'closed')] }).ok, 'nothing was read');
	assert.ok(!agreed(a, { ...b, evidence: [proof('https://other.com/2', 'missing')] }).ok, 'an invented quote');
});

test('findings are sorted into same, changed and unsure', () => {
	const iraq = record('IQ'), r = empty();
	finish(r, iraq, iraq, found('blocked', 'https://paper.com/1'), null);
	assert.deepEqual(r.same, ['IQ']);
	finish(r, iraq, iraq, found('blocked'), null);
	assert.equal(r.unsure.length, 1, 'still true, with nothing to show for it');
	finish(r, iraq, iraq, found('limited', 'https://paper.com/1'), found('limited', 'https://other.com/1'));
	assert.equal(r.changes[0].to, 'limited');
	finish(r, iraq, iraq, found('limited', 'https://paper.com/1'), found('blocked', 'https://other.com/1'));
	assert.equal(r.unsure.length, 2);
	finish(r, iraq, iraq, { ...found('blocked', 'https://paper.com/1'), news: 'It ends in May.' }, found('blocked', 'https://other.com/1'));
	assert.match(r.unsure[2].why, /ends in May/);
	assert.equal(r.changes.length, 1);
});

test('quotes are found through tags, entities and other marks', () => {
	const page = '<p>The ministry&rsquo;s <a href="x">decision</a> says &#8220;Roblox is\n blocked&#8221; from today.</p><script>it is open again now</script>';
	assert.ok(has(page, 'The ministry\'s decision says "Roblox is blocked" from today.'));
	assert.ok(has(page, 'The ministry’s decision … blocked” from today'));
	assert.ok(!has(page, 'it is open again now'));
	assert.ok(!has(page, 'Roblox is not blocked from today'));
	assert.ok(!has(page, ''));
});

test('network tests need enough of them, on more than one network', () => {
	const row = (probe_cc: string, probe_asn: number, ok_count: number, anomaly_count: number) => ({ probe_cc, probe_asn, ok_count, anomaly_count, confirmed_count: 0 });
	const v = verdicts([row('AA', 1, 0, 9), row('AA', 2, 1, 9), row('BB', 1, 50, 1), row('CC', 1, 0, 3), row('DD', 1, 0, 90), row('DD', 2, 9, 0)]);
	assert.deepEqual(Object.values(v).map((s) => s.verdict), ['blocked', 'open', 'too few', 'mixed']);
});

test('everyone gets a turn, and the odd ones do not block the queue', () => {
	const places = ['IQ', ...codes.map((c) => c.code).filter((c) => c !== 'IQ')].slice(0, 49).map((c) => record(c)), seen = { IQ: { verdict: 'open' as const, ok: 90, blocked: 0, networks: 5 } }, looked: Record<string, string> = {}, met = new Set<string>();
	for (let d = 0; d < 8; d++) {
		const day = new Date(Date.UTC(2027, 0, 10 + d)).toISOString().slice(0, 10), now = queue(places, seen, looked, 8, day);
		assert.equal(new Set(now.map((p) => p.code)).size, 8);
		if (!d) assert.equal(now[0].code, 'IQ');
		for (const p of now) { met.add(p.code); looked[p.code] = day; }
	}
	assert.equal(met.size, places.length);
	const all = new Set<string>();
	for (let d = 0; d < 12; d++) for (const g of groups(codes, places, {}, new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10))) all.add(g.code);
	assert.equal(all.size, codes.length - places.length);
});

const usage = { input_tokens: 1000, output_tokens: 100, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, server_tool_use: { web_search_requests: 2, web_fetch_requests: 0 } };
const answer = (stop_reason: string, text = '', more = {}) => ({ stop_reason, usage, content: [{ type: 'text', text: 'Searching.' }, ...(text ? [{ type: 'text', text }] : [])], container: null, ...more }) as unknown as Awaited<ReturnType<Send>>;

test('Claude: pauses go on in the same container, the last text counts, the cost adds up', async () => {
	const sent: Parameters<Send>[0][] = [], good = JSON.stringify(found('blocked'));
	const replies = [answer('pause_turn', '', { container: { id: 'box' } }), answer('schema_enforcement_failed'), answer('end_turn', good)];
	const claude = new Claude({ ...config(), model: 'claude-opus-5-6' }, async (p) => { sent.push(p); return replies.shift()!; });
	assert.equal((await claude.ask('rules', 'question', LookShape)).status, 'blocked');
	assert.equal(sent[1].container, 'box');
	assert.deepEqual(sent.map((s) => s.messages.length), [1, 2, 1], 'a new try starts over');
	assert.ok(Math.abs(claude.spent - 3 * (0.004 + 0.002 + 0.02)) < 1e-9);
});

test('Claude: refusals and an empty budget stop it', async () => {
	await assert.rejects(new Claude(config(), async () => answer('refusal')).ask('', '', LookShape), /refusal/);
	const broke = new Claude({ ...config(), budgetUsd: 0.01 }, async () => answer('end_turn', JSON.stringify(found('none'))));
	await broke.ask('', '', LookShape);
	await assert.rejects(broke.ask('', '', LookShape), OutOfBudget);
	assert.throws(() => new Claude({ ...config(), model: 'unknown' }, async () => answer('end_turn')), /price/);
});

test('words from the web cannot do anything in an issue', () => {
	const s = safe('@everyone <img src=x> [a](https://evil.com) closes #1 `x`');
	assert.ok(!/@e|<img|(?<!\\)\]\(|https:|(?<!\\)#1/.test(s), s);
	const c = { code: 'IQ', name: 'Iraq', from: 'blocked' as const, to: 'limited' as const, why: 'x', look: found('limited'), evidence: [proof('https://a.com/)(<b>'), proof('bad address')] };
	assert.ok(!/<b>/.test(issue(c, empty(), 'https://github.com/x/y/compare/main...z')));
	assert.equal(changed({ ...c, evidence: [proof('https://protonvpn.com/a'), proof('https://paper.com/1'), proof('https://paper.com/2'), proof('https://moc.gov.iq/')] }, '368', '2026-12-30')!.sources.length, 2);
});

test('publishing: dates on main, one issue per place, one branch per change', () => {
	const home = process.cwd(), dir = mkdtempSync(join(tmpdir(), 'ban-map-')), work = join(dir, 'work'), git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
	mkdirSync(work);
	for (const p of ['data/codes.json', 'assets', 'README.md', 'config.json', '.gitattributes', '.gitignore']) cpSync(p, join(work, p), { recursive: true });
	process.chdir(work);
	try {
		writeFileSync('data/looked.json', '{}');
		for (const c of ['EG', 'IQ', 'OM', 'QA']) store(record(c));
		store(record('US-TX', 'settled'));
		git('init', '-q', '--bare', '-b', 'main', join(dir, 'origin'));
		git('init', '-q', '-b', 'main'); git('config', 'user.name', 'bot'); git('config', 'user.email', 'bot@example.com'); git('remote', 'add', 'origin', join(dir, 'origin'));
		git('add', '.'); git('commit', '-qm', 'Start'); git('push', '-q', 'origin', 'main');
		mkdirSync('.run');
		const calls: string[][] = [];
		const gh = (...a: string[]) => { calls.push(a); return a[1] === 'list' ? '[{"number":7,"title":"Oman: needs a look"}]' : a[1] === 'create' && a[0] === 'issue' ? 'https://github.com/x/y/issues/12' : ''; };
		const r = empty(), at = (c: string) => load().find((p) => p.code === c)!, good = (s: Found['status']) => [found(s, 'https://paper.com/1'), found(s, 'https://other.com/1')] as const;
		r.same = ['EG'];
		finish(r, at('IQ'), at('IQ'), ...good('limited'));
		finish(r, at('OM'), at('OM'), ...good('none'));
		finish(r, { code: 'KE', name: 'Kenya' }, undefined, ...good('blocked'));
		finish(r, at('QA'), at('QA'), found('unclear'), found('blocked'));
		assert.deepEqual([r.changes.length, r.unsure.length], [3, 1]);
		publish(r, 'x/y', gh, true);

		const show = (ref: string, path: string) => { try { return git('--git-dir', join(dir, 'origin'), 'show', `${ref}:${path}`); } catch { return null; } };
		assert.equal(JSON.parse(show('main', 'data/countries/EG.json')!).checked, '2026-12-30');
		assert.equal(JSON.parse(show('main', 'data/countries/IQ.json')!).status, 'blocked', 'main keeps the old status until a person agrees');
		assert.match(show('main', 'README.md')!, /December 30, 2026/);
		assert.deepEqual(Object.keys(JSON.parse(show('main', 'data/looked.json')!)), ['EG', 'IQ', 'OM', 'QA']);
		assert.equal(JSON.parse(show('change/IQ', 'data/countries/IQ.json')!).status, 'limited');
		assert.equal(show('change/OM', 'data/countries/OM.json'), null, 'off the map');
		assert.equal(JSON.parse(show('change/KE', 'data/countries/KE.json')!).map, '404');
		assert.match(git('--git-dir', join(dir, 'origin'), 'log', '-1', '--format=%B', 'change/OM'), /Closes #7/);
		assert.equal(calls.filter((c) => c[0] === 'issue' && c[1] === 'create').length, 3);
		assert.equal(calls.filter((c) => c[1] === 'edit').length, 1, 'the open issue on Oman is used again');

		// A person edits the branch: the next check leaves it alone.
		git('checkout', '-q', 'change/IQ'); writeFileSync('note', 'x'); git('add', 'note'); git('-c', 'user.email=me@example.com', 'commit', '-qm', 'Mine'); git('push', '-q', 'origin', 'change/IQ'); git('checkout', '-q', '--detach', 'main');
		git('fetch', '-q', 'origin', 'main'); git('checkout', '-q', '--detach', 'FETCH_HEAD');
		publish({ ...r, same: [], unsure: [] }, 'x/y', gh, true);
		assert.equal(show('change/IQ', 'note'), 'x');
	} finally { process.chdir(home); }
});
