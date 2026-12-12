<script lang="ts">
  // Un enregistrement (MP3, M4A…) : Koa l'écoute, trouve les accords, puis les montre pendant la chanson.
  // Tout se passe sur l'appareil : le fichier n'est envoyé nulle part.
  import { onDestroy, untrack } from 'svelte';
  import ChordFollow from './ChordFollow.svelte';
  import { detectChords, detectionToChordPro, ANALYSIS_RATE, type Detection } from '../lib/chorddetect';
  import { kvGet, kvSet } from '../lib/db';
  import { audio as audioCtx } from '../lib/audio';
  import { importSong, addTempSong, instrument } from '../lib/stores';
  import { navigate } from '../lib/router';

  let { id, name, data, temporary = false }: { id: string; name: string; data: ArrayBuffer; temporary?: boolean } = $props();

  const VERSION = 2; // 2 : accords par le modèle d'IA BTC
  let detection = $state<Detection | null>(null);
  let progress = $state(0);
  let step = $state('Lecture du fichier…');
  let error = $state('');

  const url = URL.createObjectURL(new Blob([untrack(() => data)]));
  let player = $state<HTMLAudioElement>();
  let playing = $state(false);
  let pos = $state(0);
  let speed = $state(1);
  let raf = 0;

  async function analyse() {
    try {
      const cached = temporary ? null : await kvGet<{ v: number; d: Detection }>('analysis:' + id);
      if (cached?.v === VERSION) { detection = cached.d; return; }
      step = 'Lecture du fichier…';
      const decoded = await audioCtx().decodeAudioData(data.slice(0));
      step = 'Préparation du son…';
      const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * ANALYSIS_RATE), ANALYSIS_RATE);
      const src = off.createBufferSource();
      src.buffer = decoded;
      src.connect(off.destination);
      src.start();
      const mono = (await off.startRendering()).getChannelData(0);
      step = 'Écoute des accords par l’IA… (la première fois, Koa télécharge son modèle : 6 Mo)';
      const d = await detectChords(mono, ANALYSIS_RATE, (p) => (progress = p));
      detection = d;
      if (!temporary) void kvSet('analysis:' + id, { v: VERSION, d: $state.snapshot(d) });
    } catch (e) {
      console.warn(e);
      error = 'Ce fichier n’a pas pu être lu. Essaie un MP3, un M4A, un WAV ou un OGG.';
    }
  }
  analyse();

  const events = $derived(detection ? detection.chords.map((c) => ({ at: c.time, name: c.name, bar: c.bar })) : []);

  function loop() {
    if (player) pos = player.currentTime;
    raf = requestAnimationFrame(loop);
  }
  function toggle() {
    if (!player) return;
    if (player.paused) void player.play();
    else player.pause();
  }
  function seek(t: number) {
    if (!player) return;
    player.currentTime = Math.max(0, t - 0.05);
    pos = player.currentTime;
  }
  $effect(() => {
    if (player) {
      player.playbackRate = speed;
      player.preservesPitch = true;
    }
  });
  onDestroy(() => {
    cancelAnimationFrame(raf);
    player?.pause();
    URL.revokeObjectURL(url);
  });

  let saved = $state('');
  async function save() {
    if (!detection) return;
    const title = name.replace(/\.[^.]+$/, '');
    const song = await importSong(detectionToChordPro(detection, title, 'audio:' + id));
    saved = song.id;
  }
  function playTemp() {
    if (!detection) return;
    const song = addTempSong(detectionToChordPro(detection, name.replace(/\.[^.]+$/, ''), 'audio:' + id));
    navigate('/chanson/' + song.id);
  }
  const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
</script>

<audio
  bind:this={player}
  src={url}
  preload="auto"
  onplay={() => { playing = true; cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); }}
  onpause={() => { playing = false; cancelAnimationFrame(raf); if (player) pos = player.currentTime; }}
  onended={() => (playing = false)}
></audio>

{#if error}
  <p class="small warn" role="alert">{error}</p>
{:else if !detection}
  <div class="busy" role="status">
    <p>{step}</p>
    <div class="meter" aria-hidden="true"><span style="width:{Math.round(progress * 100)}%"></span></div>
    <p class="small muted">Koa écoute la chanson sur ton appareil. Quelques secondes suffisent.</p>
  </div>
{:else}
  {#if events.length}
    <ChordFollow {events} {pos} beatLen={detection.beat} {playing} instrument={$instrument} ontoggle={toggle} onseek={seek} />
  {/if}

  <div class="transport" role="group" aria-label="Lecture">
    <button class="btn-quiet" onclick={() => seek(pos - 5)} aria-label="Reculer de 5 secondes">−5 s</button>
    <input
      class="seek"
      type="range"
      min="0"
      max={detection.duration}
      step="0.1"
      value={pos}
      oninput={(e) => seek(Number(e.currentTarget.value))}
      aria-label="Position dans la chanson"
    />
    <span class="small mono">{fmt(pos)} / {fmt(detection.duration)}</span>
    <label class="spd">
      <span class="kicker">Vitesse</span>
      <select bind:value={speed}>
        <option value={0.6}>60 %</option>
        <option value={0.75}>75 %</option>
        <option value={0.9}>90 %</option>
        <option value={1}>100 %</option>
      </select>
    </label>
  </div>

  <p class="small note">
    Accords trouvés à l'écoute{(detection as Detection & { engine?: string }).engine === 'ia' ? ' par l’IA (modèle BTC)' : ''}, environ {detection.bpm} temps par minute. Ils sont fiables pour les chansons
    simples (guitare et voix) mais restent à vérifier à l'oreille : touche un accord de la frise pour réécouter ce passage.
  </p>
  <div class="row">
    {#if saved}
      <button class="btn" onclick={() => navigate('/chanson/' + saved)}>Ouvrir la grille</button>
      <span class="small muted">Enregistrée dans « Les miennes ».</span>
    {:else}
      <button class="btn-quiet" onclick={save}>Enregistrer la grille dans mes chansons</button>
      <button class="btn-quiet" onclick={playTemp}>Ouvrir la grille sans l'enregistrer</button>
    {/if}
  </div>
{/if}

<style>
  .busy { display: grid; gap: 0.6rem; padding: 1.5rem; border: 1px dashed var(--rule-strong); }
  .meter { height: 6px; background: var(--paper-2); border: 1px solid var(--rule); }
  .meter span { display: block; height: 100%; background: var(--accent); transition: width 0.2s; }
  .transport { display: flex; flex-wrap: wrap; gap: 0.6rem 1rem; align-items: center; }
  .seek { flex: 1 1 220px; }
  .spd { display: grid; gap: 0.1rem; }
  .note { border-left: 3px solid var(--accent); padding-left: 0.75rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .warn { color: var(--accent-text); }
</style>
