import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

const OSM_TYPE_LABELS: Record<string, string> = {
	'tourism/theme_park': 'Freizeitpark',
	'tourism/museum': 'Museum',
	'tourism/zoo': 'Zoo',
	'tourism/attraction': 'Attraktion',
	'tourism/aquarium': 'Aquarium',
	'tourism/viewpoint': 'Aussichtspunkt',
	'tourism/gallery': 'Galerie',
	'tourism/artwork': 'Kunstwerk',
	'leisure/nature_reserve': 'Naturschutzgebiet',
	'leisure/park': 'Park',
	'leisure/water_park': 'Wasserpark',
	'historic/castle': 'Schloss / Burg',
	'historic/monument': 'Denkmal',
	'historic/ruins': 'Ruine',
	'historic/archaeological_site': 'Ausgrabung',
	'natural/peak': 'Berggipfel',
	'natural/water': 'Gewässer',
	'natural/beach': 'Strand',
	'amenity/theatre': 'Theater',
	'amenity/cinema': 'Kino',
	'place/city': 'Stadt',
	'place/town': 'Stadt',
	'place/village': 'Ort',
	'boundary/administrative': 'Region'
};

export const GET: RequestHandler = async ({ url, fetch }) => {
	const q = url.searchParams.get('q');
	if (!q) throw error(400, 'Parameter q fehlt');

	const mode = url.searchParams.get('mode') ?? 'ort';

	const params = new URLSearchParams({
		q,
		format: 'json',
		limit: mode === 'attraktion' ? '8' : '5',
		addressdetails: '1',
		countrycodes: 'de,at,ch,nl,be,lu'
	});

	const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
		headers: { 'User-Agent': 'ferieninfo/1.0 (educational project)' }
	});

	if (!res.ok) throw error(502, 'Geocoding fehlgeschlagen');

	const data = await res.json();

	const results = data.map((item: Record<string, unknown>) => ({
		name: item.name,
		lat: parseFloat(item.lat as string),
		lon: parseFloat(item.lon as string),
		displayName: item.display_name,
		osmClass: item.class,
		osmType: item.type,
		osmTypeLabel:
			OSM_TYPE_LABELS[`${item.class}/${item.type}`] ?? null
	}));

	return json(results);
};
