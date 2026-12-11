<script lang="ts">
  import { onDestroy } from 'svelte';
  import { audio, playNote } from '../lib/audio';
  import { detectPitch, centsOff } from '../lib/pitch';
  import { TUNINGS, stringMidi, midiToFreq, midiName } from '../lib/theory';
  import { prefs } from '../lib/stores';

  let mic = $state<'off' | 'asking' | 'on' | 'denied' | 'unsupported'>('off');
  let freq = $state<number | null>(null);
  let cents = $state(0);
  let needle = $state(0); // lissé
  let target = $state<number | null>(null); // index de corde choisie (null = auto)
  let detected = $state<number>(3);
  let stream: MediaStream | null = null;
  let analyser: AnalyserNode | null = null;
  let raf = 0;
  let lastHeard = 0;

  const inst = $derived($prefs.instrument);
  const targets = $derived(TUNINGS[inst].map((s, i) => ({ ...s, midi: stringMidi(i, $prefs.lowG, inst), i })));
  $effect(() => {
    inst;
    target = null;
    detected = 0;
  });
  const active = $derived(target ?? detected);
  const goal = $derived(targets[active]);
  const inTune = $derived(freq !== null && Math.abs(cents) <= 5);
  const advice = $derived(
    freq === null
      ? mic === 'on'
        ? `Pince la corde ${goal.fr} et laisse-la sonner.`
        : ''
      : inTune
        ? 'Juste. Passe à la corde suivante.'
        : cents < 0
          ? `Un peu bas (${Math.round(cents)} cents) : serre doucement la mécanique.`
          : `Un peu haut (+${Math.round(cents)} cents) : desserre un poil.`
  );

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      mic = 'unsupported';
      return;
    }
    mic = 'asking';
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const ac = audio();
      const src = ac.createMediaStreamSource(stream);
      analyser = ac.createAnalyser();
      analyser.fftSize = 4096;
      src.connect(analyser);
      mic = 'on';
      loop();
    } catch {
      mic = 'denied';
    }
  }
  function stop() {
    cancelAnimationFrame(raf);
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    analyser = null;
    freq = null;
    mic = 'off';
  }
  function loop() {
    const buf = new Float32Array(analyser!.fftSize);
    const ac = audio();
    const tick = () => {
      if (!analyser) return;
      analyser.getFloatTimeDomainData(buf);
      const f = detectPitch(buf, ac.sampleRate);
      const now = performance.now();
      if (f) {
        lastHeard = now;
        // Corde la plus proche si on est en automatique.
        if (target === null) {
          let best = 0;
          let bestD = Infinity;
          targets.forEach((t, i) => {
            const d = Math.abs(centsOff(f, midiToFreq(t.midi)));
            if (d < bestD) { bestD = d; best = i; }
          });
          detected = best;
        }
        const c = centsOff(f, midiToFreq(targets[target ?? detected].midi));
        freq = f;
        cents = Math.max(-60, Math.min(60, c));
      } else if (now - lastHeard > 1200) {
        freq = null;
      }
      const aim = freq === null ? 0 : cents;
      needle += (aim - needle) * 0.18;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  function reference(i: number) {
    playNote(targets[i].midi, 0, 0.9);
  }
  onDestroy(stop);

  const angle = $derived(Math.max(-50, Math.min(50, needle)) * 1.3); // degrés
  const ticks = Array.from({ length: 11 }, (_, k) => (k - 5) * 10);
  const heard = $derived(freq ? midiName(Math.round(69 + 12 * Math.log2(freq / 440))) : null);
</script>

<div class="tuner">
  <div class="dial">
    <svg viewBox="0 0 300 190" role="img" aria-label={freq ? `${goal.fr} : ${Math.round(cents)} cents, ${inTune ? 'juste' : cents < 0 ? 'trop bas' : 'trop haut'}` : 'Aiguille au repos'}>
      <path d="M38 160 A 120 120 0 0 1 262 160" class="arc" />
      <path d="M{150 - 120 * Math.sin((6.5 * Math.PI) / 180)} {160 - 120 * Math.cos((6.5 * Math.PI) / 180)} A 120 120 0 0 1 {150 + 120 * Math.sin((6.5 * Math.PI) / 180)} {160 - 120 * Math.cos((6.5 * Math.PI) / 180)}" class="zone" />
      {#each ticks as t}
        {@const r = (t * 1.3 * Math.PI) / 180}
        <line x1={150 + 112 * Math.sin(r)} y1={160 - 112 * Math.cos(r)} x2={150 + (t % 50 === 0 ? 96 : t === 0 ? 98 : 104) * Math.sin(r)} y2={160 - (t % 50 === 0 ? 96 : t === 0 ? 98 : 104) * Math.cos(r)} class="tick" class:major={t % 50 === 0 || t === 0} />
      {/each}
      <text x="36" y="182" class="lbl">−50</text>
      <text x="150" y="28" class="lbl" text-anchor="middle">0</text>
      <text x="264" y="182" class="lbl" text-anchor="end">+50</text>
      <g transform="rotate({angle} 150 160)" class="needle-g">
        <line x1="150" y1="166" x2="150" y2="52" class="needle" class:ok={inTune} />
      </g>
      <circle cx="150" cy="160" r="6" class="hub" />
    </svg>
    <div class="read">
      <p class="note" class:ok={inTune}>{goal.name}<span class="fr">{goal.fr}</span></p>
      <p class="mono small muted">
        {#if freq}{freq.toFixed(1)} Hz · entendu {heard?.letter}{heard?.octave} · {cents > 0 ? '+' : ''}{Math.round(cents)} c{:else}cible {midiToFreq(goal.midi).toFixed(1)} Hz{/if}
      </p>
    </div>
  </div>

  <p class="advice" aria-live="polite">{advice}</p>

  <div class="strings" role="group" aria-label="Corde à accorder">
    <button class="chip" aria-pressed={target === null} onclick={() => (target = null)}>Auto</button>
    {#each targets as t, i}
      <button class="chip mono" aria-pressed={target === i || (target === null && mic === 'on' && detected === i)} onclick={() => (target = i)}>{t.name}{inst === 'ukulele' && i === 0 && $prefs.lowG ? '3' : ''}</button>
    {/each}
  </div>

  <div class="row">
    {#if mic === 'on'}
      <button class="btn-quiet" onclick={stop}>Couper le micro</button>
    {:else}
      <button class="btn" onclick={start} disabled={mic === 'asking'}>{mic === 'asking' ? 'Autorise le micro…' : 'Activer le micro'}</button>
    {/if}
    <span class="small muted">Notes de référence :</span>
    {#each targets as t, i}
      <button class="chip" onclick={() => reference(i)} aria-label="Écouter la note de référence {t.fr}">{t.name}</button>
    {/each}
  </div>
  {#if mic === 'denied'}<p class="small warn" role="alert">Le micro a été refusé. Autorise-le dans les réglages du navigateur, ou accorde à l'oreille avec les notes de référence.</p>{/if}
  {#if mic === 'unsupported'}<p class="small warn" role="alert">Ce navigateur ne donne pas accès au micro. Les notes de référence marchent quand même.</p>{/if}
  <p class="small muted">{inst === 'guitar' ? 'Accordage standard E A D G B E.' : `Accordage standard G C E A${$prefs.lowG ? ', avec le Sol grave' : ''}.`} Le micro reste sur ton appareil, rien n'est enregistré.</p>
</div>

<style>
  .tuner { display: grid; gap: 1rem; max-width: 560px; }
  .dial { display: grid; grid-template-columns: minmax(0, 1fr); align-items: center; gap: 0.5rem; }
  @media (min-width: 640px) { .dial { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); } }
  svg { width: 100%; height: auto; display: block; }
  .arc { fill: none; stroke: var(--ink); stroke-width: 1.2; }
  .zone { fill: none; stroke: var(--f3); stroke-width: 6; }
  .tick { stroke: var(--ink); stroke-width: 1; opacity: 0.7; }
  .tick.major { stroke-width: 1.6; opacity: 1; }
  .lbl { fill: var(--ink-2); font: 11px var(--mono); }
  .needle { stroke: var(--accent); stroke-width: 2; stroke-linecap: round; transition: stroke var(--fast) var(--ease); }
  .needle.ok { stroke: var(--f3); }
  .hub { fill: var(--ink); }
  .note { font: 400 var(--step-4) / 1 var(--serif); display: flex; align-items: baseline; gap: 0.5rem; transition: color var(--fast) var(--ease); }
  .note.ok { color: var(--f3); }
  .fr { font: var(--step-0) var(--sans); color: var(--ink-2); }
  .advice { min-height: 1.6em; font-family: var(--serif); font-style: italic; font-size: var(--step-1); }
  .strings, .row { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
  .warn { color: var(--accent-text); }
</style>
