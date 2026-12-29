import { createRequire } from 'node:module';
import { geoCentroid, geoNaturalEarth1, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import type { Place, Status } from './data.ts';

const need = createRequire(import.meta.url);
const W = 1200, H = 580;
/** From light to deep, as on RTC's own map. */
const FADE: Record<Status, [string, string]> = { blocked: ['#e6003a', '#b00026'], sued: ['#ff7a6b', '#ff4549'], limited: ['#ffd93b', '#ffa600'], settled: ['#2bf5a6', '#00c47e'], review: ['#cfd1d9', '#9b9da8'] };

/** Leaves out points nobody could see at this size, and islands smaller than a pixel. */
const thin = (d: string) => d.split('M').slice(1).map((line) => {
	const closed = line.endsWith('Z'), points = line.replace('Z', '').split('L').map((p) => p.split(',').map(Number)), kept = [points[0]];
	for (const p of points.slice(1, -1)) if (Math.hypot(p[0] - kept.at(-1)![0], p[1] - kept.at(-1)![1]) >= 0.8) kept.push(p);
	if (points.length > 1) kept.push(points.at(-1)!);
	const size = Math.max(...[0, 1].map((i) => Math.max(...kept.map((p) => p[i])) - Math.min(...kept.map((p) => p[i]))));
	return closed && (size < 1 || kept.length < 3) ? '' : `M${kept.map((p) => p.join(',')).join('L')}${closed ? 'Z' : ''}`;
}).join('');

/** The world in RTC's colours. Places too small to see get a dot. */
export function draw(places: Pick<Place, 'map' | 'status'>[]): string {
	const world = need('world-atlas/countries-50m.json'), us = need('us-atlas/states-10m.json');
	// Natural Earth draws Crimea with Russia. RTC's map draws it with Ukraine, as most countries do.
	const [ru, ua] = ['643', '804'].map((id) => world.objects.countries.geometries.find((g: { id: string }) => g.id === id));
	const crimea = ru.arcs.findIndex((arcs: number[][]) => { const [x, y] = geoCentroid(feature(world, { type: 'Polygon', arcs } as never)); return x > 33 && x < 36 && y > 44.5 && y < 46; });
	if (crimea >= 0) ua.arcs.push(...ru.arcs.splice(crimea, 1));
	const of = new Map(places.map((p) => [p.map, p.status])), home = of.get('840');
	const projection = geoNaturalEarth1().scale(226).translate([W / 2 - 14, H / 2 + 42]).clipExtent([[0, 0], [W, H]]).precision(0.3);
	const path = geoPath(projection).digits(1), shape = (g: unknown) => thin(path(g as GeoPermissibleObjects) ?? '');
	const lands = [
		...(feature(world, world.objects.countries) as unknown as GeoJSON.FeatureCollection).features.filter((f) => f.id !== '840' && f.id !== '010' && !/^Ashmore/.test(f.properties?.name)).map((f) => ({ f, status: of.get(String(f.id)), faint: false })),
		// A state with nothing of its own is part of a country that has: it shows the country's colour, faintly.
		...(feature(us, us.objects.states) as unknown as GeoJSON.FeatureCollection).features.map((f) => ({ f, status: of.get(`US-${f.id}`) ?? home, faint: !of.has(`US-${f.id}`) }))
	];
	const plain = lands.filter((l) => !l.status).map((l) => shape(l.f)).join('');
	const marked = lands.filter((l) => l.status).map(({ f, status, faint }) => {
		const d = shape(f), [x, y] = path.centroid(f as GeoPermissibleObjects), small = !faint && path.area(f as GeoPermissibleObjects) < 26;
		return small ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.6" fill="url(#${status})" stroke="#000" stroke-width="1"/>` : d && `<path fill="url(#${status})"${faint ? ' opacity=".34"' : ''} d="${d}"/>`;
	});
	const dots = marked.filter((m) => m.startsWith('<circle')), areas = marked.filter((m) => m.startsWith('<path'));
	const lines = shape(mesh(world, world.objects.countries, (a, b) => a !== b)) + shape(mesh(us, us.objects.states as never, (a, b) => a !== b));
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="World map of where Roblox is blocked, restricted, investigated or in court">
<defs><clipPath id="box"><rect width="${W}" height="${H}" rx="20"/></clipPath>${Object.entries(FADE).map(([id, [a, z]]) => `<linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${z}"/></linearGradient>`).join('')}</defs>
<g clip-path="url(#box)"><rect width="${W}" height="${H}"/>
<path fill="#1b1d21" d="${plain}"/>
${areas.join('\n')}
<path fill="none" stroke="#000" stroke-width=".7" stroke-linejoin="round" d="${lines}"/>
${dots.join('\n')}</g>
</svg>
`;
}
