<script lang="ts">
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';

	let { children } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<meta name="description" content="Besucheraufkommen für Freizeitziele schätzen – basierend auf Schulferien und Feiertagen im Umkreis." />
	<title>ferieninfo</title>
</svelte:head>

{@render children()}
