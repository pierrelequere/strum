<script lang="ts">
  // Vue « main » : le manche vu de face, et une main dessinée au trait
  // dont chaque doigt va se poser sur sa case.
  import { chordShape, chordFrName, TUNINGS, FINGER_NAMES } from '../lib/theory';
  import { prefs } from '../lib/stores';

  let { name }: { name: string } = $props();
  const inst = $derived($prefs.instrument);
  const strings = $derived(TUNINGS[inst]);
  const s = $derived(chordShape(name, inst));
  const mirror = $derived($prefs.lefty);
  const W = 340;
  const nutX = 52;
  const fw = 56;
  const sy = $derived(strings.length === 6 ? [38, 54, 70, 86, 102, 118].map((y) => y - 2) : [42, 64, 86, 108]);
  const X = (x: number) => (mirror ? W - x : x);
  const base = $derived(s?.baseFret ?? 1);
  const fx = (f: number) => nutX + (f - base + 0.72) * fw;

  interface F { n: number; x: number; y: number; kx: number; used: boolean; barreTo?: number }
  const fingers = $derived.by<F[]>(() => {
    const out: F[] = [];
    for (let n = 1; n <= 4; n++) {
      const kx = 96 + (n - 1) * 52;
      const idx = s ? s.fingers.map((v, i) => (v === n ? i : -1)).filter((i) => i >= 0) : [];
      if (!s || !idx.length) {
        out.push({ n, x: kx + 6, y: 168, kx, used: false });
        continue;
      }
      const f = s.frets[idx[0]];
      const ys = idx.map((i) => sy[i]);
      out.push({ n, x: fx(f), y: Math.max(...ys), kx, used: true, barreTo: idx.length > 1 ? Math.min(...ys) : undefined });
    }
    return out;
  });
  const label = $derived(
    s
      ? `Vue main pour ${chordFrName(name)}. ` +
          fingers.filter((f) => f.used).map((f) => `${FINGER_NAMES[f.n]} posé`).join(', ') +
          (fingers.some((f) => !f.used) ? `. Les autres doigts restent repliés.` : '')
      : ''
  );
</script>

{#if s}
  <svg viewBox="0 0 {W} 250" class="hand" role="img" aria-label={label}>
    <!-- manche -->
    <rect x="20" y="30" width={W - 40} height="90" class="wood" />
    {#if base === 1}
      <line x1={X(nutX)} x2={X(nutX)} y1="30" y2="120" class="nut" />
    {:else}
      <text x={X(nutX - 10)} y="24" class="lbl">case {base}</text>
    {/if}
    {#each [1, 2, 3, 4, 5] as k}
      <line x1={X(nutX + k * fw)} x2={X(nutX + k * fw)} y1="30" y2="120" class="fret" />
    {/each}
    {#each sy as y, i}
      <line x1={X(22)} x2={X(W - 22)} y1={y} y2={y} class="str" />
      <text x={X(10)} y={y + 4} class="lbl" text-anchor="middle">{strings[i].name}</text>
    {/each}
    <!-- pouce, derrière le manche -->
    <path d="M{X(118)} 30 C {X(114)} 12, {X(150)} 6, {X(168)} 16" class="thumb" />
    <text x={X(176)} y="14" class="hand-note">pouce derrière</text>
    <!-- paume -->
    <path d="M{X(60)} 250 C {X(70)} 205, {X(110)} 188, {X(170)} 186 S {X(286)} 200, {X(300)} 250" class="palm" />
    <!-- doigts -->
    {#each fingers as f}
      {@const tipY = f.used ? f.y + 9 : f.y}
      {@const d = `M${X(f.kx)} 192 Q ${X(f.kx)} ${(192 + tipY) / 2 + 10} ${X(f.x)} ${tipY}`}
      <path {d} class="finger-out" />
      <path {d} class="finger-in" />
      {#if f.used}
        {#if f.barreTo !== undefined}
          <rect x={X(f.x) - 8} y={f.barreTo - 8} width="16" height={f.y - f.barreTo + 16} rx="8" class="tip f{f.n}" />
        {:else}
          <circle cx={X(f.x)} cy={f.y} r={strings.length === 6 ? 7.5 : 9.5} class="tip f{f.n}" />
        {/if}
        <text x={X(f.x)} y={f.y + 4} class="num">{f.n}</text>
      {/if}
    {/each}
  </svg>
{/if}

<style>
  .hand { width: 100%; max-width: 420px; height: auto; display: block; }
  .wood { fill: color-mix(in srgb, var(--wood) 16%, transparent); }
  .nut { stroke: var(--ink); stroke-width: 5; }
  .fret { stroke: var(--ink); stroke-width: 1.2; opacity: 0.6; }
  .str { stroke: var(--ink); stroke-width: 1.1; }
  .lbl { fill: var(--ink-2); font: 11px var(--mono); }
  .thumb { fill: none; stroke: var(--ink); stroke-width: 1.2; stroke-dasharray: 3 4; }
  .hand-note { fill: var(--mark); font: italic 12px var(--serif); }
  .palm { fill: none; stroke: var(--ink); stroke-width: 1.3; stroke-linecap: round; }
  .finger-out { fill: none; stroke: var(--ink); stroke-width: 17; stroke-linecap: round; }
  .finger-in { fill: none; stroke: var(--paper); stroke-width: 14.4; stroke-linecap: round; }
  .tip { stroke: var(--paper); stroke-width: 1.2; }
  .f1 { fill: var(--f1); }
  .f2 { fill: var(--f2); }
  .f3 { fill: var(--f3); }
  .f4 { fill: var(--f4); }
  .num { fill: var(--dot-ink); font: 500 11px var(--mono); text-anchor: middle; }
</style>
