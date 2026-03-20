import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { filterRegionsByRadius } from '$lib/utils/geo';
import regionsData from '$lib/data/regions.json';
import type { Region } from '$lib/types';

const regions = regionsData as Region[];

export const GET: RequestHandler = async ({ url }) => {
	const lat = parseFloat(url.searchParams.get('lat') ?? '');
	const lon = parseFloat(url.searchParams.get('lon') ?? '');
	const radius = parseFloat(url.searchParams.get('radius') ?? '');

	if (isNaN(lat) || isNaN(lon) || isNaN(radius)) {
		throw error(400, 'Parameter lat, lon und radius erforderlich');
	}

	const filtered = filterRegionsByRadius(regions, lat, lon, radius);
	return json(filtered);
};
