import { writable } from 'svelte/store';
import type { SearchState } from '$lib/types';

const today = new Date().toISOString().split('T')[0];

export const searchStore = writable<SearchState>({
	location: null,
	date: today,
	radiusKm: 100,
	rawRegions: null,
	excludedRegions: [],
	isLoading: false,
	error: null,
	searchMode: 'ort'
});
