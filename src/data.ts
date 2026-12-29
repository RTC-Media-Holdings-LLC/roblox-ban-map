import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { z } from 'zod';

export const STATUSES = ['blocked', 'sued', 'limited', 'settled', 'review'] as const;
export const Status = z.enum(STATUSES);
export type Status = z.infer<typeof Status>;

/** What each status is called, and what counts as one. The checker is given the same words. */
export const MEANING: Record<Status, { label: string; means: string }> = {
	blocked: { label: 'Blocked', means: 'Players there cannot use Roblox, because of a government, a court or a regulator, or because it is not offered' },
	sued: { label: 'Suing Roblox', means: 'The government or its attorney general has a lawsuit against Roblox that is still open' },
	limited: { label: 'Restricted', means: 'Roblox works, but with something missing: chat is off for everyone, a government age limit, or a local version only' },
	settled: { label: 'Settled or lifted', means: 'A lawsuit or investigation ended in an agreement, or a ban ended with no restriction left' },
	review: { label: 'Under review', means: 'An official investigation is open, or a government has proposed a ban' }
};

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const Source = z.strictObject({ name: z.string().min(1), url: z.url({ protocol: /^https$/ }) });
export const Place = z.strictObject({
	/** ISO 3166 code: IQ for Iraq, US-TX for Texas. */
	code: z.string().regex(/^([A-Z]{2}|US-[A-Z]{2})$/),
	/** The number maps use: ISO 3166 for countries, US- and the FIPS number for states. */
	map: z.string().regex(/^(\d{3}|US-\d{2})$/),
	name: z.string().min(1),
	status: Status,
	/** What happened, in two or three words. */
	tag: z.string().min(1).max(32),
	/** When it happened, as people would say it. */
	date: z.string().min(1),
	lead: z.string().min(1),
	text: z.string().optional(),
	points: z.strictObject({ title: z.string(), items: z.array(z.string()).min(1) }).optional(),
	end: z.string().optional(),
	/** The first one is the main one. */
	sources: z.array(Source).min(1),
	/** The last day somebody, or the checker, looked at it. */
	checked: date
});
export type Place = z.infer<typeof Place>;

export interface Config { model: string; effort: 'low' | 'medium' | 'high' | 'xhigh' | 'max'; placesPerRun: number; budgetUsd: number; searchesPerPlace: number; pagesPerPlace: number; review: boolean; prices: Record<string, [input: number, output: number]> }

/** config.json, with the model from the repository's MODEL variable when that is set. */
export function config(): Config {
	const c = JSON.parse(readFileSync('config.json', 'utf8')) as Config;
	return { ...c, model: process.env.MODEL?.trim() || c.model };
}

export const folder = (code: string) => (code.startsWith('US-') ? 'data/states' : 'data/countries');
export const file = (code: string) => `${folder(code)}/${code}.json`;
export const today = () => new Date().toISOString().slice(0, 10);

export function load(): Place[] {
	const all = ['data/countries', 'data/states'].flatMap((dir) => readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => {
		const place = Place.parse(JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')), { error: () => `${dir}/${f} is not valid` });
		if (file(place.code) !== `${dir}/${f}`) throw new Error(`${dir}/${f} holds ${place.code}`);
		return place;
	}));
	return sorted(all);
}

/** By status, then countries before states, then by name. */
export const sorted = (places: Place[]) => places.toSorted((a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) || +a.code.startsWith('US-') - +b.code.startsWith('US-') || a.name.localeCompare(b.name, 'en'));

export function store(place: Place) {
	mkdirSync(folder(place.code), { recursive: true });
	writeFileSync(file(place.code), JSON.stringify(Place.parse(place), null, '\t') + '\n');
}
