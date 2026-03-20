import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, fetch }) => {
	const lat = url.searchParams.get('lat');
	const lon = url.searchParams.get('lon');

	if (!lat || !lon) throw error(400, 'lat und lon erforderlich');

	const params = new URLSearchParams({
		lat,
		lon,
		format: 'json',
		addressdetails: '1',
		'accept-language': 'de'
	});

	const res = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`, {
		headers: { 'User-Agent': 'ferieninfo/1.0 (educational project)' }
	});

	if (!res.ok) throw error(502, 'Reverse Geocoding fehlgeschlagen');

	const data = await res.json();

	if (!data.display_name) {
		return json({
			name: `${parseFloat(lat).toFixed(3)}, ${parseFloat(lon).toFixed(3)}`,
			lat: parseFloat(lat),
			lon: parseFloat(lon),
			displayName: 'Manuell gesetzter Punkt'
		});
	}

	const addr = (data.address ?? {}) as Record<string, string>;
	const name =
		addr.city || addr.town || addr.village || addr.municipality || addr.county || data.name || 'Unbekannter Ort';

	return json({
		name,
		lat: parseFloat(lat),
		lon: parseFloat(lon),
		displayName: data.display_name as string
	});
};
