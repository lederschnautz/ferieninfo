import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import type { Region, HolidayStatus } from '$lib/types';

const BASE_URL = 'https://openholidaysapi.org';

interface OpenHolidayEntry {
	id: string;
	startDate: string;
	endDate: string;
	name: Array<{ language: string; text: string }>;
	subdivisions?: Array<{ code: string; shortName: string }>;
}

async function fetchHolidays(
	fetchFn: typeof fetch,
	path: string,
	params: Record<string, string>
): Promise<OpenHolidayEntry[]> {
	const qs = new URLSearchParams(params);
	const res = await fetchFn(`${BASE_URL}/${path}?${qs}`, {
		headers: { Accept: 'application/json' }
	});
	if (!res.ok) return [];
	return res.json();
}

function isOnHoliday(entries: OpenHolidayEntry[], date: string, subdivisionCode?: string): string | null {
	for (const entry of entries) {
		if (date < entry.startDate || date > entry.endDate) continue;
		// Wenn keine Subdivisions im Eintrag → gilt für ganzes Land
		if (!entry.subdivisions || entry.subdivisions.length === 0) {
			return entry.name.find((n) => n.language === 'DE')?.text ?? entry.name[0]?.text ?? '';
		}
		// Subdivision-Match: exakt ODER als übergeordnete Region (z.B. CH-AG matcht CH-AG-BA-BL)
		if (subdivisionCode && entry.subdivisions.some(
			(s) => s.code === subdivisionCode || s.code.startsWith(subdivisionCode + '-')
		)) {
			return entry.name.find((n) => n.language === 'DE')?.text ?? entry.name[0]?.text ?? '';
		}
	}
	return null;
}

export const POST: RequestHandler = async ({ request, fetch }) => {
	const body = await request.json();
	const { regions, date }: { regions: Region[]; date: string } = body;

	if (!regions || !date) throw error(400, 'regions und date erforderlich');

	// Pro Land je 2 Requests (SchoolHolidays + PublicHolidays)
	const countries = [...new Set(regions.map((r) => r.country))];

	const holidaysByCountry = new Map<
		string,
		{ school: OpenHolidayEntry[]; public: OpenHolidayEntry[] }
	>();

	await Promise.all(
		countries.map(async (country) => {
			const params = {
				countryIsoCode: country,
				validFrom: date,
				validTo: date,
				languageIsoCode: 'DE'
			};
			const [school, pub] = await Promise.all([
				fetchHolidays(fetch, 'SchoolHolidays', params),
				fetchHolidays(fetch, 'PublicHolidays', params)
			]);
			holidaysByCountry.set(country, { school, public: pub });
		})
	);

	const statuses: HolidayStatus[] = regions.map((region) => {
		const data = holidaysByCountry.get(region.country);
		if (!data) {
			return { regionCode: region.code, isPublicHoliday: false, isSchoolHoliday: false };
		}

		// Für Feiertage: DE/AT/CH nutzen region.code als subdivisionCode,
		// NL nutzt region.code direkt, BE/LU ohne subdivision
		const pubSubdivision =
			region.country === 'BE' || region.country === 'LU' ? undefined : region.code;

		// Für Schulferien: NL nutzt holidaySubdivisionCode
		const schoolSubdivision =
			region.country === 'NL'
				? region.holidaySubdivisionCode
				: region.country === 'BE' || region.country === 'LU'
					? undefined
					: region.code;

		const publicHolidayName = isOnHoliday(data.public, date, pubSubdivision);
		const schoolHolidayName = isOnHoliday(data.school, date, schoolSubdivision);

		return {
			regionCode: region.code,
			isPublicHoliday: publicHolidayName !== null,
			isSchoolHoliday: schoolHolidayName !== null,
			publicHolidayName: publicHolidayName ?? undefined,
			schoolHolidayName: schoolHolidayName ?? undefined
		};
	});

	return json(statuses);
};
