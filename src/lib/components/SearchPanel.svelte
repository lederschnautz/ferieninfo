<script lang="ts">
	import { searchStore } from '$lib/stores/search';
	import type { GeocodingResult, Region, RegionResult, HolidayStatus, ScoreResult } from '$lib/types';
	import ScoreGauge from './ScoreGauge.svelte';

	let { result = null }: { result: ScoreResult | null } = $props();

	let query = $state('');
	let suggestions: (GeocodingResult & { osmTypeLabel?: string | null })[] = $state([]);
	let showSuggestions = $state(false);
	let regionsExpanded = $state(true);
	let debounceTimer: ReturnType<typeof setTimeout>;

	// Wenn Ort via Karten-Drag/Click gesetzt wird, Input-Feld synchronisieren
	$effect(() => {
		const loc = $searchStore.location;
		if (loc) {
			const newName = (loc.name as string) || (loc.displayName as string).split(',')[0];
			if (newName !== query) query = newName;
		}
	});

	const store = $derived($searchStore);
	const activeCount = $derived(
		(store.rawRegions ?? []).filter((r) => !store.excludedRegions.includes(r.code)).length
	);

	function onQueryInput() {
		clearTimeout(debounceTimer);
		if (query.length < 2) {
			suggestions = [];
			showSuggestions = false;
			return;
		}
		debounceTimer = setTimeout(fetchSuggestions, 300);
	}

	async function fetchSuggestions() {
		const res = await fetch(
			`/api/geocode?q=${encodeURIComponent(query)}&mode=${store.searchMode}`
		);
		if (res.ok) {
			suggestions = await res.json();
			showSuggestions = suggestions.length > 0;
		}
	}

	function selectLocation(loc: GeocodingResult) {
		searchStore.update((s) => ({ ...s, location: loc }));
		query = (loc.name as string) || (loc.displayName as string).split(',')[0];
		showSuggestions = false;
		suggestions = [];
	}

	function clearLocation() {
		searchStore.update((s) => ({ ...s, location: null, rawRegions: null, excludedRegions: [] }));
		query = '';
		showSuggestions = false;
	}

	async function search() {
		const { location, date, radiusKm } = $searchStore;
		if (!location) return;

		searchStore.update((s) => ({
			...s,
			isLoading: true,
			error: null,
			rawRegions: null,
			excludedRegions: []
		}));

		try {
			const regRes = await fetch(
				`/api/regions?lat=${location.lat}&lon=${location.lon}&radius=${radiusKm}`
			);
			if (!regRes.ok) throw new Error('Regionen konnten nicht geladen werden');
			const regions: Array<Region & { distanceKm: number }> = await regRes.json();

			if (regions.length === 0) {
				searchStore.update((s) => ({
					...s,
					isLoading: false,
					error: 'Keine Regionen im gewählten Radius gefunden.'
				}));
				return;
			}

			const holRes = await fetch('/api/holidays', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ regions, date })
			});
			if (!holRes.ok) throw new Error('Feiertagsdaten konnten nicht geladen werden');
			const statuses: HolidayStatus[] = await holRes.json();

			const regionResults: RegionResult[] = regions.map((r) => ({
				...r,
				holidayStatus: statuses.find((s) => s.regionCode === r.code) ?? {
					regionCode: r.code,
					isPublicHoliday: false,
					isSchoolHoliday: false
				}
			}));

			searchStore.update((s) => ({ ...s, isLoading: false, rawRegions: regionResults }));
		} catch (e) {
			searchStore.update((s) => ({
				...s,
				isLoading: false,
				error: e instanceof Error ? e.message : 'Unbekannter Fehler'
			}));
		}
	}

	function toggleRegion(code: string) {
		searchStore.update((s) => ({
			...s,
			excludedRegions: s.excludedRegions.includes(code)
				? s.excludedRegions.filter((c) => c !== code)
				: [...s.excludedRegions, code]
		}));
	}

	function getBadgeStyle(r: RegionResult): string {
		const { isPublicHoliday, isSchoolHoliday } = r.holidayStatus;
		if (isPublicHoliday && isSchoolHoliday) return 'bg-orange-100 text-orange-700';
		if (isPublicHoliday) return 'bg-purple-100 text-purple-700';
		if (isSchoolHoliday) return 'bg-blue-100 text-blue-700';
		return 'bg-slate-100 text-slate-500';
	}

	function getBadgeText(r: RegionResult): string {
		const { isPublicHoliday, isSchoolHoliday } = r.holidayStatus;
		if (isPublicHoliday && isSchoolHoliday) return 'Feiertag + Ferien';
		if (isPublicHoliday) return r.holidayStatus.publicHolidayName ?? 'Feiertag';
		if (isSchoolHoliday) return r.holidayStatus.schoolHolidayName ?? 'Schulferien';
		return 'Kein Feiertag';
	}
</script>

<!-- Zone 1: fixe Header + Controls -->
<div class="shrink-0 border-b border-slate-100 bg-white">
	<!-- Branding -->
	<div class="flex items-center gap-3 px-5 py-4">
		<div class="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 shadow-sm">
			<svg class="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
				<path stroke-linecap="round" stroke-linejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
				<path stroke-linecap="round" stroke-linejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
			</svg>
		</div>
		<div>
			<h1 class="text-base font-extrabold leading-tight text-slate-900">ferieninfo</h1>
			<p class="text-xs text-slate-400">Besucheraufkommen einschätzen</p>
		</div>
	</div>

	<div class="flex flex-col gap-4 px-5 pb-5">
		<!-- Suchmodus-Toggle -->
		<div class="flex rounded-xl bg-slate-100 p-1 gap-1">
			<button
				onclick={() => searchStore.update((s) => ({ ...s, searchMode: 'ort' }))}
				class="flex-1 rounded-lg py-2 text-xs font-semibold transition-all
					{store.searchMode === 'ort'
						? 'bg-white text-teal-700 shadow-sm'
						: 'text-slate-500 hover:text-slate-700'}"
			>
				Ort / Region
			</button>
			<button
				onclick={() => searchStore.update((s) => ({ ...s, searchMode: 'attraktion' }))}
				class="flex-1 rounded-lg py-2 text-xs font-semibold transition-all
					{store.searchMode === 'attraktion'
						? 'bg-white text-teal-700 shadow-sm'
						: 'text-slate-500 hover:text-slate-700'}"
			>
				Attraktion / POI
			</button>
		</div>

		<!-- Ortssuche -->
		<div class="relative">
			<label class="mb-1.5 block text-[11px] font-semibold uppercase tracking-widest text-slate-400" for="location">
				{store.searchMode === 'attraktion' ? 'Attraktion oder Ziel' : 'Ort oder Region'}
			</label>
			<div class="relative">
				<div class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
					<svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
						<circle cx="11" cy="11" r="8" />
						<path stroke-linecap="round" stroke-linejoin="round" d="m21 21-4.35-4.35" />
					</svg>
				</div>
				<input
					id="location"
					type="text"
					bind:value={query}
					oninput={onQueryInput}
					placeholder={store.searchMode === 'attraktion'
						? 'z. B. Disneyland, Neuschwanstein …'
						: 'z. B. München, Schwarzwald …'}
					class="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-8 text-sm placeholder:text-slate-400 outline-none transition focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-500/20"
				/>
				{#if query}
					<button
						onclick={clearLocation}
						aria-label="Suche zurücksetzen"
						class="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
					>
						<svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
							<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
						</svg>
					</button>
				{/if}
			</div>
			{#if showSuggestions}
				<ul class="absolute z-50 mt-1.5 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
					{#each suggestions as s}
						<li>
							<button
								class="flex w-full items-start gap-3 px-3 py-2.5 text-left transition-colors hover:bg-teal-50"
								onclick={() => selectLocation(s)}
							>
								<div class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-600">
									<svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
										<path stroke-linecap="round" stroke-linejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
										<path stroke-linecap="round" stroke-linejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
									</svg>
								</div>
								<div class="min-w-0 flex-1">
									<div class="flex items-center gap-1.5">
										<span class="truncate text-sm font-semibold text-slate-800">{s.name}</span>
										{#if s.osmTypeLabel}
											<span class="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
												{s.osmTypeLabel}
											</span>
										{/if}
									</div>
									<p class="truncate text-xs text-slate-400">
										{(s.displayName as string).split(',').slice(1, 3).join(',').trim()}
									</p>
								</div>
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</div>

		<!-- Datum -->
		<div>
			<label class="mb-1.5 block text-[11px] font-semibold uppercase tracking-widest text-slate-400" for="date">
				Datum
			</label>
			<input
				id="date"
				type="date"
				value={store.date}
				oninput={(e) =>
					searchStore.update((s) => ({ ...s, date: (e.target as HTMLInputElement).value }))}
				class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-500/20"
			/>
		</div>

		<!-- Radius -->
		<div>
			<div class="mb-1.5 flex items-center justify-between">
				<label class="text-[11px] font-semibold uppercase tracking-widest text-slate-400" for="radius">
					Einzugsgebiet
				</label>
				<span class="rounded-lg bg-teal-50 px-2 py-0.5 text-sm font-bold text-teal-700">
					{store.radiusKm} km
				</span>
			</div>
			<input
				id="radius"
				type="range"
				min="25"
				max="500"
				step="25"
				value={store.radiusKm}
				oninput={(e) =>
					searchStore.update((s) => ({
						...s,
						radiusKm: parseInt((e.target as HTMLInputElement).value)
					}))}
				class="w-full accent-teal-600"
			/>
			<div class="mt-1 flex justify-between text-[11px] text-slate-300">
				<span>25 km</span>
				<span>Näherung via Zentroid</span>
				<span>500 km</span>
			</div>
		</div>

		<!-- CTA -->
		<button
			onclick={search}
			disabled={!store.location || store.isLoading}
			class="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
		>
			{#if store.isLoading}
				<svg class="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
					<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
					<path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
				</svg>
				Berechne …
			{:else}
				<svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
					<path stroke-linecap="round" stroke-linejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
				</svg>
				Aufkommen berechnen
			{/if}
		</button>

		<!-- Fehler -->
		{#if store.error}
			<div class="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700">
				<svg class="mt-0.5 h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
					<circle cx="12" cy="12" r="10" />
					<path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4m0 4h.01" />
				</svg>
				{store.error}
			</div>
		{/if}
	</div>
</div>

<!-- Zone 2: scrollbare Ergebnisse -->
{#if result}
	<div class="flex-1 overflow-y-auto">
		<div class="flex flex-col gap-4 p-5">
			<!-- Score-Card -->
			<div class="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
				<ScoreGauge score={result.score} />

				<div class="mt-4 grid grid-cols-2 gap-2.5">
					<div class="rounded-xl bg-slate-50 p-3">
						<p class="text-[10px] font-semibold uppercase tracking-widest text-slate-400">Bevölkerung</p>
						<p class="mt-1 text-lg font-extrabold text-slate-800">
							{(result.totalPopulation / 1_000_000).toFixed(1)} Mio.
						</p>
					</div>
					<div class="rounded-xl bg-slate-50 p-3">
						<p class="text-[10px] font-semibold uppercase tracking-widest text-slate-400">Im Urlaub</p>
						<p class="mt-1 text-lg font-extrabold text-slate-800">
							{(result.populationOnHoliday / 1_000_000).toFixed(1)} Mio.
						</p>
					</div>
				</div>

				{#if result.isWeekend}
					<div class="mt-3 flex items-center gap-2 rounded-xl bg-teal-50 px-3 py-2">
						<svg class="h-4 w-4 shrink-0 text-teal-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
							<path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
						</svg>
						<p class="text-xs font-medium text-teal-700">Wochenend-Bonus (+20 Punkte) eingerechnet</p>
					</div>
				{/if}
			</div>

			<!-- Demografische Aufschlüsselung -->
			<div class="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
				<h2 class="mb-3 text-[11px] font-semibold uppercase tracking-widest text-slate-400">
					Nach Zielgruppe
				</h2>
				<div class="flex flex-col gap-3">
					{#each result.demographicScores as d}
						<div class="flex items-center gap-3">
							<span class="w-24 shrink-0 text-xs font-semibold text-slate-700">{d.label}</span>
							<div class="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
								<div
									class="h-full rounded-full transition-all duration-700 ease-out"
									style="width: {d.score}%; background-color: {d.color}"
								></div>
							</div>
							<span class="w-8 shrink-0 text-right text-xs font-bold" style="color: {d.color}">
								{d.score}
							</span>
						</div>
					{/each}
				</div>
				<p class="mt-3 text-[10px] leading-relaxed text-slate-400">
					Schulferien-Gewichtung variiert je Zielgruppe. Feiertage gelten für alle gleich.
				</p>
			</div>

			<!-- Regionen-Filter -->
			{#if store.rawRegions && store.rawRegions.length > 0}
				<div class="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
					<button
						onclick={() => (regionsExpanded = !regionsExpanded)}
						class="flex w-full items-center justify-between px-4 py-3.5 transition-colors hover:bg-slate-50"
					>
						<div class="flex items-center gap-2.5">
							<h2 class="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
								Regionen im Radius
							</h2>
							<span class="rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-bold text-teal-700">
								{activeCount} / {store.rawRegions.length}
							</span>
						</div>
						<svg
							class="h-4 w-4 text-slate-400 transition-transform {regionsExpanded ? 'rotate-180' : ''}"
							fill="none"
							viewBox="0 0 24 24"
							stroke="currentColor"
							stroke-width="2"
						>
							<path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" />
						</svg>
					</button>

					{#if regionsExpanded}
						<div class="divide-y divide-slate-50 border-t border-slate-100">
							{#each store.rawRegions as region}
								{@const excluded = store.excludedRegions.includes(region.code)}
								{@const badge = getBadgeStyle(region)}
								<label
									class="flex cursor-pointer items-center gap-3 px-4 py-2.5 transition-colors hover:bg-slate-50 {excluded ? 'opacity-40' : ''}"
								>
									<input
										type="checkbox"
										checked={!excluded}
										onchange={() => toggleRegion(region.code)}
										class="h-3.5 w-3.5 rounded border-slate-300 accent-teal-600"
									/>
									<div class="min-w-0 flex-1">
										<span class="text-sm font-semibold text-slate-800">{region.name}</span>
										<span class="ml-1.5 text-xs text-slate-400">{Math.round(region.distanceKm)} km</span>
									</div>
									<span class="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold {badge}">
										{getBadgeText(region)}
									</span>
								</label>
							{/each}
						</div>
					{/if}
				</div>
			{/if}
		</div>
	</div>
{/if}
