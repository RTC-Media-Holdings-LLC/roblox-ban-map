/**
 * Takes .run/result.json to GitHub. Runs in its own job, which can write to the repository and never sees the API key.
 *   Still true    the date of the check moves on, straight on main
 *   Changed       an issue with the evidence, and a branch with the new record that closes it when merged
 *   Not settled   an issue, for a person to look into
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { config, file, load, store } from './data.ts';
import { changed, issue, title } from './report.ts';
import type { Result } from './result.ts';
import type { Looked } from './turns.ts';

const run = (cmd: string, ...args: string[]) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const git = (...args: string[]) => run('git', ...args);

export function publish(result: Result, repo: string, gh = (...args: string[]) => run('gh', ...args), review = config().review) {
	const places = load(), codes: { code: string; map: string }[] = JSON.parse(readFileSync('data/codes.json', 'utf8'));
	const put = (c: Result['changes'][number]) => {
		const place = changed(c, codes.find((x) => x.code === c.code)!.map, result.day);
		if (place) store(place); else rmSync(file(c.code));
	};

	const looked: Looked = JSON.parse(readFileSync('data/looked.json', 'utf8'));
	for (const code of [...result.same, ...result.changes.map((c) => c.code), ...result.unsure.map((u) => u.code)]) if (places.some((p) => p.code === code)) looked[code] = result.day;
	writeFileSync('data/looked.json', JSON.stringify(Object.fromEntries(Object.entries(looked).sort()), null, '\t') + '\n');
	for (const p of places) if (result.same.includes(p.code)) store({ ...p, checked: result.day });
	if (!review) result.changes.forEach(put);
	run(process.execPath, ...process.execArgv, fileURLToPath(new URL('build.ts', import.meta.url)));
	git('add', 'data', 'assets', 'README.md');
	if (git('diff', '--cached', '--name-only')) {
		git('commit', '-qm', `Check of ${result.day}: ${[`${result.same.length} still true`, ...(review ? [] : result.changes.map(title))].join(', ')}`);
		git('push', '-q', 'origin', 'HEAD:main');
	}

	const home = git('rev-parse', 'HEAD'), bot = git('config', 'user.email'), changes = review ? result.changes : [];
	if (!changes.length && !result.unsure.length) return;
	gh('label', 'create', 'status', '--force', '--color', '007bff', '--description', 'Found by the checker');
	const open: { number: number; title: string }[] = JSON.parse(gh('issue', 'list', '--label', 'status', '--state', 'open', '--limit', '300', '--json', 'number,title'));

	/** One open issue per place. A newer finding takes the place of the older one. */
	const tell = (name: string, title: string, body: string) => {
		writeFileSync('.run/body.md', body);
		const old = open.find((i) => i.title.startsWith(`${name}: `));
		if (old) { gh('issue', 'edit', String(old.number), '--title', title, '--body-file', '.run/body.md'); return old.number; }
		return Number(gh('issue', 'create', '--title', title, '--label', 'status', '--body-file', '.run/body.md').split('/').at(-1));
	};
	for (const u of result.unsure) tell(u.name, `${u.name}: needs a look`, issue(u, result));
	for (const c of changes) {
		const branch = `change/${c.code}`, number = tell(c.name, title(c), issue(c, result, `https://github.com/${repo}/compare/main...${branch}?expand=1`));
		// Somebody may have worked on the branch since: their commit is not ours to replace.
		if (git('ls-remote', '--heads', 'origin', branch)) {
			git('fetch', '-q', 'origin', branch);
			if (git('log', '-1', '--format=%ae', 'FETCH_HEAD') !== bot) { console.log(`${branch} was edited by a person, so it stays as it is`); continue; }
		}
		git('checkout', '-qB', branch, home);
		put(c);
		git('add', 'data');
		git('commit', '-qm', `${title(c)}\n\nCloses #${number}`);
		git('push', '-qf', 'origin', branch);
	}
	git('checkout', '-q', '--detach', home);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) publish(JSON.parse(readFileSync('.run/result.json', 'utf8')), process.env.GITHUB_REPOSITORY!);
