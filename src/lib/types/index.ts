export interface Region {
	code: string; // ISO-3166-2 (z.B. "DE-BY", "CH-ZH", "NL-NH")
	name: string;
	country: string; // "DE" | "AT" | "CH" | "NL" | "BE" | "LU"
	population: number;
	lat: number;
	lon: number;
	holidaySubdivisionCode?: string; // NL: "NL-NO" | "NL-MI" | "NL-ZU"
}

export interface GeocodingResult {
	name: string;
	lat: number;
	lon: number;
	displayName: string;
	osmClass?: string; // OSM class (tourism, leisure, natural, …)
	osmType?: string; // OSM type (museum, theme_park, peak, …)
}

export interface HolidayStatus {
	regionCode: string;
	isPublicHoliday: boolean;
	isSchoolHoliday: boolean;
	publicHolidayName?: string;
	schoolHolidayName?: string;
}

export interface RegionResult extends Region {
	distanceKm: number;
	holidayStatus: HolidayStatus;
}

export type DemographicProfile = 'allgemein' | 'familien' | 'berufstaetige' | 'senioren';

export interface DemographicScore {
	profile: DemographicProfile;
	label: string;
	score: number;
	color: string;
}

export interface ScoreResult {
	score: number; // 0–100 (Allgemein-Profil)
	totalPopulation: number;
	populationOnHoliday: number;
	isWeekend: boolean;
	regions: RegionResult[];
	date: string;
	demographicScores: DemographicScore[];
}

export interface SearchState {
	location: GeocodingResult | null;
	date: string; // ISO: YYYY-MM-DD
	radiusKm: number;
	rawRegions: RegionResult[] | null; // ungefilterte API-Ergebnisse
	excludedRegions: string[]; // Region-Codes, die der User deaktiviert hat
	isLoading: boolean;
	error: string | null;
	searchMode: 'ort' | 'attraktion';
}
