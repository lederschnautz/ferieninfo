<script lang="ts">
	import { searchStore } from '$lib/stores/search';
	import { calculateScore } from '$lib/utils/score';
	import SearchPanel from '$lib/components/SearchPanel.svelte';
	import Map from '$lib/components/Map.svelte';
	import CalendarView from '$lib/components/CalendarView.svelte';

	let viewMode = $state<'karte' | 'kalender'>('karte');

	const store = $derived($searchStore);

	const activeRegions = $derived(
		(store.rawRegions ?? []).filter((r) => !store.excludedRegions.includes(r.code))
	);

	const result = $derived(
		activeRegions.length > 0 ? calculateScore(activeRegions, store.date) : null
	);

	const mapLat = $derived(store.location?.lat ?? 51.1657);
	const mapLon = $derived(store.location?.lon ?? 10.4515);

	async function handleMapMove(newLat: number, newLon: number) {
		const res = await fetch(`/api/geocode/reverse?lat=${newLat}&lon=${newLon}`);
		if (res.ok) {
			const loc = await res.json();
			searchStore.update((s) => ({
				...s,
				location: loc,
				rawRegions: null,
				excludedRegions: []
			}));
		}
	}
</script>

<div class="flex h-screen flex-col">
	<!-- Tab-Leiste -->
	<nav class="flex shrink-0 items-center gap-1 border-b border-slate-200 bg-white px-4">
		<button
			onclick={() => (viewMode = 'karte')}
			class="flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors
				{viewMode === 'karte'
					? 'border-teal-600 text-teal-700'
					: 'border-transparent text-slate-500 hover:text-slate-700'}"
		>
			<svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
				<path stroke-linecap="round" stroke-linejoin="round" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
			</svg>
			Karte & Score
		</button>
		<button
			onclick={() => (viewMode = 'kalender')}
			class="flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors
				{viewMode === 'kalender'
					? 'border-teal-600 text-teal-700'
					: 'border-transparent text-slate-500 hover:text-slate-700'}"
		>
			<svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
				<rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
				<line x1="16" y1="2" x2="16" y2="6" />
				<line x1="8" y1="2" x2="8" y2="6" />
				<line x1="3" y1="10" x2="21" y2="10" />
			</svg>
			Länder-Kalender
		</button>
	</nav>

	<!-- Inhalt -->
	<div class="min-h-0 flex-1">
		{#if viewMode === 'karte'}
			<div class="flex h-full flex-col md:flex-row">
				<!-- Seitenleiste -->
				<aside
					class="flex w-full shrink-0 flex-col overflow-hidden border-b border-slate-200 bg-white
						md:h-full md:w-[440px] md:border-b-0 md:border-r md:shadow-sm"
					style="max-height: 55vh;"
					class:max-h-none={false}
				>
					<style>
						@media (min-width: 768px) {
							aside { max-height: none !important; }
						}
					</style>
					<SearchPanel {result} />
				</aside>

				<!-- Karte -->
				<main class="relative flex-1" style="min-height: 45vh;">
					<Map
						lat={mapLat}
						lon={mapLon}
						radiusKm={store.radiusKm}
						regions={result?.regions ?? []}
						onmove={handleMapMove}
					/>
					<div class="absolute bottom-2 right-2 rounded-lg bg-white/90 px-2 py-1 text-[10px] text-slate-400 shadow-sm backdrop-blur">
						© OpenStreetMap-Mitwirkende
					</div>
				</main>
			</div>
		{:else}
			<CalendarView />
		{/if}
	</div>
</div>
