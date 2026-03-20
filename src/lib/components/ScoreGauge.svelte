<script lang="ts">
	import { getScoreColor, getScoreLabel } from '$lib/utils/score';

	let { score = 0 }: { score: number } = $props();

	const R = 72;
	const cx = 100;
	const cy = 92;
	const circumference = Math.PI * R;

	const strokeDashoffset = $derived(circumference - (score / 100) * circumference);
	const color = $derived(getScoreColor(score));
	const label = $derived(getScoreLabel(score));
</script>

<div class="flex flex-col items-center">
	<svg viewBox="0 0 200 100" class="w-52" aria-label="Score {score}%">
		<!-- Hintergrund-Arc -->
		<path
			d="M {cx - R} {cy} A {R} {R} 0 0 1 {cx + R} {cy}"
			fill="none"
			stroke="#f1f5f9"
			stroke-width="14"
			stroke-linecap="round"
		/>
		<!-- Score-Arc -->
		<path
			d="M {cx - R} {cy} A {R} {R} 0 0 1 {cx + R} {cy}"
			fill="none"
			stroke={color}
			stroke-width="14"
			stroke-linecap="round"
			stroke-dasharray={circumference}
			stroke-dashoffset={strokeDashoffset}
			style="transition: stroke-dashoffset 600ms cubic-bezier(0.4,0,0.2,1), stroke 300ms ease;"
		/>
		<!-- Score-Zahl -->
		<text
			x={cx - 10}
			y={cy - 8}
			text-anchor="middle"
			font-size="44"
			font-weight="800"
			font-family="Inter, system-ui, sans-serif"
			fill="#0f172a"
		>{score}</text>
		<text
			x={cx + 28}
			y={cy - 22}
			text-anchor="middle"
			font-size="16"
			font-weight="600"
			font-family="Inter, system-ui, sans-serif"
			fill="#94a3b8"
		>%</text>
	</svg>
	<span class="text-sm font-bold tracking-wide" style="color: {color}">{label}</span>
</div>
