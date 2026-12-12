<script lang="ts">
  // Une vidéo YouTube : le lecteur officiel, Koa qui écoute pendant la lecture, puis les accords suivis en direct.
  import { onMount, onDestroy } from 'svelte';
  import ChordFollow from './ChordFollow.svelte';
  import ChordDiagram from './ChordDiagram.svelte';
  import { loadYouTube, saveVideo, tempVideos, videos, videoToChordPro, type SavedVideo, type YTPlayer } from '../lib/youtube';
  import { Listener, openStream, canCaptureTab, type Source } from '../lib/livelisten';
  import { importSong, addTempSong, instrument } from '../lib/stores';
  import { navigate } from '../lib/router';
  import { parseChord } from '../lib/theory';

  let { id, temporary = false }: { id: string; temporary?: boolean } = $props();

  let host = $state<HTMLElement>();
  let player: YTPlayer | null = null;
  let ready = $state(false);
  let error = $state('');
  let playing = $state(false);
  let pos = $state(0);
  let title = $state('');
  let raf = 0;
  const PLAYING = 1;

  // Accords déjà trouvés pour cette vidéo (gardés ou de la séance)
  const known = $derived([...$videos, ...$tempVideos].find((v) => v.id === id) ?? null);
  let found = $state<SavedVideo | null>(null);
  const data = $derived(found ?? known);

  onMount(() => {
    loadYouTube()
      .then((YT) => {
        const el = document.createElement('div');
        host!.appendChild(el);
        player = new YT.Player(el, {
          videoId: id,
          host: 'https://www.youtube-nocookie.com',
          playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
          events: {
            onReady: () => {
              ready = true;
              title = player?.getVideoData()?.title ?? '';
            },
            onStateChange: (e: { data: number }) => {
              playing = e.data === PLAYING;
              if (!title) title = player?.getVideoData()?.title ?? '';
              if (e.data === 0 && listener?.active) void finish(); // fin de la vidéo
            },
            onError: () => (error = 'Cette vidéo ne peut pas être lue ici (intégration désactivée par son auteur, ou vidéo privée).')
          }
        });
        const loop = () => {
          if (player && ready) pos = player.getCurrentTime?.() ?? pos;
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      })
      .catch((e) => (error = e.message));
  });

  // ── Écoute ────────────────────────────────────────────────────────
  let listener: Listener | null = null;
  let listening = $state(false);
  let live = $state('N');
  let heard = $state(0);
  let level = $state(0);
  let analysing = $state(false);
  let progress = $state(0);
  let liveTimer = 0;
  const tabOk = canCaptureTab();

  async function listen(source: Source) {
    error = '';
    try {
      const stream = await openStream(source);
      listener = new Listener(() => player?.getCurrentTime() ?? 0, () => player?.getPlayerState() === PLAYING, () => player?.getPlaybackRate?.() ?? 1);
      listener.start(stream, () => { if (listener?.active) void finish(); });
      listening = true;
      liveTimer = window.setInterval(async () => {
        if (!listener) return;
        heard = listener.heard;
        level = listener.level;
        if (playing) live = await listener.now();
      }, 700);
      player?.seekTo(0, true);
      player?.playVideo();
    } catch (e) {
      const name = (e as { name?: string }).name;
      error = name === 'NotAllowedError' ? 'Partage refusé. Koa a besoin d’entendre la vidéo pour trouver ses accords.' : e instanceof Error ? e.message : 'Impossible d’écouter.';
    }
  }
  async function finish() {
    if (!listener) return;
    clearInterval(liveTimer);
    const l = listener;
    listener = null;
    l.stop();
    listening = false;
    analysing = true;
    try {
      const r = await l.analyse((p) => (progress = p));
      if (!r.chords.length) {
        error = 'Koa n’a presque rien entendu. Laisse jouer la vidéo plus longtemps, avec le son.';
        return;
      }
      const v: SavedVideo = { id, title: title || 'Vidéo YouTube', added: Date.now(), bpm: r.bpm, beat: r.beat, chords: r.chords };
      found = v;
      if (temporary) tempVideos.update((list) => [v, ...list.filter((x) => x.id !== id)]);
      else saveVideo(v);
    } finally {
      analysing = false;
    }
  }

  function toggle() {
    if (!player) return;
    if (playing) player.pauseVideo();
    else player.playVideo();
  }
  function seek(t: number) {
    player?.seekTo(Math.max(0, t - 0.1), true);
    pos = t;
  }
  let speed = $state(1);
  $effect(() => { player?.setPlaybackRate?.(speed); });

  let savedSong = $state('');
  async function toSongs(keep: boolean) {
    if (!data) return;
    const cho = videoToChordPro(data, (keep ? 'youtube:' : 'temp:youtube:') + id);
    const song = keep ? await importSong(cho) : addTempSong(cho);
    if (keep) savedSong = song.id;
    else navigate('/chanson/' + song.id);
  }

  onDestroy(() => {
    cancelAnimationFrame(raf);
    clearInterval(liveTimer);
    listener?.stop();
    player?.destroy();
  });
  const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
</script>

<div class="yt">
  <div class="frame" bind:this={host}></div>
  {#if error}<p class="small warn" role="alert">{error}</p>{/if}

  {#if listening}
    <div class="listen" role="status" aria-live="polite">
      <div class="live">
        <span class="kicker">Koa écoute · {fmt(heard)}</span>
        {#if live !== 'N' && parseChord(live)}
          {#key live + $instrument}<ChordDiagram name={live} size="md" instrument={$instrument} />{/key}
        {:else}
          <p class="big-name">…</p>
        {/if}
        <div class="vu" aria-hidden="true"><span style="width:{Math.min(100, level * 400)}%"></span></div>
      </div>
      <div class="how small">
        <p>Laisse la vidéo jouer jusqu'au bout (ou jusqu'où tu veux), avec le son. L'accord entendu s'affiche en direct.</p>
        <p class="muted">Tu peux mettre en pause, reculer ou sauter un passage : Koa range tout dans l'ordre de la vidéo.</p>
        <button class="btn" onclick={finish}>Terminer et voir la grille</button>
      </div>
    </div>
  {:else if analysing}
    <div class="listen" role="status">
      <p>Koa range les accords… {Math.round(progress * 100)} %</p>
    </div>
  {:else if data}
    <ChordFollow events={data.chords} {pos} beatLen={data.beat} {playing} instrument={$instrument} ontoggle={toggle} onseek={seek} />
    <div class="row">
      <label class="spd">
        <span class="kicker">Vitesse de la vidéo</span>
        <select bind:value={speed}>
          <option value={0.5}>50 %</option>
          <option value={0.75}>75 %</option>
          <option value={1}>100 %</option>
        </select>
      </label>
      {#if savedSong}
        <button class="btn" onclick={() => navigate('/chanson/' + savedSong)}>Ouvrir la grille</button>
      {:else}
        <button class="btn-quiet" onclick={() => toSongs(true)}>Enregistrer la grille dans mes chansons</button>
        <button class="btn-quiet" onclick={() => toSongs(false)}>Ouvrir la grille sans l'enregistrer</button>
      {/if}
    </div>
    <details class="again">
      <summary class="small">Réécouter la vidéo pour refaire la grille</summary>
      <div class="row">
        {#if tabOk}<button class="btn-quiet" onclick={() => listen('tab')}>Écouter le son de cet onglet</button>{/if}
        <button class="btn-quiet" onclick={() => listen('mic')}>Écouter par le micro</button>
      </div>
    </details>
    <p class="small note">
      Accords trouvés en écoutant la vidéo{temporary ? ' (pour cette séance seulement)' : ''}. Koa n'a gardé que les accords, pas le son.
      Vérifie-les à l'oreille : touche un accord de la frise pour revoir ce passage.
    </p>
  {:else if ready}
    <div class="start">
      <h3>Trouver les accords de cette vidéo</h3>
      <p class="small">Koa écoute la vidéo pendant qu'elle joue, une seule fois. Ensuite, les accords défilent en même temps qu'elle.</p>
      <div class="row">
        {#if tabOk}
          <button class="btn" onclick={() => listen('tab')}>Écouter le son de cet onglet</button>
          <button class="btn-quiet" onclick={() => listen('mic')}>Par le micro</button>
        {:else}
          <button class="btn" onclick={() => listen('mic')}>Écouter par le micro</button>
        {/if}
      </div>
      <p class="small muted">
        {#if tabOk}« Son de cet onglet » : dans la fenêtre qui s'ouvre, choisis cet onglet et coche « Partager aussi l'audio ». C'est le plus précis.{/if}
        Par le micro : monte le son et éloigne les bruits. Koa ne télécharge pas la vidéo : il l'écoute comme toi, et ne garde que les accords.
      </p>
    </div>
  {/if}
</div>

<style>
  .yt { display: grid; gap: 1rem; }
  .frame { position: relative; aspect-ratio: 16 / 9; background: #000; max-width: 820px; }
  .frame :global(iframe), .frame :global(div) { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
  .listen, .start { display: flex; flex-wrap: wrap; gap: 1rem 2rem; align-items: center; padding: 1.25rem; border: 1px solid var(--rule-strong); background: var(--paper); }
  .start { display: grid; gap: 0.6rem; }
  .start h3 { font-size: var(--step-1); }
  .live { display: grid; gap: 0.4rem; justify-items: start; min-width: 160px; }
  .how { display: grid; gap: 0.5rem; max-width: 46ch; }
  .big-name { font-family: var(--serif); font-size: 3rem; line-height: 1; }
  .vu { width: 140px; height: 6px; background: var(--paper-2); border: 1px solid var(--rule); }
  .vu span { display: block; height: 100%; background: var(--accent); }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem 0.75rem; align-items: end; }
  .spd { display: grid; gap: 0.1rem; }
  .again summary { cursor: pointer; min-height: 36px; display: flex; align-items: center; color: var(--ink-2); }
  .note { border-left: 3px solid var(--accent); padding-left: 0.75rem; }
  .warn { color: var(--accent-text); }
</style>
