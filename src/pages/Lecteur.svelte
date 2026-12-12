<script lang="ts">
  import { tick } from 'svelte';
  import type { model } from '@coderline/alphatab';
  import ScoreView from '../components/ScoreView.svelte';
  import ChordFollow from '../components/ChordFollow.svelte';
  import AudioChords from '../components/AudioChords.svelte';
  import { scoreFiles, scoresReady, addScoreFile, readScoreFile, removeScoreFile, restoreScoreFile, ACCEPTED, isAudio, tempFiles, addTempFile, removeTempFile, isTempFile, type ScoreFile } from '../lib/scores';
  import { extractChords, QUARTER, type ChordTrack } from '../lib/gpchords';
  import { instrument } from '../lib/stores';
  import { route, href } from '../lib/router';

  // ── Bibliothèque Guitar Pro (grilles du domaine public, pistes ukulélé et guitare) ──
  type LibEntry = [id: string, title: string, artist: string, year: number | null, pd: number];
  const BIB = import.meta.env.BASE_URL + 'bibliotheque/';
  let library = $state<LibEntry[]>([]);
  let libQuery = $state('');
  let libError = $state('');
  let libBusy = $state('');
  const fold = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const libResults = $derived.by(() => {
    const words = fold(libQuery).split(/\s+/).filter(Boolean);
    const list = words.length
      ? library.filter((e) => words.every((w) => fold(`${e[1]} ${e[2]} ${e[3] ?? ''}`).includes(w)))
      : library.filter((e) => e[4]); // sans recherche : les chansons du domaine public
    return list.slice(0, 12);
  });
  const libCount = $derived(library.length);
  fetch(BIB + 'index.json')
    .then((r) => (r.ok ? r.json() : []))
    .then((l: LibEntry[]) => {
      library = l;
      const want = $route.query.get('bib');
      const hit = want ? l.find((e) => e[0] === want) : null;
      if (hit) void openLibrary(hit);
    })
    .catch(() => (libError = 'La bibliothèque n’a pas pu être chargée.'));
  async function openLibrary(e: LibEntry) {
    libError = '';
    const name = `${e[1]} - ${e[2]}.gp3`;
    const existing = $tempFiles.find((t) => t.entry.name === name);
    if (existing) return openFile(existing.entry);
    libBusy = e[0];
    try {
      const r = await fetch(BIB + e[0] + '.gp3');
      if (!r.ok) throw new Error();
      await openFile(await addTempFile(new File([await r.blob()], name)));
    } catch {
      libError = 'Ce morceau n’a pas pu être ouvert. Vérifie ta connexion.';
    } finally {
      libBusy = '';
    }
  }
  /** La piste à afficher d'abord : celle de l'instrument choisi en haut de la page. */
  const preferTrack = (names: string[]) => {
    const re = $instrument === 'guitar' ? /guit/i : /uku/i;
    const i = names.findIndex((n) => re.test(n));
    return i < 0 ? 0 : i;
  };
  const libFileOf = (name: string) => library.find((e) => `${e[1]} - ${e[2]}.gp3` === name);

  const EXAMPLE = 'Au clair de la lune.gp3';
  void scoresReady;

  let file = $state<{ entry: ScoreFile; data: ArrayBuffer } | null>(null);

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
      Choisis une chanson dans la bibliothèque, ouvre un fichier Guitar Pro, ou une chanson en MP3 : Koa l'écoute
      et trouve ses accords. Pendant la musique, Koa te montre l'accord à jouer maintenant et le suivant : tu n'as qu'à suivre.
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
      <div class="lib" role="search">
        <label class="f">
          <span class="kicker">Bibliothèque{libCount ? ` · ${libCount} chansons` : ''}</span>
          <input type="search" bind:value={libQuery} placeholder="Titre ou artiste (Beatles, Elvis…)" autocomplete="off" />
        </label>
        {#if libError}<p class="small warn" role="alert">{libError}</p>{/if}
        <ul class="libres">
          {#each libResults as e (e[0])}
            <li>
              <button class="item" onclick={() => openLibrary(e)} disabled={libBusy === e[0]} aria-current={file?.entry.name === `${e[1]} - ${e[2]}.gp3`}>
                <span class="t">{e[1]}</span>
                <span class="small muted">{e[2]}{e[3] ? ` · ${e[3]}` : ''}{libBusy === e[0] ? ' · ouverture…' : ''}</span>
              </button>
            </li>
          {:else}
            {#if libQuery}<li class="small muted none">Rien trouvé. Essaie un autre mot, ou le nom de l'artiste.</li>{/if}
          {/each}
        </ul>
        {#if !libQuery && libCount}<p class="small muted">Tape un titre ou un artiste pour chercher parmi toutes les chansons.</p>{/if}
      </div>
      <a class="small sendlink" href={href('/importer')}>♪ Récupérer les accords d'une page web en un clic</a>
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

    {#if file}
      <section class="main" id="lecture" aria-label="Lecture de {file.entry.name}">
        <h2 class="fname">{file.entry.name.replace(/\.[^.]+$/, '')}</h2>
        {#if libFileOf(file.entry.name)}
          {@const e = libFileOf(file.entry.name)!}
          <p class="small muted">
            {e[2]}{e[3] ? ` · ${e[3]}` : ''} · grille d'accords {e[0].startsWith('bb-') ? 'du McGill Billboard Project (domaine public)' : 'du domaine public'}, sans mélodie ni paroles : joue-la en écoutant la chanson.
            <a href="{BIB}{e[0]}.gp3" download="{e[1]} - {e[2]}.gp3">Télécharger le .gp3</a>
          </p>
        {:else if isTempFile(file.entry.id)}<p class="small tag-temp">Morceau temporaire : il n'est pas enregistré et disparaîtra quand tu fermeras Koa.</p>{/if}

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
            {preferTrack}
          />
        {/key}
        {/if}
      </section>
    {:else}
      <section class="empty">
        <p class="hand big">choisis une chanson dans la bibliothèque, ou ouvre un fichier</p>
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
  .lib { display: grid; gap: 0.4rem; padding: 0.75rem; border: 1px solid var(--rule-strong); background: var(--paper); }
  .lib .f { display: grid; gap: 0.2rem; }
  .libres { list-style: none; margin: 0; padding: 0; max-height: 420px; overflow-y: auto; }
  .libres .item { width: 100%; }
  .libres .none { padding: 0.5rem 0.25rem; }
  .sendlink { justify-self: start; }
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
