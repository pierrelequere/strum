<script lang="ts">
  // Partition + tablature avec lecteur, via alphaTab (moteur open source, MPL-2.0),
  // l'équivalent de TuxGuitar dans le navigateur. Chargé seulement quand on en a besoin.
  import { onMount, onDestroy } from 'svelte';
  import type { AlphaTabApi, model } from '@coderline/alphatab';

  export type ScoreSource = { kind: 'tex'; text: string } | { kind: 'file'; data: ArrayBuffer; name: string };
  let {
    source,
    onscore,
    ontick,
    onplaying,
    preferTrack
  }: {
    source: ScoreSource;
    preferTrack?: (names: string[]) => number;
    onscore?: (score: model.Score) => void;
    ontick?: (tick: number) => void;
    onplaying?: (playing: boolean) => void;
  } = $props();

  /** Place la lecture à une position (en ticks). */
  export function seek(tick: number) {
    if (api) api.tickPosition = tick;
    ontick?.(tick);
  }
  export function toggle() {
    api?.playPause();
  }

  let host: HTMLElement;
  let viewport: HTMLElement;
  let api: AlphaTabApi | null = null;
  let mod: typeof import('@coderline/alphatab') | null = null;

  let status = $state('Chargement du moteur de partition…');
  let error = $state('');
  let ready = $state(false);
  let playing = $state(false);
  let sound = $state(0);
  let speed = $state(100);
  let metronome = $state(false);
  let countIn = $state(true);
  let loop = $state(false);
  let staves = $state<'both' | 'tab' | 'score'>('both');
  let scale = $state(0.9);
  let tracks = $state<{ index: number; name: string }[]>([]);
  let track = $state(0);
  let meta = $state('');

  const BASE = import.meta.env.BASE_URL;

  onMount(() => {
    let cancelled = false;
    import('@coderline/alphatab').then((alphaTab) => {
      if (cancelled) return;
      mod = alphaTab;
      api = new alphaTab.AlphaTabApi(host, {
        core: { fontDirectory: `${BASE}font/`, tex: false },
        display: { layoutMode: alphaTab.LayoutMode.Page, staveProfile: alphaTab.StaveProfile.Default, scale },
        player: {
          enablePlayer: true,
          enableCursor: true,
          enableUserInteraction: true,
          soundFont: `${BASE}soundfont/sonivox.sf2`,
          scrollElement: viewport
        }
      } as never);
      api.scoreLoaded.on((score) => {
        tracks = score.tracks.map((t, i) => ({ index: i, name: t.name || `Piste ${i + 1}` }));
        track = 0;
        // Afficher d'abord la piste de l'instrument choisi (ukulélé ou guitare), s'il y en a une.
        const want = preferTrack?.(tracks.map((t) => t.name)) ?? 0;
        if (want > 0 && want < score.tracks.length) setTimeout(() => pickTrack(want), 0);
        meta = [score.title, score.artist].filter(Boolean).join(' — ');
        error = '';
        onscore?.(score);
      });
      api.playerPositionChanged.on((e) => ontick?.(e.currentTick));
      api.renderStarted.on(() => (status = 'Mise en page…'));
      api.renderFinished.on(() => (status = ''));
      api.soundFontLoad.on((e) => (sound = e.total ? Math.round((e.loaded / e.total) * 100) : 0));
      api.playerReady.on(() => (ready = true));
      api.playerStateChanged.on((e) => {
        playing = e.state === alphaTab.synth.PlayerState.Playing;
        onplaying?.(playing);
      });
      api.error.on((e) => {
        error = 'Ce fichier n’a pas pu être lu. Formats pris en charge : Guitar Pro (.gp, .gp3, .gp4, .gp5, .gpx), MusicXML (.xml, .musicxml, .mxl).';
        status = '';
        console.warn('alphaTab', e);
      });
      apply();
    }).catch(() => {
      error = 'Le moteur de partition n’a pas pu se charger.';
      status = '';
    });
    return () => (cancelled = true);
  });
  onDestroy(() => api?.destroy());

  function apply() {
    if (!api) return;
    status = 'Lecture du fichier…';
    error = '';
    if (source.kind === 'tex') api.tex(source.text);
    else api.load(new Uint8Array(source.data));
  }
  $effect(() => {
    source;
    if (api) apply();
  });

  function setStaves(v: typeof staves) {
    staves = v;
    if (!api || !mod) return;
    const P = mod.StaveProfile;
    api.settings.display.staveProfile = v === 'tab' ? P.Tab : v === 'score' ? P.Score : P.Default;
    api.updateSettings();
    api.render();
  }
  function zoom(d: number) {
    scale = Math.max(0.5, Math.min(1.6, Math.round((scale + d) * 10) / 10));
    if (!api) return;
    api.settings.display.scale = scale;
    api.updateSettings();
    api.render();
  }
  function pickTrack(i: number) {
    track = i;
    const t = api?.score?.tracks[i];
    if (api && t) api.renderTracks([t]);
  }
  $effect(() => { if (api) api.playbackSpeed = speed / 100; });
  $effect(() => { if (api) api.metronomeVolume = metronome ? 1 : 0; });
  $effect(() => { if (api) api.countInVolume = countIn ? 1 : 0; });
  $effect(() => { if (api) api.isLooping = loop; });
</script>

<div class="score">
  <div class="bar" role="toolbar" aria-label="Lecture de la partition">
    <button class="btn" onclick={() => api?.playPause()} disabled={!ready} aria-pressed={playing}>
      {playing ? 'Pause' : ready ? 'Jouer' : `Sons ${sound}%`}
    </button>
    <button class="btn-quiet" onclick={() => api?.stop()} disabled={!ready}>Début</button>
    <label class="f">
      <span class="kicker">Vitesse <span class="mono">{speed} %</span></span>
      <input type="range" min="40" max="150" step="5" bind:value={speed} />
    </label>
    {#if tracks.length > 1}
      <label class="f">
        <span class="kicker">Piste affichée</span>
        <select value={track} onchange={(e) => pickTrack(Number(e.currentTarget.value))}>
          {#each tracks as t}<option value={t.index}>{t.name}</option>{/each}
        </select>
      </label>
    {/if}
  </div>
  <details class="more">
    <summary class="small">Plus d'options</summary>
    <div class="bar">
    <label class="check small"><input type="checkbox" bind:checked={metronome} /> Métronome</label>
    <label class="check small"><input type="checkbox" bind:checked={countIn} /> Décompte</label>
    <label class="check small"><input type="checkbox" bind:checked={loop} /> Boucle</label>
    <div class="chips" role="group" aria-label="Affichage">
      <button class="chip" aria-pressed={staves === 'both'} onclick={() => setStaves('both')}>Partition + tab</button>
      <button class="chip" aria-pressed={staves === 'tab'} onclick={() => setStaves('tab')}>Tab</button>
      <button class="chip" aria-pressed={staves === 'score'} onclick={() => setStaves('score')}>Partition</button>
    </div>
    <div class="chips" role="group" aria-label="Zoom">
      <button class="chip" onclick={() => zoom(-0.1)} aria-label="Réduire">−</button>
      <button class="chip" onclick={() => zoom(0.1)} aria-label="Agrandir">+</button>
    </div>
    </div>
  </details>
  {#if meta}<p class="small muted">{meta}</p>{/if}
  {#if status}<p class="small muted" role="status">{status}</p>{/if}
  {#if error}<p class="small warn" role="alert">{error}</p>{/if}
  <p class="small muted">Astuce : touche une note de la partition pour démarrer la lecture à cet endroit.</p>
  <div class="viewport" bind:this={viewport}>
    <div class="host" bind:this={host}></div>
  </div>
</div>

<style>
  .more summary { cursor: pointer; min-height: 40px; display: flex; align-items: center; color: var(--ink-2); }
  .score { display: grid; gap: 0.6rem; }
  .bar { display: flex; flex-wrap: wrap; gap: 0.4rem 1rem; align-items: end; }
  .f { display: grid; gap: 0.15rem; min-width: 140px; }
  .check { display: inline-flex; align-items: center; gap: 0.4rem; min-height: 44px; }
  .chips { display: flex; gap: 0.3rem; }
  .warn { color: var(--accent-text); }
  .viewport {
    position: relative; height: min(72vh, 900px); overflow: auto;
    border: 1px solid var(--rule-strong); background: #fbf8f2;
  }
  .host { min-height: 200px; }
  :global([data-theme='nuit']) .viewport { filter: invert(0.92) hue-rotate(180deg); }
  .viewport :global(.at-cursor-bar) { background: color-mix(in srgb, var(--wood) 18%, transparent); }
  .viewport :global(.at-cursor-beat) { background: var(--accent); width: 3px; }
  .viewport :global(.at-highlight *) { fill: var(--accent); stroke: var(--accent); }
</style>
