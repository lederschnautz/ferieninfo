import type { Region } from '$lib/types';

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
	return (deg * Math.PI) / 180;
}

export function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
	const dLat = toRad(lat2 - lat1);
	const dLon = toRad(lon2 - lon1);
	const a =
		Math.sin(dLat / 2) ** 2 +
		Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
	return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function filterRegionsByRadius(
	regions: Region[],
	lat: number,
	lon: number,
	radiusKm: number
): Array<Region & { distanceKm: number }> {
	return regions
		.map((r) => ({ ...r, distanceKm: haversineDistance(lat, lon, r.lat, r.lon) }))
		.filter((r) => r.distanceKm <= radiusKm)
		.sort((a, b) => a.distanceKm - b.distanceKm);
}

export function isWeekend(dateStr: string): boolean {
	const day = new Date(dateStr).getDay();
	return day === 0 || day === 6;
}
