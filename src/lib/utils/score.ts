import type { RegionResult, ScoreResult, DemographicProfile, DemographicScore } from '$lib/types';
import { isWeekend } from './geo';

interface DemographicConfig {
	label: string;
	schoolWeight: number; // Gewichtung von Schulferien (0–1)
	weekendBonus: number; // Wochenend-Bonus in Punkten
}

const PROFILES: Record<DemographicProfile, DemographicConfig> = {
	allgemein: { label: 'Allgemein', schoolWeight: 0.7, weekendBonus: 20 },
	familien: { label: 'Familien', schoolWeight: 1.0, weekendBonus: 20 },
	berufstaetige: { label: 'Berufstätige', schoolWeight: 0.1, weekendBonus: 30 },
	senioren: { label: 'Senioren', schoolWeight: 0.15, weekendBonus: 10 }
};

function computeProfileScore(
	regions: RegionResult[],
	config: DemographicConfig,
	weekend: boolean
): number {
	const total = regions.reduce((s, r) => s + r.population, 0);
	if (total === 0) return 0;

	let onHoliday = 0;
	for (const r of regions) {
		const { isPublicHoliday, isSchoolHoliday } = r.holidayStatus;
		if (isPublicHoliday) {
			onHoliday += r.population;
		} else if (isSchoolHoliday) {
			onHoliday += r.population * config.schoolWeight;
		}
	}

	const raw = (onHoliday / total) * 100;
	return Math.min(100, Math.round(weekend ? raw + config.weekendBonus : raw));
}

export function calculateScore(regions: RegionResult[], date: string): ScoreResult {
	const weekend = isWeekend(date);
	const total = regions.reduce((s, r) => s + r.population, 0);

	const allg = PROFILES.allgemein;
	let onHoliday = 0;
	for (const r of regions) {
		const { isPublicHoliday, isSchoolHoliday } = r.holidayStatus;
		if (isPublicHoliday) onHoliday += r.population;
		else if (isSchoolHoliday) onHoliday += r.population * allg.schoolWeight;
	}

	const score = computeProfileScore(regions, allg, weekend);

	const demographicScores: DemographicScore[] = (
		Object.entries(PROFILES) as [DemographicProfile, DemographicConfig][]
	).map(([profile, config]) => {
		const s = computeProfileScore(regions, config, weekend);
		return { profile, label: config.label, score: s, color: getScoreColor(s) };
	});

	return {
		score,
		totalPopulation: total,
		populationOnHoliday: Math.round(onHoliday),
		isWeekend: weekend,
		regions,
		date,
		demographicScores
	};
}

export function getScoreColor(score: number): string {
	if (score <= 20) return '#22c55e';
	if (score <= 40) return '#84cc16';
	if (score <= 60) return '#eab308';
	if (score <= 80) return '#f97316';
	return '#ef4444';
}

export function getScoreLabel(score: number): string {
	if (score <= 20) return 'Sehr ruhig';
	if (score <= 40) return 'Ruhig';
	if (score <= 60) return 'Mäßig belebt';
	if (score <= 80) return 'Belebt';
	return 'Sehr belebt';
}
