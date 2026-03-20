<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { browser } from '$app/environment';
	import type { Map as LeafletMap, LayerGroup, Circle, Marker } from 'leaflet';
	import type { RegionResult } from '$lib/types';
	import { haversineDistance } from '$lib/utils/geo';

	let {
		lat = 51.1657,
		lon = 10.4515,
		radiusKm = 100,
		regions = [],
		onmove = undefined
	}: {
		lat?: number;
		lon?: number;
		radiusKm?: number;
		regions?: RegionResult[];
		onmove?: (lat: number, lon: number) => void;
	} = $props();

	let mapEl: HTMLDivElement;
	let map: LeafletMap | null = null;
	let circleLayer: Circle | null = null;
	let markersLayer: LayerGroup | null = null;
	let centerMarker: Marker | null = null;
	let lastRadiusKm = -1; // -1 erzwingt setView beim ersten Zeichnen

	onMount(async () => {
		if (!browser) return;
		const L = await import('leaflet');
		await import('leaflet/dist/leaflet.css');

		map = L.map(mapEl, { zoomControl: true }).setView([lat, lon], getZoom(radiusKm));

		L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
			attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
		}).addTo(map);

		// Klick auf Karte → Marker setzen
		map.on('click', (e) => {
			onmove?.(e.latlng.lat, e.latlng.lng);
		});

		drawLayers();
	});

	onDestroy(() => {
		map?.remove();
	});

	function getZoom(r: number): number {
		if (r <= 30) return 9;
		if (r <= 75) return 8;
		if (r <= 150) return 7;
		if (r <= 300) return 6;
		return 5;
	}

	async function drawLayers() {
		if (!map || !browser) return;
		const L = await import('leaflet');

		circleLayer?.remove();
		markersLayer?.remove();
		centerMarker?.remove();

		// Nur re-zentrieren, wenn Radius geändert oder Abstand > 10 km
		const center = map.getCenter();
		const dist = haversineDistance(center.lat, center.lng, lat, lon);
		const radiusChanged = radiusKm !== lastRadiusKm;
		if (dist > 10 || radiusChanged) {
			map.setView([lat, lon], getZoom(radiusKm));
		}
		lastRadiusKm = radiusKm;

		circleLayer = L.circle([lat, lon], {
			radius: radiusKm * 1000,
			color: '#0f766e',
			fillColor: '#0f766e',
			fillOpacity: 0.05,
			weight: 2
		}).addTo(map);

		const searchIcon = L.divIcon({
			html: `<div title="Ziehen oder Karte klicken" style="
				width:18px;height:18px;
				background:#0f766e;
				border:3px solid white;
				border-radius:50%;
				box-shadow:0 2px 8px rgba(0,0,0,.45);
				cursor:grab;
			"></div>`,
			className: '',
			iconSize: [18, 18],
			iconAnchor: [9, 9]
		});

		centerMarker = L.marker([lat, lon], { icon: searchIcon, draggable: true }).addTo(map);

		centerMarker.on('dragend', () => {
			if (centerMarker) {
				const pos = centerMarker.getLatLng();
				onmove?.(pos.lat, pos.lng);
			}
		});

		// Klicks auf den Zentrumsmarker sollen NICHT die Karte bewegen
		centerMarker.on('click', (e) => {
			(e as unknown as { originalEvent: Event }).originalEvent?.stopPropagation();
		});

		markersLayer = L.layerGroup().addTo(map);

		for (const r of regions) {
			const { isPublicHoliday, isSchoolHoliday } = r.holidayStatus;
			const color =
				isPublicHoliday && isSchoolHoliday
					? '#f97316'
					: isPublicHoliday
						? '#8b5cf6'
						: isSchoolHoliday
							? '#3b82f6'
							: '#94a3b8';

			const icon = L.divIcon({
				html: `<div style="width:10px;height:10px;background:${color};border:2px solid white;border-radius:50%;box-shadow:0 1px 3px rgba(0,0,0,.3)"></div>`,
				className: '',
				iconSize: [10, 10],
				iconAnchor: [5, 5]
			});

			const holidayText =
				isPublicHoliday && isSchoolHoliday
					? 'Feiertag + Schulferien'
					: isPublicHoliday
						? `Feiertag: ${r.holidayStatus.publicHolidayName ?? ''}`
						: isSchoolHoliday
							? `Schulferien: ${r.holidayStatus.schoolHolidayName ?? ''}`
							: 'Kein Feiertag';

			L.marker([r.lat, r.lon], { icon })
				.bindPopup(
					`<strong>${r.name}</strong><br>${holidayText}<br><small>${Math.round(r.distanceKm)} km entfernt</small>`
				)
				.on('click', (e) => {
					(e as unknown as { originalEvent: Event }).originalEvent?.stopPropagation();
				})
				.addTo(markersLayer);
		}
	}

	$effect(() => {
		lat;
		lon;
		radiusKm;
		regions;
		drawLayers();
	});
</script>

<div class="relative h-full w-full">
	<div bind:this={mapEl} class="h-full w-full rounded-xl"></div>
	<!-- Hint: nur anzeigen wenn kein Suchergebnis vorliegt -->
	{#if regions.length === 0}
		<div class="pointer-events-none absolute bottom-10 left-1/2 -translate-x-1/2 rounded-full bg-black/50 px-3 py-1.5 text-xs text-white backdrop-blur">
			Marker ziehen oder Karte klicken, um Ort zu setzen
		</div>
	{/if}
</div>
