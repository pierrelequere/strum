<script lang="ts">
  import { tick } from 'svelte';
  import type { model } from '@coderline/alphatab';
  import ChordDiagram from '../components/ChordDiagram.svelte';
  import ScoreView from '../components/ScoreView.svelte';
  import { scoreFiles, scoresReady, addScoreFile, readScoreFile, removeScoreFile, restoreScoreFile, ACCEPTED, type ScoreFile } from '../lib/scores';
  import { extractChords, chordIndexAt, QUARTER, type ChordTrack } from '../lib/gpchords';
  import { chordFrName, parseChord } from '../lib/theory';
  import { instrument } from '../lib/stores';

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
  const idx = $derived(chordIndexAt(chords.events, pos));
  const current = $derived(chords.events[Math.max(0, idx)] ?? null);
  const next = $derived(chords.events[idx + 1] ?? null);
  const beatsToNext = $derived(next ? Math.max(0, Math.ceil((next.tick - pos) / QUARTER)) : 0);
  const unique = $derived([...new Set(chords.events.map((e) => e.name))]);
  let strip = $state<HTMLElement>();

  function onScore(score: model.Score) {
    chords = extractChords(score);
    analysed = true;
    pos = 0;
  }
  $effect(() => {
    idx;
    if (!playing) return;
    const el = strip?.querySelector<HTMLElement>('[aria-current="true"]');
    el?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  });

  // ── Fichiers ──────────────────────────────────────────────────────
  async function onFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    fileError = '';
    try {
      await openFile(await addScoreFile(f));
    } catch (err) {
      fileError = err instanceof Error ? err.message : 'Fichier illisible.';
    }
  }
  async function openFile(entry: ScoreFile) {
    const data = await readScoreFile(entry.id);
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

  const label = (name: string) => (parseChord(name) ? chordFrName(name) : name);
</script>

<div class="page">
  <header class="page-head">
    <h1>Lecteur</h1>
    <p class="lede">
      Ouvre un fichier Guitar Pro (.gp3, .gp5…) ou MusicXML. Pendant la musique, Koa te montre l'accord à jouer
      maintenant et le suivant : tu n'as qu'à suivre.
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
      <label class="btn filepick">
        Ouvrir un fichier
        <input type="file" accept={ACCEPTED} onchange={onFile} />
      </label>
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

      {#if $scoreFiles.length}
        <ul>
          {#each $scoreFiles as f (f.id)}
            <li class="fileitem">
              {#if manage}<input class="pick" type="checkbox" checked={picked.includes(f.id)} onchange={() => togglePick(f.id)} aria-label="Choisir {f.name}" />{/if}
              <button class="item" aria-current={file?.entry.id === f.id} onclick={() => (manage ? togglePick(f.id) : openFile(f))}>
                <span class="t">{f.name.replace(/\.[^.]+$/, '')}</span>
                <span class="small muted">{f.name.split('.').pop()?.toUpperCase()} · {Math.max(1, Math.round(f.size / 1024))} Ko</span>
              </button>
              {#if !manage}<button class="mini del" onclick={() => deleteFiles([f.id])} aria-label="Supprimer {f.name}" title="Supprimer">×</button>{/if}
            </li>
          {/each}
        </ul>
      {/if}
      <p class="small muted">
        Tes fichiers restent sur cet appareil. Depuis TuxGuitar : Fichier › Exporter en .gp5 ou MusicXML.
        <a href="{import.meta.env.BASE_URL}exemples/au-clair-de-la-lune.gp3" download={EXAMPLE}>Télécharger l'exemple .gp3</a>
      </p>
    </aside>

    {#if file}
      <section class="main" id="lecture" aria-label="Lecture de {file.entry.name}">
        <h2 class="fname">{file.entry.name.replace(/\.[^.]+$/, '')}</h2>

        {#if chords.events.length}
          <div class="follow" aria-live="polite">
            <div class="now">
              <span class="kicker">{playing ? 'Joue maintenant' : 'Premier accord'}</span>
              {#if current && parseChord(current.name)}
                {#key current.name + $instrument}
                  <ChordDiagram name={current.name} size="lg" instrument={$instrument} showFr />
                {/key}
              {:else if current}
                <p class="big-name">{current.name}</p>
              {/if}
            </div>
            <div class="next">
              {#if next}
                <span class="kicker">Ensuite{playing ? `, dans ${beatsToNext} temps` : ''}</span>
                {#if parseChord(next.name)}
                  {#key next.name + $instrument}<ChordDiagram name={next.name} size="md" instrument={$instrument} />{/key}
                {:else}
                  <p class="mid-name">{next.name}</p>
                {/if}
              {:else}
                <span class="kicker">Dernier accord</span>
              {/if}
              <button class="btn play" onclick={() => view?.toggle()}>{playing ? 'Pause' : 'Jouer'}</button>
            </div>
          </div>

          <div class="strip" bind:this={strip} role="group" aria-label="Les accords dans l'ordre. Touche un accord pour y aller.">
            {#each chords.events as e, i}
              <button class="ev" aria-current={i === Math.max(0, idx)} onclick={() => view?.seek(e.tick)} aria-label="Mesure {e.bar} : {label(e.name)}">
                <span class="mono">{e.name}</span>
                <span class="small muted">m. {e.bar}</span>
              </button>
            {/each}
          </div>
          {#if chords.source === 'notes'}
            <p class="small note">Ce fichier n'écrit pas ses accords : Koa les devine à partir des notes. Vérifie-les à l'oreille.</p>
          {/if}

          <details class="all">
            <summary>Les {unique.length} accords du morceau</summary>
            <div class="diagrams">
              {#each unique as name (name + $instrument)}
                {#if parseChord(name)}<ChordDiagram {name} size="sm" instrument={$instrument} />{:else}<span class="mono">{name}</span>{/if}
              {/each}
            </div>
          </details>
        {:else if analysed}
          <p class="small note">Ce fichier n'a pas d'accords à montrer (une mélodie seule, par exemple). Tu peux quand même suivre la partition et la tablature.</p>
        {:else}
          <p class="small muted" role="status">Lecture des accords…</p>
        {/if}

        {#key file.entry.id}
          <ScoreView
            bind:this={view}
            source={{ kind: 'file', data: file.data, name: file.entry.name }}
            onscore={onScore}
            ontick={(t) => (pos = t)}
            onplaying={(p) => (playing = p)}
          />
        {/key}
      </section>
    {:else}
      <section class="empty">
        <p class="hand big">ouvre un fichier, ou essaie l'exemple</p>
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

  .main { display: grid; gap: 1.25rem; min-width: 0; align-content: start; scroll-margin-top: calc(var(--header-h, 57px) + 1rem); }
  .fname { font-size: var(--step-3); }
  .follow {
    display: flex; flex-wrap: wrap; gap: 1.5rem 3rem; align-items: center;
    padding: 1.25rem 1.5rem; border: 1px solid var(--rule-strong); background: var(--paper);
  }
  .now, .next { display: grid; gap: 0.5rem; justify-items: start; }
  .next { opacity: 0.85; }
  .big-name { font-family: var(--serif); font-size: 4rem; line-height: 1; }
  .mid-name { font-family: var(--serif); font-size: 2rem; }
  .play { margin-top: 0.5rem; min-width: 140px; }
  .strip { display: flex; gap: 0.35rem; overflow-x: auto; padding-bottom: 0.4rem; scrollbar-width: thin; }
  .ev { flex: none; display: grid; gap: 0.05rem; justify-items: center; min-width: 58px; min-height: 52px; padding: 0.3rem 0.5rem; border: 1px solid var(--rule); background: none; color: var(--ink); cursor: pointer; }
  .ev .mono { font-size: 1.05rem; color: var(--wood); }
  .ev[aria-current='true'] { background: var(--ink); border-color: var(--ink); }
  .ev[aria-current='true'] .mono, .ev[aria-current='true'] .muted { color: var(--paper); }
  .note { border-left: 3px solid var(--accent); padding-left: 0.75rem; }
  .all summary { cursor: pointer; min-height: 40px; display: flex; align-items: center; }
  .diagrams { display: flex; flex-wrap: wrap; gap: 0.75rem; padding-top: 0.5rem; }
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
