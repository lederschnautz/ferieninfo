<script lang="ts">
	import { untrack } from 'svelte';
	import regionsData from '$lib/data/regions.json';
	import type { Region, HolidayStatus } from '$lib/types';
	import { searchStore } from '$lib/stores/search';
	import { haversineDistance } from '$lib/utils/geo';

	const allRegions = regionsData as Region[];

	const ALL_COUNTRIES = [
		{ code: 'DE', name: 'Deutschland', flag: '🇩🇪' },
		{ code: 'AT', name: 'Österreich', flag: '🇦🇹' },
		{ code: 'CH', name: 'Schweiz', flag: '🇨🇭' },
		{ code: 'NL', name: 'Niederlande', flag: '🇳🇱' },
		{ code: 'BE', name: 'Belgien', flag: '🇧🇪' },
		{ code: 'LU', name: 'Luxemburg', flag: '🇱🇺' }
	] as const;

	type CountryCode = (typeof ALL_COUNTRIES)[number]['code'];

	const regionsByCountry: Record<string, Region[]> = Object.fromEntries(
		ALL_COUNTRIES.map((c) => [c.code, allRegions.filter((r) => r.country === c.code)])
	);

	function countryMeta(code: string) {
		return ALL_COUNTRIES.find((c) => c.code === code)!;
	}

	// Datum aus dem gemeinsamen Store (synchron mit Kartenansicht)
	const date = $derived($searchStore.date);
	function setDate(d: string) {
		searchStore.update((s) => ({ ...s, date: d }));
	}

	// Sichtbare Länder in Anzeigereihenfolge (Drag & Drop)
	let countryOrder = $state<CountryCode[]>(['DE', 'AT', 'CH']);
	let expanded = $state<string[]>(['DE', 'AT', 'CH']);
	let hideNoHoliday = $state(false);

	// Drag-State
	let draggedCode = $state<string | null>(null);
	let dragOverCode = $state<string | null>(null);

	let statuses = $state(new Map<string, HolidayStatus>());
	let loadedDates = $state<Record<string, string>>({});
	let loadingSet = $state<string[]>([]);

	// Nicht sichtbare Länder (für den "+ Hinzufügen"-Bereich)
	const hiddenCountries = $derived(ALL_COUNTRIES.filter((c) => !countryOrder.includes(c.code)));

	async function fetchCountry(code: string, d: string) {
		if (loadingSet.includes(code)) return;
		loadingSet = [...loadingSet, code];
		try {
			const regs = regionsByCountry[code] ?? [];
			const res = await fetch('/api/holidays', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ regions: regs, date: d })
			});
			if (res.ok) {
				const data: HolidayStatus[] = await res.json();
				const next = new Map(statuses);
				for (const s of data) next.set(s.regionCode, s);
				statuses = next;
				loadedDates = { ...loadedDates, [code]: d };
			}
		} finally {
			loadingSet = loadingSet.filter((c) => c !== code);
		}
	}

	// Wenn sich das Datum ändert: alle aufgeklappten Länder neu laden
	$effect(() => {
		const d = date;
		untrack(() => {
			for (const c of expanded) void fetchCountry(c, d);
		});
	});

	function addCountry(code: CountryCode) {
		if (countryOrder.includes(code)) return;
		countryOrder = [...countryOrder, code];
		expanded = [...expanded, code];
		void fetchCountry(code, date);
	}

	function removeCountry(code: string) {
		countryOrder = countryOrder.filter((c) => c !== code);
		expanded = expanded.filter((c) => c !== code);
	}

	function toggleExpand(code: string) {
		if (expanded.includes(code)) {
			expanded = expanded.filter((c) => c !== code);
		} else {
			expanded = [...expanded, code];
			void fetchCountry(code, date);
		}
	}

	// Drag & Drop Handlers
	function onDragStart(e: DragEvent, code: string) {
		e.dataTransfer?.setData('text/plain', code);
		draggedCode = code;
	}

	function onDragOver(e: DragEvent, code: string) {
		e.preventDefault();
		if (draggedCode && draggedCode !== code) dragOverCode = code;
	}

	function onDrop(e: DragEvent, targetCode: string) {
		e.preventDefault();
		if (!draggedCode || draggedCode === targetCode) {
			draggedCode = null;
			dragOverCode = null;
			return;
		}
		const newOrder = [...countryOrder] as CountryCode[];
		const fromIdx = newOrder.indexOf(draggedCode as CountryCode);
		const toIdx = newOrder.indexOf(targetCode as CountryCode);
		if (fromIdx !== -1 && toIdx !== -1) {
			newOrder.splice(fromIdx, 1);
			newOrder.splice(toIdx, 0, draggedCode as CountryCode);
			countryOrder = newOrder;
		}
		draggedCode = null;
		dragOverCode = null;
	}

	function onDragEnd() {
		draggedCode = null;
		dragOverCode = null;
	}

	function isStale(code: string) {
		return loadedDates[code] !== undefined && loadedDates[code] !== date;
	}

	function isLoading(code: string) {
		return loadingSet.includes(code);
	}

	function getCountrySummary(code: string) {
		const regs = regionsByCountry[code] ?? [];
		let pub = 0, school = 0, both = 0;
		for (const r of regs) {
			const s = statuses.get(r.code);
			if (!s) continue;
			if (s.isPublicHoliday && s.isSchoolHoliday) both++;
			else if (s.isPublicHoliday) pub++;
			else if (s.isSchoolHoliday) school++;
		}
		return { pub, school, both, total: regs.length, loaded: !!loadedDates[code] };
	}

	function regionBadgeClass(s: HolidayStatus | null): string {
		if (!s || (!s.isPublicHoliday && !s.isSchoolHoliday)) return 'text-slate-300';
		if (s.isPublicHoliday && s.isSchoolHoliday) return 'bg-orange-100 text-orange-700';
		if (s.isPublicHoliday) return 'bg-purple-100 text-purple-700';
		return 'bg-blue-100 text-blue-700';
	}

	function regionBadgeText(s: HolidayStatus | null): string {
		if (!s) return '—';
		if (s.isPublicHoliday && s.isSchoolHoliday)
			return `${s.publicHolidayName ?? 'Feiertag'} · Schulferien`;
		if (s.isPublicHoliday) return s.publicHolidayName ?? 'Feiertag';
		if (s.isSchoolHoliday) return s.schoolHolidayName ?? 'Schulferien';
		return '—';
	}

	const mapLocation = $derived($searchStore.location);

	function formatPop(pop: number): string {
		if (pop >= 1_000_000) return (pop / 1_000_000).toFixed(1) + ' Mio.';
		return Math.round(pop / 1_000) + ' Tsd.';
	}

	function getDistKm(region: Region): number | null {
		if (!mapLocation) return null;
		return haversineDistance(mapLocation.lat, mapLocation.lon, region.lat, region.lon);
	}

	function sortedRegions(regions: Region[]): Region[] {
		const weight = (r: Region) => {
			const s = statuses.get(r.code);
			if (!s || (!s.isPublicHoliday && !s.isSchoolHoliday)) return 0;
			if (s.isPublicHoliday && s.isSchoolHoliday) return 3;
			if (s.isPublicHoliday) return 2;
			return 1;
		};
		const filtered = hideNoHoliday
			? regions.filter((r) => {
					const s = statuses.get(r.code);
					return s && (s.isPublicHoliday || s.isSchoolHoliday);
				})
			: regions;
		return [...filtered].sort((a, b) => weight(b) - weight(a) || a.name.localeCompare(b.name, 'de'));
	}
</script>

<div class="flex h-full flex-col overflow-hidden">
	<!-- Sticky Header -->
	<div class="shrink-0 border-b border-slate-200 bg-white px-6 py-4 space-y-3">
		<!-- Zeile 1: Datum + Filter -->
		<div class="flex flex-wrap items-end gap-3">
			<div>
				<label class="mb-1 block text-[11px] font-semibold uppercase tracking-widest text-slate-400" for="cal-date">
					Datum
				</label>
				<input
					id="cal-date"
					type="date"
					value={date}
					oninput={(e) => setDate((e.target as HTMLInputElement).value)}
					class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none transition focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-500/20"
				/>
			</div>
			<div class="flex flex-wrap items-center gap-2 pb-0.5">
				<span class="flex items-center gap-1.5 text-xs text-slate-500">
					<span class="inline-block h-2.5 w-2.5 rounded-full bg-purple-400"></span> Feiertag
				</span>
				<span class="flex items-center gap-1.5 text-xs text-slate-500">
					<span class="inline-block h-2.5 w-2.5 rounded-full bg-blue-400"></span> Schulferien
				</span>
				<span class="flex items-center gap-1.5 text-xs text-slate-500">
					<span class="inline-block h-2.5 w-2.5 rounded-full bg-orange-400"></span> Beides
				</span>
				<label class="flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors">
					<input type="checkbox" bind:checked={hideNoHoliday} class="h-3.5 w-3.5 rounded accent-teal-600" />
					Ohne Feiertag / Ferien ausblenden
				</label>
				{#if mapLocation}
					<span class="flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-700">
						<svg class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
							<path stroke-linecap="round" stroke-linejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
							<path stroke-linecap="round" stroke-linejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
						</svg>
						Distanzen ab {mapLocation.name}
					</span>
				{/if}
			</div>
		</div>

		<!-- Zeile 2: Drag & Drop Länder-Auswahl -->
		<div>
			<p class="mb-1.5 text-[11px] font-semibold uppercase tracking-widest text-slate-400">
				Länder — ziehen zum Sortieren
			</p>
			<div class="flex flex-wrap items-center gap-1.5">
				<!-- Aktive Länder (draggable) -->
				{#each countryOrder as code (code)}
					{@const c = countryMeta(code)}
					<div
						draggable="true"
						ondragstart={(e) => onDragStart(e, code)}
						ondragover={(e) => onDragOver(e, code)}
						ondrop={(e) => onDrop(e, code)}
						ondragend={onDragEnd}
						role="listitem"
						class="flex items-center gap-1.5 rounded-xl border bg-white py-1 pl-1.5 pr-2 text-sm
							select-none cursor-grab transition-all duration-150
							{draggedCode === code ? 'opacity-30 scale-95' : ''}
							{dragOverCode === code && draggedCode !== code
								? 'border-teal-400 bg-teal-50 shadow-sm'
								: 'border-slate-200 hover:border-slate-300'}"
					>
						<!-- Drag handle -->
						<svg class="h-3.5 w-3.5 shrink-0 text-slate-300" viewBox="0 0 16 16" fill="currentColor">
							<circle cx="5" cy="4" r="1.2"/><circle cx="11" cy="4" r="1.2"/>
							<circle cx="5" cy="8" r="1.2"/><circle cx="11" cy="8" r="1.2"/>
							<circle cx="5" cy="12" r="1.2"/><circle cx="11" cy="12" r="1.2"/>
						</svg>
						<span class="text-base leading-none">{c.flag}</span>
						<span class="text-xs font-semibold text-slate-700">{c.name}</span>
						<button
							onclick={() => removeCountry(code)}
							aria-label="{c.name} entfernen"
							class="ml-0.5 rounded-md p-0.5 text-slate-300 hover:bg-red-50 hover:text-red-500 transition-colors"
						>
							<svg class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
								<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
							</svg>
						</button>
					</div>
				{/each}

				<!-- Trennlinie wenn beide Gruppen sichtbar -->
				{#if hiddenCountries.length > 0 && countryOrder.length > 0}
					<span class="text-slate-200">|</span>
				{/if}

				<!-- Nicht aktive Länder (hinzufügbar) -->
				{#each hiddenCountries as c}
					<button
						onclick={() => addCountry(c.code)}
						class="flex items-center gap-1 rounded-xl border border-dashed border-slate-300 px-2 py-1
							text-xs text-slate-400 transition-colors hover:border-teal-400 hover:bg-teal-50 hover:text-teal-700"
					>
						<svg class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
							<path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/>
						</svg>
						<span>{c.flag}</span>
						<span class="font-medium">{c.name}</span>
					</button>
				{/each}
			</div>
		</div>
	</div>

	<!-- Scrollbarer Inhalt -->
	<div class="flex-1 overflow-y-auto">
		{#if countryOrder.length === 0}
			<div class="flex h-full items-center justify-center text-sm text-slate-400">
				Keine Länder ausgewählt — oben hinzufügen
			</div>
		{:else}
			<div class="grid grid-cols-1 gap-4 p-6 lg:grid-cols-2 xl:grid-cols-3">
				{#each countryOrder as code (code)}
					{@const country = countryMeta(code)}
					{@const sum = getCountrySummary(code)}
					{@const isOpen = expanded.includes(code)}
					{@const loading = isLoading(code)}
					{@const stale = isStale(code)}

					<div class="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
						<!-- Länder-Header -->
						<button
							onclick={() => toggleExpand(code)}
							class="flex w-full items-center gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50"
						>
							<span class="text-xl">{country.flag}</span>
							<div class="min-w-0 flex-1 text-left">
								<span class="text-sm font-bold text-slate-800">{country.name}</span>
								{#if sum.loaded && !loading}
									<div class="mt-0.5 flex flex-wrap gap-1">
										{#if sum.pub > 0}
											<span class="rounded-full bg-purple-50 px-1.5 py-0.5 text-[10px] font-semibold text-purple-700">
												{sum.pub} Feiertag{sum.pub !== 1 ? 'e' : ''}
											</span>
										{/if}
										{#if sum.school > 0}
											<span class="rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
												{sum.school} Schulferien
											</span>
										{/if}
										{#if sum.both > 0}
											<span class="rounded-full bg-orange-50 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700">
												{sum.both} beides
											</span>
										{/if}
										{#if sum.pub + sum.school + sum.both === 0}
											<span class="text-[10px] text-slate-400">Kein Feiertag / Ferien</span>
										{/if}
									</div>
								{:else if !sum.loaded && !loading}
									<p class="mt-0.5 text-[10px] text-slate-400">Zum Laden aufklappen</p>
								{/if}
							</div>
							{#if loading}
								<svg class="h-4 w-4 shrink-0 animate-spin text-teal-500" viewBox="0 0 24 24" fill="none">
									<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
									<path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
								</svg>
							{:else}
								<svg
									class="h-4 w-4 shrink-0 text-slate-400 transition-transform {isOpen ? 'rotate-180' : ''}"
									fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"
								>
									<path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/>
								</svg>
							{/if}
						</button>

						<!-- Regionen-Liste -->
						{#if isOpen}
							<div class="border-t border-slate-100">
								{#if loading && !sum.loaded}
									<div class="flex items-center justify-center gap-2 py-6 text-sm text-slate-400">
										<svg class="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
											<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
											<path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
										</svg>
										Lade Feiertage …
									</div>
								{:else}
									{#each sortedRegions(regionsByCountry[code] ?? []) as region}
										{@const s = statuses.get(region.code) ?? null}
										{@const hasHoliday = s && (s.isPublicHoliday || s.isSchoolHoliday)}
										{@const distKm = getDistKm(region)}
										<div class="flex items-center gap-2 px-4 py-2 {hasHoliday ? 'bg-slate-50/60' : ''}">
											<div class="min-w-0 flex-1">
												<span class="text-sm {hasHoliday ? 'font-semibold text-slate-800' : 'font-normal text-slate-600'}">
													{region.name}
												</span>
												<div class="flex gap-2 text-[10px] text-slate-400">
													<span>{formatPop(region.population)}</span>
													{#if distKm !== null}
														<span>· {Math.round(distKm)} km</span>
													{/if}
												</div>
											</div>
											{#if stale || (!sum.loaded && !loading)}
												<span class="shrink-0 text-xs text-slate-300">—</span>
											{:else}
												<span class="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold {regionBadgeClass(s)}">
													{regionBadgeText(s)}
												</span>
											{/if}
										</div>
									{/each}
								{/if}
							</div>
						{/if}
					</div>
				{/each}
			</div>
		{/if}
	</div>
</div>
