/**
 * Looks at the places whose turn it is and writes what it found to .run/result.json. It changes no data.
 *   node src/check.ts                 the places whose turn it is, and one group of places without a record
 *   node src/check.ts --only IQ,US-TX  these places and nothing else
 *   node src/check.ts --plan          says what it would look at, and asks nothing
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { FindsShape, LookShape, RULES, first, second, sweep } from './ask.ts';
import { Claude, OutOfBudget } from './claude.ts';
import { config, load, today, type Place } from './data.ts';
import { explorer, type Seen } from './network.ts';
import { read } from './pages.ts';
import { finish, type Result } from './result.ts';
import { groups, queue, type Looked } from './turns.ts';

const { values } = parseArgs({ options: { only: { type: 'string' }, plan: { type: 'boolean' } } });
const c = config(), day = today(), places = load();
const seen: Record<string, Seen> = existsSync('.run/network.json') ? JSON.parse(readFileSync('.run/network.json', 'utf8')) : {};
const names: { code: string; name: string }[] = JSON.parse(readFileSync('data/codes.json', 'utf8'));

const looked: Looked = JSON.parse(readFileSync('data/looked.json', 'utf8'));
const only = values.only?.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
const unknown = only?.filter((code) => !names.some((n) => n.code === code));
if (unknown?.length) throw new Error(`Unknown code: ${unknown.join(', ')}`);
const turn = only ? places.filter((p) => only.includes(p.code)) : queue(places, seen, looked, c.placesPerRun, day);
const fresh = only ? names.filter((n) => only.includes(n.code) && !places.some((p) => p.code === n.code)) : [];
const group = only ? [] : groups(names, places, seen, day);

console.log(`${c.model}, at most $${c.budgetUsd}\nRecords: ${turn.map((p) => p.name).join(', ') || 'none'}\nWithout a record: ${[...fresh, ...group].map((p) => p.name).join(', ') || 'none'}`);
if (values.plan) process.exit();

const claude = new Claude(c), result: Result = { day, model: c.model, spent: 0, same: [], changes: [], unsure: [], failed: [] };
const tests = ({ code }: Place) => { const s = seen[code]; return s && s.verdict !== 'too few' ? `\nNetwork tests of the last weeks, by OONI: www.roblox.com opened in ${s.ok} of ${s.ok + s.blocked} tests on ${s.networks} networks (${explorer(code)}). They only cover the website, so they are a hint and not proof.\n` : ''; };
const look = async (question: string) => { const l = await claude.ask(RULES, question, LookShape); return { ...l, evidence: await read(l.evidence) }; };

async function one(name: { code: string; name: string }, place?: Place) {
	const a = await look(place ? first(place, day, tests(place)) : second(name, day));
	// Nothing new: one look is enough. Anything else needs a second one that knows nothing of the first.
	const b = place && a.status === place.status && !a.news ? null : a.status === 'none' && !place ? null : await look(second(name, day));
	finish(result, name, place, a, b);
	console.log(`${name.name}: ${a.status}${b ? `, then ${b.status}` : ''} ($${claude.spent.toFixed(2)} so far)`);
}

const todo = [...turn.map((p) => ({ name: p, place: p as Place | undefined })), ...fresh.map((n) => ({ name: n, place: undefined }))];
try {
	const attempt = async (name: { code: string; name: string }, place?: Place) => {
		try { await one(name, place); } catch (e) {
			if (e instanceof OutOfBudget) throw e;
			result.failed.push({ code: name.code, name: name.name, why: e instanceof Error ? e.message.slice(0, 300) : 'unknown' });
			console.log(`${name.name}: failed, ${result.failed.at(-1)!.why}`);
		}
	};
	for (const { name, place } of todo) await attempt(name, place);
	if (group.length) {
		const { finds } = await claude.ask(RULES, sweep(group, day), FindsShape);
		for (const code of new Set(finds.map((f) => f.code))) { const n = group.find((g) => g.code === code); if (n) await attempt(n); }
	}
} catch (e) {
	if (!(e instanceof OutOfBudget)) result.failed.push({ code: '', name: 'Places without a record', why: e instanceof Error ? e.message.slice(0, 300) : 'unknown' });
	else console.log(e.message);
}
result.spent = claude.spent;
mkdirSync('.run', { recursive: true });
writeFileSync('.run/result.json', JSON.stringify(result, null, '\t'));
console.log(`${result.same.length} unchanged, ${result.changes.length} changed, ${result.unsure.length} unsure, ${result.failed.length} failed. $${result.spent.toFixed(2)}`);
// When nothing at all worked, such as with a wrong key, the run should be red.
if (result.failed.length && !result.same.length && !result.changes.length && !result.unsure.length) process.exit(1);
