<script lang="ts">
  // Annotations tracées à la main : flèche, entourage, soulignement.
  interface Props { kind?: 'arrow' | 'circle' | 'underline' | 'arrow-down'; width?: number; height?: number; class?: string }
  let { kind = 'arrow', width = 90, height = 48, class: cls = '' }: Props = $props();
  const paths: Record<string, string> = {
    arrow: 'M4 38 C 22 14, 52 6, 80 14 M70 6 L81 14 L70 22',
    'arrow-down': 'M10 4 C 30 10, 40 26, 34 42 M26 34 L34 43 L42 34',
    circle: 'M50 6 C 18 4, 4 18, 6 28 C 8 42, 40 46, 66 42 C 88 38, 92 20, 76 12 C 64 6, 44 4, 30 9',
    underline: 'M3 8 C 30 4, 60 11, 88 5'
  };
</script>

<svg class="scribble {cls}" viewBox="0 0 {kind === 'underline' ? 92 : kind === 'arrow-down' ? 48 : 92} {kind === 'underline' ? 14 : 48}" {width} {height} aria-hidden="true">
  <path d={paths[kind]} class="hand-stroke draw" pathLength="1" />
</svg>

<style>
  .scribble { overflow: visible; display: block; }
  .draw { stroke-dasharray: 1; stroke-dashoffset: 1; animation: draw 520ms var(--ease) 200ms forwards; }
  @keyframes draw { to { stroke-dashoffset: 0; } }
  @media (prefers-reduced-motion: reduce) { .draw { animation: none; stroke-dashoffset: 0; } }
</style>
