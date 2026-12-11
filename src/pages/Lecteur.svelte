<script lang="ts">
  import { tick } from 'svelte';
  import type { model } from '@coderline/alphatab';
  import ScoreView from '../components/ScoreView.svelte';
  import ChordFollow from '../components/ChordFollow.svelte';
  import AudioChords from '../components/AudioChords.svelte';
  import YouTubeChords from '../components/YouTubeChords.svelte';
  import { videoId, videos, tempVideos, removeVideo, saveVideo, videosReady } from '../lib/youtube';
  import { scoreFiles, scoresReady, addScoreFile, readScoreFile, removeScoreFile, restoreScoreFile, ACCEPTED, isAudio, tempFiles, addTempFile, removeTempFile, isTempFile, type ScoreFile } from '../lib/scores';
  import { extractChords, QUARTER, type ChordTrack } from '../lib/gpchords';
  import { instrument } from '../lib/stores';

  const EXAMPLE = 'Au clair de la lune.gp3';
  void scoresReady;

  let file = $state<{ entry: ScoreFile; data: ArrayBuffer } | null>(null);
  void videosReady;

  // ── YouTube ───────────────────────────────────────────────────────
  let ytInput = $state('');
  let ytTemp = $state(false);
  let ytError = $state('');
  let video = $state<{ id: string; temporary: boolean } | null>(null);
  async function openVideo(id: string, temporary: boolean) {
    file = null;
    video = { id, temporary };
    await tick();
    document.getElementById('lecture')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  function submitVideo(e: Event) {
    e.preventDefault();
    const id = videoId(ytInput);
    if (!id) { ytError = 'Ce n’est pas un lien YouTube. Exemple : https://www.youtube.com/watch?v=…'; return; }
    ytError = '';
    ytInput = '';
    void openVideo(id, ytTemp);
  }
  function deleteVideo(id: string) {
    if (video?.id === id) video = null;
    const v = removeVideo(id);
    if (v) offerUndo(`« ${v.title} » retirée.`, async () => saveVideo(v));
  }
  let fileError = $state('');
  let view = $state<ScoreView>();

  // ── Les accords du morceau, et celui qui sonne ───────────────────
  let chords = $state<ChordTrack>({ events: [], source: 'none' });
  let analysed = $state(false);
  let pos = $state(0);
  let playing = $state(false);
  const followEvents = $derived(chords.events.map((e) => ({ at: e.tick, name: e.name, bar: e.bar })));

  function onScore(score: model.Score) {
    chords = extractChords(score);
    analysed = true;
    pos = 0;
  }

  // ── Fichiers ──────────────────────────────────────────────────────
  async function onFile(e: Event, temporary = false) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    fileError = '';
    try {
      await openFile(temporary ? await addTempFile(f) : await addScoreFile(f));
    } catch (err) {
      fileError = err instanceof Error ? err.message : 'Fichier illisible.';
    }
  }
  async function openFile(entry: ScoreFile) {
    const data = isTempFile(entry.id) ? $tempFiles.find((x) => x.entry.id === entry.id)?.data : await readScoreFile(entry.id);
    if (!data) { fileError = 'Fichier introuvable sur cet appareil.'; return; }
    chords = { events: [], source: 'none' };
    analysed = false;
    pos = 0;
    video = null;
    file = { entry, data };
    await tick();
    document.getElementById('lecture')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  async function openExample() {
    fileError = '';
    try {
      const existing = $scoreFiles.find((f) => f.name === EXAMPLE);
      if (existing) return openFile(existing);
      const res = await fetch(import.meta.env.BASE_URL + 'exemples/au-clair-de-la-lune.gp3');
      if (!res.ok) throw new Error();
      await openFile(await addScoreFile(new File([await res.blob()], EXAMPLE)));
    } catch {
      fileError = "L'exemple n'a pas pu être chargé. Vérifie ta connexion.";
    }
  }

  // ── Suppression, annulable quelques secondes ──────────────────────
  type Undo = { text: string; restore: () => Promise<void> };
  let undo = $state<Undo | null>(null);
  let undoTimer = 0;
  function offerUndo(text: string, restore: Undo['restore']) {
    clearTimeout(undoTimer);
    undo = { text, restore };
    undoTimer = window.setTimeout(() => (undo = null), 10000);
  }
  async function doUndo() {
    const u = undo;
    undo = null;
    clearTimeout(undoTimer);
    await u?.restore();
  }
  async function deleteFiles(ids: string[]) {
    const list = $scoreFiles;
    const items: { entry: ScoreFile; data: ArrayBuffer; index: number }[] = [];
    for (const id of ids) {
      const index = list.findIndex((x) => x.id === id);
      const data = await readScoreFile(id);
      if (index >= 0 && data) items.push({ entry: list[index], data, index });
      if (file?.entry.id === id) file = null;
      await removeScoreFile(id);
    }
    offerUndo(items.length === 1 ? `« ${items[0].entry.name} » supprimé.` : `${items.length} fichiers supprimés.`, async () => {
      for (const it of [...items].sort((a, b) => a.index - b.index)) await restoreScoreFile(it.entry, it.data, it.index);
    });
  }
  let manage = $state(false);
  let picked = $state<string[]>([]);
  let confirmBulk = $state(false);
  function endManage() {
    manage = false;
    picked = [];
    confirmBulk = false;
  }
  function togglePick(id: string) {
    picked = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
    confirmBulk = false;
  }
  async function deletePicked() {
    const ids = picked;
    endManage();
    await deleteFiles(ids);
  }

</script>

<div class="page">
  <header class="page-head">
    <h1>Lecteur</h1>
    <p class="lede">
      Colle le lien d'une vidéo YouTube, ou ouvre une chanson en MP3 : Koa l'écoute et trouve ses accords. Ou ouvre
      un fichier Guitar Pro ou MusicXML. Pendant la musique, Koa te montre l'accord à jouer maintenant et le suivant : tu n'as qu'à suivre.
    </p>
  </header>

  <div class="layout">
    <aside class="list" aria-labelledby="mine">
      <div class="list-head">
        <h2 id="mine">Mes fichiers</h2>
        {#if $scoreFiles.length}
          <button class="mini" onclick={() => (manage ? endManage() : (manage = true))} aria-pressed={manage}>{manage ? 'Terminé' : 'Gérer'}</button>
        {/if}
      </div>
      <form class="ytform" onsubmit={submitVideo}>
        <label class="f">
          <span class="kicker">Lien d'une vidéo YouTube</span>
          <input type="text" inputmode="url" spellcheck="false" bind:value={ytInput} placeholder="https://youtu.be/…" autocomplete="off" />
        </label>
        <label class="check small"><input type="checkbox" bind:checked={ytTemp} /> Sans garder</label>
        <button class="btn" type="submit">Trouver les accords</button>
        {#if ytError}<p class="small warn" role="alert">{ytError}</p>{/if}
      </form>
      <p class="or small muted">ou</p>
      <label class="btn filepick">
        Ouvrir une chanson ou un fichier
        <input type="file" accept={ACCEPTED} onchange={onFile} />
      </label>
      <label class="btn-quiet filepick">
        Ouvrir sans garder
        <input type="file" accept={ACCEPTED} onchange={(e) => onFile(e, true)} />
      </label>
      <p class="small muted">« Sans garder » : le morceau n'est pas enregistré, il disparaît quand tu fermes Koa.</p>
      <button class="btn-quiet" onclick={openExample}>Essayer avec « Au clair de la lune »</button>
      {#if fileError}<p class="small warn" role="alert">{fileError}</p>{/if}

      {#if manage}
        <div class="bulk" role="group" aria-label="Supprimer plusieurs fichiers">
          <div class="row">
            <button class="mini" onclick={() => { picked = picked.length === $scoreFiles.length ? [] : $scoreFiles.map((f) => f.id); confirmBulk = false; }}>
              {picked.length === $scoreFiles.length ? 'Tout décocher' : 'Tout cocher'}
            </button>
            {#if !confirmBulk}
              <button class="mini danger-btn" disabled={!picked.length} onclick={() => (confirmBulk = true)}>Supprimer ({picked.length})</button>
            {:else}
              <button class="btn" onclick={deletePicked}>Supprimer {picked.length} fichier{picked.length > 1 ? 's' : ''}</button>
              <button class="mini" onclick={() => (confirmBulk = false)}>Non</button>
            {/if}
          </div>
        </div>
      {/if}

      {#if $videos.length || $tempVideos.length}
        <h3 class="sub">Mes vidéos</h3>
        <ul>
          {#each $tempVideos.filter((t) => !$videos.some((v) => v.id === t.id)) as v (v.id)}
            <li class="fileitem temp">
              <button class="item" aria-current={video?.id === v.id} onclick={() => openVideo(v.id, true)}>
                <span class="t">{v.title}</span>
                <span class="small muted">YouTube · temporaire</span>
              </button>
              <button class="mini del" onclick={() => { if (video?.id === v.id) video = null; tempVideos.update((l) => l.filter((x) => x.id !== v.id)); }} aria-label="Fermer {v.title}" title="Fermer">×</button>
            </li>
          {/each}
          {#each $videos as v (v.id)}
            <li class="fileitem">
              <button class="item" aria-current={video?.id === v.id} onclick={() => openVideo(v.id, false)}>
                <span class="t">{v.title}</span>
                <span class="small muted">YouTube · {v.chords.filter((c) => c.name !== 'N').length} accords</span>
              </button>
              <button class="mini del" onclick={() => deleteVideo(v.id)} aria-label="Retirer {v.title}" title="Retirer">×</button>
            </li>
          {/each}
        </ul>
      {/if}
      {#if $tempFiles.length}
        <h3 class="sub">Pour cette séance <span class="small muted">(pas gardés)</span></h3>
        <ul>
          {#each $tempFiles as t (t.entry.id)}
            <li class="fileitem temp">
              <button class="item" aria-current={file?.entry.id === t.entry.id} onclick={() => openFile(t.entry)}>
                <span class="t">{t.entry.name.replace(/\.[^.]+$/, '')}</span>
                <span class="small muted">Temporaire · {isAudio(t.entry.name) ? 'Audio' : 'Partition'}</span>
              </button>
              <button class="mini del" onclick={() => { if (file?.entry.id === t.entry.id) file = null; removeTempFile(t.entry.id); }} aria-label="Fermer {t.entry.name}" title="Fermer">×</button>
            </li>
          {/each}
        </ul>
      {/if}
      {#if $scoreFiles.length}
        {#if $tempFiles.length}<h3 class="sub">Gardés sur cet appareil</h3>{/if}
        <ul>
          {#each $scoreFiles as f (f.id)}
            <li class="fileitem">
              {#if manage}<input class="pick" type="checkbox" checked={picked.includes(f.id)} onchange={() => togglePick(f.id)} aria-label="Choisir {f.name}" />{/if}
              <button class="item" aria-current={file?.entry.id === f.id} onclick={() => (manage ? togglePick(f.id) : openFile(f))}>
                <span class="t">{f.name.replace(/\.[^.]+$/, '')}</span>
                <span class="small muted">{isAudio(f.name) ? 'Audio' : 'Partition'} · {f.name.split('.').pop()?.toUpperCase()} · {f.size > 1048576 ? `${(f.size / 1048576).toFixed(1)} Mo` : `${Math.max(1, Math.round(f.size / 1024))} Ko`}</span>
              </button>
              {#if !manage}<button class="mini del" onclick={() => deleteFiles([f.id])} aria-label="Supprimer {f.name}" title="Supprimer">×</button>{/if}
            </li>
          {/each}
        </ul>
      {/if}
      <p class="small muted">
        Tes fichiers restent sur cet appareil : l'écoute se fait ici, rien n'est envoyé. Formats : MP3, M4A, WAV, OGG,
        FLAC ; Guitar Pro et MusicXML (depuis TuxGuitar : Fichier › Exporter).
        <a href="{import.meta.env.BASE_URL}exemples/au-clair-de-la-lune.gp3" download={EXAMPLE}>Télécharger l'exemple .gp3</a>
      </p>
    </aside>

    {#if video}
      <section class="main" id="lecture" aria-label="Vidéo YouTube">
        {#if video.temporary}<p class="small tag-temp">Vidéo temporaire : les accords trouvés disparaîtront quand tu fermeras Koa.</p>{/if}
        {#key video.id}
          <YouTubeChords id={video.id} temporary={video.temporary} />
        {/key}
      </section>
    {:else if file}
      <section class="main" id="lecture" aria-label="Lecture de {file.entry.name}">
        <h2 class="fname">{file.entry.name.replace(/\.[^.]+$/, '')}</h2>
        {#if isTempFile(file.entry.id)}<p class="small tag-temp">Morceau temporaire : il n'est pas enregistré et disparaîtra quand tu fermeras Koa.</p>{/if}

        {#if isAudio(file.entry.name)}
          {#key file.entry.id}
            <AudioChords id={file.entry.id} name={file.entry.name} data={file.data} temporary={isTempFile(file.entry.id)} />
          {/key}
        {:else if chords.events.length}
          <ChordFollow events={followEvents} {pos} beatLen={QUARTER} {playing} instrument={$instrument} ontoggle={() => view?.toggle()} onseek={(t) => view?.seek(t)} />
          {#if chords.source === 'notes'}
            <p class="small note">Ce fichier n'écrit pas ses accords : Koa les devine à partir des notes. Vérifie-les à l'oreille.</p>
          {/if}
        {:else if analysed}
          <p class="small note">Ce fichier n'a pas d'accords à montrer (une mélodie seule, par exemple). Tu peux quand même suivre la partition et la tablature.</p>
        {:else}
          <p class="small muted" role="status">Lecture des accords…</p>
        {/if}

        {#if !isAudio(file.entry.name)}
        {#key file.entry.id}
          <ScoreView
            bind:this={view}
            source={{ kind: 'file', data: file.data, name: file.entry.name }}
            onscore={onScore}
            ontick={(t) => (pos = t)}
            onplaying={(p) => (playing = p)}
          />
        {/key}
        {/if}
      </section>
    {:else}
      <section class="empty">
        <p class="hand big">colle un lien YouTube, ouvre un MP3, ou essaie l'exemple</p>
        <button class="btn" onclick={openExample}>Essayer avec « Au clair de la lune »</button>
      </section>
    {/if}
  </div>
</div>

{#if undo}
  <div class="undo-bar" role="status">
    <span>{undo.text}</span>
    <button class="btn" onclick={doUndo}>Annuler</button>
    <button class="mini" onclick={() => (undo = null)} aria-label="Fermer">×</button>
  </div>
{/if}

<style>
  .layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2rem; padding-bottom: 4rem; }
  @media (min-width: 960px) { .layout { grid-template-columns: 260px minmax(0, 1fr); } }
  .list { display: grid; gap: 0.75rem; align-content: start; }
  .list h2 { font: 600 var(--step-0) var(--sans); }
  .list-head { display: flex; justify-content: space-between; align-items: center; }
  .list ul { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--rule); }
  .fileitem { display: flex; align-items: center; gap: 0.25rem; }
  .item { flex: 1; display: grid; gap: 0.1rem; text-align: left; padding: 0.6rem 0.25rem; min-height: 52px; border: 0; border-bottom: 1px solid var(--rule); background: none; cursor: pointer; color: var(--ink); }
  .item[aria-current='true'] { box-shadow: inset 3px 0 0 var(--accent); padding-left: 0.6rem; }
  .item:hover { background: var(--paper-2); }
  .item .t { font-family: var(--serif); font-size: var(--step-1); }
  .filepick { position: relative; overflow: hidden; }
  .filepick input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .filepick:focus-within { outline: 2px solid var(--accent); outline-offset: 3px; }
  .mini { min-height: 36px; min-width: 36px; padding: 0 0.6rem; border: 1px solid var(--rule); background: transparent; color: var(--ink); cursor: pointer; font-size: var(--step--1); }
  .mini:disabled { opacity: 0.4; cursor: not-allowed; }
  .del { border-color: transparent; }
  .bulk { padding: 0.6rem; border: 1px solid var(--rule-strong); }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
  .danger-btn:not(:disabled) { border-color: var(--accent); color: var(--accent-text); }
  .pick { width: 22px; height: 22px; flex: none; accent-color: var(--accent); }
  .warn { color: var(--accent-text); }
  .ytform { display: grid; gap: 0.5rem; padding: 0.75rem; border: 1px solid var(--rule-strong); background: var(--paper); }
  .f { display: grid; gap: 0.2rem; }
  .check { display: inline-flex; gap: 0.4rem; align-items: center; min-height: 36px; }
  .or { text-align: center; margin: -0.25rem 0; }
  .sub { font: 600 var(--step--1) var(--sans); margin-top: 0.5rem; }
  .temp .item .t { font-style: italic; }
  .tag-temp { border-left: 3px solid var(--rule-strong); padding-left: 0.6rem; color: var(--ink-2); }

  .main { display: grid; gap: 1.25rem; min-width: 0; align-content: start; scroll-margin-top: calc(var(--header-h, 57px) + 1rem); }
  .fname { font-size: var(--step-3); }
  .note { border-left: 3px solid var(--accent); padding-left: 0.75rem; }
  .empty { display: grid; place-items: center; gap: 1rem; min-height: 280px; border: 1px dashed var(--rule); padding: 2rem; text-align: center; }
  .big { font-size: var(--step-2); }
  .undo-bar {
    position: fixed; left: 50%; transform: translateX(-50%); bottom: 1.25rem; z-index: 60;
    display: flex; align-items: center; gap: 0.75rem; max-width: min(92vw, 620px);
    padding: 0.5rem 0.5rem 0.5rem 1rem; background: var(--ink); color: var(--paper); box-shadow: 0 6px 24px rgb(0 0 0 / 0.18);
  }
  .undo-bar span { flex: 1; font-size: var(--step--1); }
  .undo-bar .mini { color: var(--paper); border-color: transparent; }
</style>
