<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import ChordDiagram from '../components/ChordDiagram.svelte';
  import TabEditor from '../components/TabEditor.svelte';
  import ChordGenerator from '../components/ChordGenerator.svelte';
  import ScoreView, { type ScoreSource } from '../components/ScoreView.svelte';
  import { compositionToTex } from '../lib/alphatex';
  import { scoreFiles, scoresReady, addScoreFile, readScoreFile, removeScoreFile, ACCEPTED, type ScoreFile } from '../lib/scores';
  import { Metronome, playNote, strumAt } from '../lib/audio';
  import { chordShape, chordFrName, parseChord, shapeMidis, type Instrument } from '../lib/theory';
  import { prefs, importSong, removeSong, allSongs, songsReady } from '../lib/stores';
  import { navigate, route } from '../lib/router';
  import { slug } from '../lib/chordpro';
  import {
    compositions, studioReady, saveComposition, deleteComposition, newComposition, newSection, emptyRow, emptyBar,
    reshape, flatten, chordAt, noteMidi, stepsPerBar, arpeggio, toChordPro, toAsciiTab, type Composition
  } from '../lib/studio';

  let ready = $state(false);
  studioReady.then(() => {
    ready = true;
    // Ouverture directe d'une composition (depuis le catalogue : /studio?c=…)
    const id = $route.query.get('c');
    const found = id ? $compositions.find((x) => x.id === id) : null;
    if (found) {
      open(found);
      if ($route.query.get('gen')) genSong = found.title;
    }
  });
  let genSong = $state('');

  let comp = $state<Composition | null>(null);
  let sel = $state<{ section: number; row: number; bar: number } | null>(null);
  let confirmDelete = $state(false);
  let view = $state<'edit' | 'score'>('edit');
  let file = $state<{ entry: ScoreFile; data: ArrayBuffer } | null>(null);
  let fileError = $state('');
  let fileDelete = $state<string | null>(null);
  void scoresReady;
  const texSource = $derived<ScoreSource | null>(comp && view === 'score' ? { kind: 'tex', text: compositionToTex(comp, $prefs.lowG) } : null);

  async function onFile(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    (e.currentTarget as HTMLInputElement).value = '';
    if (!f) return;
    fileError = '';
    try {
      const entry = await addScoreFile(f);
      await openFile(entry);
    } catch (err) {
      fileError = err instanceof Error ? err.message : 'Fichier illisible.';
    }
  }
  async function openExample() {
    fileError = '';
    try {
      const res = await fetch(import.meta.env.BASE_URL + 'exemples/au-clair-de-la-lune.gp3');
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const existing = $scoreFiles.find((f) => f.name === 'Au clair de la lune.gp3');
      await openFile(existing ?? (await addScoreFile(new File([blob], 'Au clair de la lune.gp3'))));
    } catch {
      fileError = "L'exemple n'a pas pu être chargé. Vérifie ta connexion.";
    }
  }
  async function openFile(entry: ScoreFile) {
    stop();
    const data = await readScoreFile(entry.id);
    if (!data) { fileError = 'Fichier introuvable sur cet appareil.'; return; }
    comp = null;
    file = { entry, data };
  }
  let msg = $state('');

  const COMMON: Record<Instrument, string[]> = {
    ukulele: ['C', 'G', 'Am', 'F', 'G7', 'C7', 'Dm', 'Em', 'D', 'A', 'A7', 'E7', 'Bb'],
    guitar: ['G', 'C', 'D', 'Em', 'Am', 'E', 'A', 'Dm', 'D7', 'G7', 'E7', 'A7', 'F']
  };

  function open(c: Composition) {
    stop();
    genSong = '';
    file = null;
    view = 'edit';
    comp = JSON.parse(JSON.stringify(c));
    sel = null;
    confirmDelete = false;
  }
  function create() {
    const c = newComposition($prefs.instrument);
    saveComposition(c);
    open(c);
  }

  // Sauvegarde automatique, un peu après chaque modification.
  let timer = 0;
  $effect(() => {
    if (!comp) return;
    JSON.stringify(comp);
    untrack(() => {
      clearTimeout(timer);
      const c = comp!;
      timer = window.setTimeout(() => saveComposition(c), 400);
    });
  });
  const touch = () => { if (comp) comp.updated = Date.now(); };

  function setInstrument(i: Instrument) {
    if (!comp) return;
    comp.instrument = i;
    reshape(comp);
  }
  function setMeter(n: number) {
    if (!comp) return;
    comp.beatsPerBar = n;
    reshape(comp);
  }
  function addSection(chorus: boolean) {
    if (!comp) return;
    comp.sections.push(newSection(comp, chorus ? 'Refrain' : 'Couplet', chorus));
  }
  function moveSection(i: number, d: number) {
    if (!comp) return;
    const j = i + d;
    if (j < 0 || j >= comp.sections.length) return;
    const s = comp.sections;
    [s[i], s[j]] = [s[j], s[i]];
    sel = null;
  }
  function addBar(si: number, ri: number) {
    if (!comp) return;
    const row = comp.sections[si].rows[ri];
    row.bars.push(emptyBar(comp, row.bars[row.bars.length - 1]?.chord ?? ''));
  }
  function removeBar(si: number, ri: number) {
    if (!comp) return;
    const row = comp.sections[si].rows[ri];
    if (row.bars.length > 1) row.bars.pop();
    if (sel && sel.section === si && sel.row === ri && sel.bar >= row.bars.length) sel = null;
  }
  const selBar = $derived(comp && sel ? comp.sections[sel.section]?.rows[sel.row]?.bars[sel.bar] : null);
  const barNumber = $derived.by(() => {
    if (!comp || !sel) return 0;
    const flat = flatten(comp);
    return flat.findIndex((f) => f.section === sel!.section && f.row === sel!.row && f.bar === sel!.bar) + 1;
  });

  // ── Lecteur ──────────────────────────────────────────────────────
  const metro = new Metronome();
  let playing = $state(false);
  let tempoPct = $state(100);
  let clicks = $state(true);
  let strum = $state(true);
  let loopSel = $state(false);
  let play = $state<{ section: number; row: number; bar: number; step: number } | null>(null);
  let raf = 0;
  let lastRow = '';

  function range(c: Composition) {
    const flat = flatten(c);
    if (loopSel && sel) {
      const idx = flat.map((f, i) => (f.section === sel!.section ? i : -1)).filter((i) => i >= 0);
      return { flat, start: idx[0], len: idx.length, loop: true };
    }
    return { flat, start: 0, len: flat.length, loop: false };
  }
  function start() {
    if (!comp) return;
    const c = comp;
    const S = stepsPerBar(c);
    const r = range(c);
    if (!r.len) return;
    const lead = $prefs.countIn ? c.beatsPerBar * 2 : 0;
    const pos = (k: number) => {
      const s = k - lead;
      if (s < 0) return null;
      if (!r.loop && s >= r.len * S) return 'end' as const;
      const i = r.start * S + (r.loop ? s % (r.len * S) : s);
      return { fb: r.flat[Math.floor(i / S)], step: i % S };
    };
    metro.bpm = Math.round((c.tempo * tempoPct) / 100);
    metro.beatsPerBar = c.beatsPerBar;
    metro.subdivision = 2;
    metro.sound = clicks;
    metro.onTick = (t) => {
      const p = pos(t.beat * 2 + t.sub);
      if (!p || p === 'end') return;
      const b = p.fb.data;
      b.tab[p.step]?.forEach((f, k) => {
        if (f !== null) playNote(noteMidi(c, k, f, $prefs.lowG), t.time, 0.75);
      });
      if (strum && p.step % 2 === 0) {
        const beat = p.step / 2;
        const name = chordAt(c, b, beat);
        const shape = parseChord(name) ? chordShape(name, c.instrument) : null;
        if (shape) strumAt(shapeMidis(shape, $prefs.lowG, c.instrument), t.time, false, beat === 0 ? 0.42 : 0.26);
      }
    };
    metro.start();
    playing = true;
    const tick = () => {
      const t = metro.current();
      if (t) {
        const p = pos(t.beat * 2 + t.sub);
        if (p === 'end') { stop(); return; }
        if (p) {
          play = { section: p.fb.section, row: p.fb.row, bar: p.fb.bar, step: p.step };
          const key = p.fb.section + ':' + p.fb.row;
          if (key !== lastRow) {
            lastRow = key;
            document.getElementById(`row-${key}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  function stop() {
    metro.stop();
    cancelAnimationFrame(raf);
    playing = false;
    play = null;
    lastRow = '';
  }
  $effect(() => {
    tempoPct;
    loopSel;
    untrack(() => { if (playing) { stop(); start(); } });
  });
  $effect(() => { metro.sound = clicks; });
  onDestroy(stop);

  // ── Exports ──────────────────────────────────────────────────────
  function download(name: string, text: string, type = 'text/plain') {
    const url = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function openInPlayer() {
    if (!comp) return;
    saveComposition(comp);
    await songsReady;
    for (const s of $allSongs.filter((x) => x.from === 'studio:' + comp!.id)) await removeSong(s.id);
    const song = await importSong(toChordPro(comp));
    navigate('/chanson/' + song.id);
  }
  async function copyTab() {
    if (!comp) return;
    try {
      await navigator.clipboard.writeText(toAsciiTab(comp));
      msg = 'Tablature copiée.';
    } catch {
      msg = 'Copie impossible ici : utilise le téléchargement.';
    }
    setTimeout(() => (msg = ''), 3000);
  }
  function remove() {
    if (!comp) return;
    stop();
    deleteComposition(comp.id);
    comp = null;
    confirmDelete = false;
  }
  const fmt = (t: number) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(t);
  const isSel = (si: number, ri: number, bi: number) => !!sel && sel.section === si && sel.row === ri && sel.bar === bi;
  const isPlay = (si: number, ri: number, bi: number) => !!play && play.section === si && play.row === ri && play.bar === bi;
  const notes = (b: { tab: (number | null)[][] }) => b.tab.reduce((n, s) => n + s.filter((f) => f !== null).length, 0);
</script>

<div class="page">
  <header class="page-head">
    <h1>Studio</h1>
    <p class="lede">
      Compose tes chansons pour la guitare ou le ukulélé : accords, paroles et tablature, puis écoute le résultat.
      Ce que tu écris t'appartient : tu peux l'afficher et le partager librement.
    </p>
  </header>

  <div class="layout">
    <aside class="list" aria-labelledby="mine">
      <h2 id="mine">Mes compositions</h2>
      <button class="btn" onclick={create}>Nouvelle composition</button>
      {#if ready}
        {#if $compositions.length}
          <ul>
            {#each $compositions as c (c.id)}
              <li>
                <button class="item" aria-current={comp?.id === c.id} onclick={() => open(c)}>
                  <span class="t">{c.title || 'Sans titre'}</span>
                  <span class="small muted">{c.instrument === 'guitar' ? 'Guitare' : 'Ukulélé'} · {fmt(c.updated)}</span>
                </button>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="small muted">Rien pour l'instant. Une nouvelle composition commence avec un couplet et un refrain déjà en place, à modifier.</p>
        {/if}
      {/if}
      <p class="small muted note">Tes compositions sont enregistrées sur cet appareil. Pense à les télécharger pour les garder ailleurs.</p>

      <h2 class="files-title">Fichiers de partition</h2>
      <label class="btn-quiet filepick">
        Ouvrir un fichier
        <input type="file" accept={ACCEPTED} onchange={onFile} />
      </label>
      <p class="small muted">Guitar Pro (.gp, .gp3, .gp4, .gp5, .gpx) ou MusicXML. Depuis TuxGuitar : Fichier › Exporter en .gp5 ou MusicXML.</p>
      <button class="btn-quiet" onclick={openExample}>Essayer avec un exemple</button>
      <p class="small muted">« Au clair de la lune » (domaine public) en Guitar Pro 3, avec une piste guitare, une piste ukulélé et une piste d'accords. <a href="{import.meta.env.BASE_URL}exemples/au-clair-de-la-lune.gp3" download="Au clair de la lune.gp3">Télécharger le fichier</a></p>
      {#if fileError}<p class="small warn" role="alert">{fileError}</p>{/if}
      {#if $scoreFiles.length}
        <ul>
          {#each $scoreFiles as f (f.id)}
            <li class="fileitem">
              <button class="item" aria-current={file?.entry.id === f.id} onclick={() => openFile(f)}>
                <span class="t">{f.name.replace(/\.[^.]+$/, '')}</span>
                <span class="small muted">{f.name.split('.').pop()?.toUpperCase()} · {Math.max(1, Math.round(f.size / 1024))} Ko</span>
              </button>
              {#if fileDelete === f.id}
                <span class="row small"><button class="mini" onclick={() => { removeScoreFile(f.id); if (file?.entry.id === f.id) file = null; fileDelete = null; }}>Retirer</button><button class="mini" onclick={() => (fileDelete = null)}>Garder</button></span>
              {:else}
                <button class="mini del" onclick={() => (fileDelete = f.id)} aria-label="Retirer {f.name}">×</button>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </aside>

    {#if file}
      <section class="editor" aria-label="Partition">
        <h2 class="fname">{file.entry.name}</h2>
        <p class="small muted">Ce fichier reste sur ton appareil. Koa ne l'envoie nulle part et ne permet pas de le partager.</p>
        {#key file.entry.id}
          <ScoreView source={{ kind: 'file', data: file.data, name: file.entry.name }} />
        {/key}
      </section>
    {:else if comp}
      <div class="main">
      <div class="views" role="tablist" aria-label="Affichage de la composition">
        <button role="tab" class="chip" aria-selected={view === 'edit'} onclick={() => (view = 'edit')}>Éditer</button>
        <button role="tab" class="chip" aria-selected={view === 'score'} onclick={() => { stop(); view = 'score'; }}>Partition</button>
      </div>
      {#if view === 'score' && texSource}
      <section class="editor" aria-label="Partition de la composition">
        <ScoreView source={texSource} />
      </section>
      {:else}
      <section class="editor" aria-label="Éditeur">
        <div class="meta">
          <label class="f wide">
            <span class="kicker">Titre</span>
            <input type="text" bind:value={comp.title} />
          </label>
          <label class="f">
            <span class="kicker">Auteur</span>
            <input type="text" bind:value={comp.author} placeholder="Ton nom" />
          </label>
          <label class="f small-f">
            <span class="kicker">Tempo</span>
            <input type="number" min="40" max="220" bind:value={comp.tempo} />
          </label>
          <div class="f">
            <span class="kicker">Mesure</span>
            <div class="row">
              {#each [4, 3] as n}<button class="chip mono" aria-pressed={comp.beatsPerBar === n} onclick={() => setMeter(n)}>{n}/4</button>{/each}
            </div>
          </div>
          <div class="f">
            <span class="kicker">Instrument</span>
            <div class="row">
              <button class="chip" aria-pressed={comp.instrument === 'ukulele'} onclick={() => setInstrument('ukulele')}>Ukulélé</button>
              <button class="chip" aria-pressed={comp.instrument === 'guitar'} onclick={() => setInstrument('guitar')}>Guitare</button>
            </div>
          </div>
        </div>

        {#key comp.id}
          <ChordGenerator {comp} open={!!genSong} song={genSong} onplay={() => { if (playing) stop(); start(); }} />
        {/key}

        {#each comp.sections as section, si (section.id)}
          <section class="sec" class:chorus={section.chorus} aria-label={section.label}>
            <div class="sec-head">
              <input class="sec-name" type="text" bind:value={section.label} aria-label="Nom de la partie" />
              <label class="check small"><input type="checkbox" bind:checked={section.chorus} /> Refrain</label>
              <div class="row tools">
                <button class="mini" onclick={() => moveSection(si, -1)} aria-label="Monter la partie" disabled={si === 0}>↑</button>
                <button class="mini" onclick={() => moveSection(si, 1)} aria-label="Descendre la partie" disabled={si === comp.sections.length - 1}>↓</button>
                <button class="mini" onclick={() => { comp!.sections.splice(si, 1); sel = null; }} disabled={comp.sections.length === 1}>Supprimer</button>
              </div>
            </div>

            {#each section.rows as row, ri}
              <div class="srow" id="row-{si}:{ri}" class:playing={play?.section === si && play?.row === ri}>
                <input class="lyrics" type="text" bind:value={row.lyrics} placeholder="Paroles de cette ligne (facultatif)" aria-label="Paroles, ligne {ri + 1}" />
                <div class="bars">
                  {#each row.bars as bar, bi}
                    <button
                      class="bar"
                      class:sel={isSel(si, ri, bi)}
                      class:play={isPlay(si, ri, bi)}
                      onclick={() => (sel = isSel(si, ri, bi) ? null : { section: si, row: ri, bar: bi })}
                      aria-label="Mesure {bi + 1} : {bar.chord ? chordFrName(bar.chord) : 'sans accord'}{bar.chord2 ? ', puis ' + chordFrName(bar.chord2) : ''}. {notes(bar)} notes de tablature."
                    >
                      <span class="bc mono">{bar.chord || '–'}{#if bar.chord2}<span class="b2"> {bar.chord2}</span>{/if}</span>
                      <span class="bn small">{notes(bar) ? `${notes(bar)} notes` : ''}</span>
                      {#if isPlay(si, ri, bi)}<span class="cursor" style="left:{((play?.step ?? 0) / stepsPerBar(comp)) * 100}%"></span>{/if}
                    </button>
                  {/each}
                  <div class="bar-tools">
                    <button class="mini" onclick={() => addBar(si, ri)} aria-label="Ajouter une mesure">+</button>
                    <button class="mini" onclick={() => removeBar(si, ri)} aria-label="Retirer la dernière mesure" disabled={row.bars.length === 1}>−</button>
                    <button class="mini" onclick={() => { section.rows.splice(ri, 1); sel = null; }} disabled={section.rows.length === 1} aria-label="Supprimer la ligne">×</button>
                  </div>
                </div>

                {#if sel && sel.section === si && sel.row === ri && selBar}
                  <div class="panel">
                    <div class="panel-head">
                      <h3>Mesure {barNumber}</h3>
                      <button class="mini" onclick={() => (sel = null)}>Fermer</button>
                    </div>
                    <div class="chords">
                      <div class="cfield">
                        <label class="f">
                          <span class="kicker">Accord</span>
                          <input type="text" class="mono" bind:value={selBar.chord} aria-invalid={!!selBar.chord && !parseChord(selBar.chord)} spellcheck="false" autocomplete="off" />
                        </label>
                        {#if selBar.chord && !parseChord(selBar.chord)}<p class="small warn">Accord inconnu. Exemples : C, Am, G7, Fmaj7, Bb.</p>{/if}
                        <div class="quick">
                          {#each COMMON[comp.instrument] as ch}<button class="mini mono" onclick={() => (selBar.chord = ch)}>{ch}</button>{/each}
                        </div>
                      </div>
                      <div class="cfield">
                        <label class="f">
                          <span class="kicker">Deuxième accord, à mi-mesure (facultatif)</span>
                          <input type="text" class="mono" bind:value={selBar.chord2} aria-invalid={!!selBar.chord2 && !parseChord(selBar.chord2)} spellcheck="false" autocomplete="off" />
                        </label>
                      </div>
                      <div class="previews">
                        {#if parseChord(selBar.chord)}<ChordDiagram name={selBar.chord} size="sm" instrument={comp.instrument} />{/if}
                        {#if selBar.chord2 && parseChord(selBar.chord2)}<ChordDiagram name={selBar.chord2} size="sm" instrument={comp.instrument} />{/if}
                      </div>
                    </div>
                    <div class="row">
                      <button class="btn-quiet" onclick={() => { arpeggio(comp!, selBar!); touch(); }} disabled={!parseChord(selBar.chord)}>Arpège depuis l'accord</button>
                      <button class="btn-quiet" onclick={() => { selBar!.tab = emptyBar(comp!).tab; touch(); }}>Vider la tablature</button>
                    </div>
                    <TabEditor {comp} bar={selBar} {barNumber} playStep={play && isSel(play.section, play.row, play.bar) ? play.step : -1} onchange={touch} />
                  </div>
                {/if}
              </div>
            {/each}
            <button class="mini add" onclick={() => section.rows.push(emptyRow(comp!, section.rows[section.rows.length - 1]?.bars.map((b) => b.chord)))}>+ Ligne</button>
          </section>
        {/each}

        <div class="row">
          <button class="btn-quiet" onclick={() => addSection(false)}>+ Couplet</button>
          <button class="btn-quiet" onclick={() => addSection(true)}>+ Refrain</button>
        </div>

        <section class="exports" aria-labelledby="exp">
          <h2 id="exp">Utiliser ta chanson</h2>
          <div class="row">
            <button class="btn" onclick={openInPlayer}>Ouvrir dans le lecteur</button>
            <button class="btn-quiet" onclick={() => download(slug(comp!.title) + '.cho', toChordPro(comp!))}>Télécharger en ChordPro</button>
            <button class="btn-quiet" onclick={() => download(slug(comp!.title) + '-tablature.txt', toAsciiTab(comp!))}>Télécharger la tablature</button>
            <button class="btn-quiet" onclick={copyTab}>Copier la tablature</button>
          </div>
          {#if msg}<p class="small" role="status">{msg}</p>{/if}
          <p class="small muted">Le lecteur ajoute ta chanson à « Les miennes », avec défilement au tempo et diagrammes. Le fichier ChordPro s'ouvre aussi dans d'autres applis.</p>
          <div class="row danger">
            {#if !confirmDelete}
              <button class="mini" onclick={() => (confirmDelete = true)}>Supprimer cette composition…</button>
            {:else}
              <span class="small warn">Supprimer « {comp.title} » de cet appareil ? Ça ne s'annule pas.</span>
              <button class="btn" onclick={remove}>Supprimer</button>
              <button class="btn-quiet" onclick={() => (confirmDelete = false)}>Garder</button>
            {/if}
          </div>
        </section>
      </section>
      {/if}
      </div>
    {:else}
      <section class="empty">
        <p class="hand big">choisis une composition, ou commence-en une</p>
      </section>
    {/if}
  </div>
</div>

{#if comp && !file && view === 'edit'}
  <div class="player" role="toolbar" aria-label="Lecture de la composition">
    <button class="btn" onclick={() => (playing ? stop() : start())} aria-pressed={playing}>{playing ? 'Arrêter' : 'Écouter'}</button>
    <label class="tempo">
      <span class="kicker">Tempo <span class="mono">{Math.round((comp.tempo * tempoPct) / 100)}</span></span>
      <input type="range" min="40" max="120" step="5" bind:value={tempoPct} aria-valuetext="{tempoPct} pour cent" />
    </label>
    <label class="check small"><input type="checkbox" bind:checked={clicks} /> Métronome</label>
    <label class="check small"><input type="checkbox" bind:checked={strum} /> Accords grattés</label>
    <label class="check small" title="Sélectionne une mesure pour choisir la partie">
      <input type="checkbox" bind:checked={loopSel} disabled={!sel} /> Boucler la partie choisie
    </label>
  </div>
{/if}

<style>
  .layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2rem; padding-bottom: 5rem; }
  @media (min-width: 960px) { .layout { grid-template-columns: 240px minmax(0, 1fr); gap: 2.5rem; } }
  .list { display: grid; gap: 0.75rem; align-content: start; }
  .list h2, .exports h2 { font: 600 var(--step-0) var(--sans); }
  .list ul { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--rule); }
  .item { width: 100%; display: grid; gap: 0.1rem; text-align: left; padding: 0.6rem 0.25rem; min-height: 52px; border: 0; border-bottom: 1px solid var(--rule); background: none; cursor: pointer; color: var(--ink); }
  .item[aria-current='true'] { box-shadow: inset 3px 0 0 var(--accent); padding-left: 0.6rem; }
  .item:hover { background: var(--paper-2); }
  .item .t { font-family: var(--serif); font-size: var(--step-1); }
  .note { margin-top: 0.5rem; }
  .editor { display: grid; gap: 1.5rem; min-width: 0; }
  .meta { display: flex; flex-wrap: wrap; gap: 1rem 1.5rem; align-items: end; padding-bottom: 1rem; border-bottom: 1px solid var(--rule-strong); }
  .f { display: grid; gap: 0.2rem; min-width: 0; }
  .f.wide { flex: 2 1 220px; }
  .f.wide input { font-family: var(--serif); font-size: var(--step-2); }
  .f.small-f { width: 90px; }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
  .check { display: inline-flex; align-items: center; gap: 0.45rem; min-height: 44px; }
  .sec { display: grid; gap: 0.75rem; padding-left: 0; }
  .sec.chorus { padding-left: 1rem; border-left: 1px solid var(--rule); }
  .sec-head { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1rem; }
  .sec-name { width: auto; flex: 0 1 220px; font-family: var(--mono); color: var(--wood); border-bottom-color: var(--rule); }
  .tools { margin-left: auto; }
  .mini { min-height: 36px; min-width: 36px; padding: 0 0.6rem; border: 1px solid var(--rule); background: transparent; color: var(--ink); cursor: pointer; font-size: var(--step--1); }
  .mini:hover:not(:disabled) { border-color: var(--ink); }
  .mini:disabled { opacity: 0.4; cursor: not-allowed; }
  .add { justify-self: start; }
  .srow { display: grid; gap: 0.35rem; padding: 0.4rem 0; }
  .srow.playing .lyrics { color: var(--accent-text); }
  .lyrics { font-family: var(--serif); font-size: var(--step-1); border-bottom-color: var(--rule); }
  .bars { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: stretch; }
  .bar {
    position: relative; overflow: hidden; display: grid; align-content: space-between; gap: 0.2rem;
    min-width: 92px; min-height: 64px; padding: 0.45rem 0.55rem; text-align: left;
    border: 1px solid var(--rule-strong); background: var(--paper); cursor: pointer; color: var(--ink);
    transition: border-color var(--fast) var(--ease), background-color var(--fast) var(--ease);
  }
  .bar:hover { background: var(--paper-2); }
  .bar.sel { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
  .bar.play { background: color-mix(in srgb, var(--accent) 10%, var(--paper)); }
  .bc { font-size: 1.05rem; font-weight: 500; color: var(--wood); }
  .b2 { color: var(--ink-2); }
  .bn { color: var(--ink-2); min-height: 1em; }
  .cursor { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--accent); }
  .bar-tools { display: flex; gap: 0.25rem; align-items: center; }
  .panel { display: grid; gap: 0.9rem; padding: 1rem; border: 1px solid var(--rule-strong); background: var(--paper); }
  .panel-head { display: flex; justify-content: space-between; align-items: baseline; }
  .panel h3 { font: 600 var(--step-0) var(--sans); }
  .chords { display: flex; flex-wrap: wrap; gap: 1rem 1.5rem; align-items: flex-start; }
  .cfield { display: grid; gap: 0.4rem; flex: 1 1 220px; }
  .quick { display: flex; flex-wrap: wrap; gap: 0.25rem; }
  .previews { display: flex; gap: 0.75rem; }
  .warn { color: var(--accent-text); }
  .exports { display: grid; gap: 0.75rem; border-top: 1px solid var(--rule); padding-top: 1.25rem; }
  .danger { margin-top: 0.5rem; }
  .files-title { margin-top: 1.5rem; }
  .filepick { position: relative; overflow: hidden; }
  .filepick input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .filepick:focus-within { outline: 2px solid var(--accent); outline-offset: 3px; }
  .fileitem { display: flex; align-items: center; gap: 0.25rem; }
  .fileitem .item { flex: 1; }
  .del { border-color: transparent; }
  .fname { font-size: var(--step-2); }
  .main { display: grid; gap: 1rem; min-width: 0; align-content: start; }
  .views { display: flex; gap: 0.4rem; }
  .views [aria-selected='true'] { background: var(--ink); color: var(--paper); border-color: var(--ink); }
  .empty { display: grid; place-items: center; min-height: 280px; border: 1px dashed var(--rule); }
  .big { font-size: var(--step-2); }
  .player {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 60;
    display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 1.25rem;
    padding: 0.5rem var(--gutter); background: var(--paper); border-top: 1px solid var(--rule-strong);
  }
  .tempo { display: grid; min-width: 140px; flex: 0 1 220px; }
  @media (max-width: 640px) {
    .player { gap: 0 0.75rem; padding-block: 0.35rem; }
    .player .check { min-height: 36px; font-size: 0.8rem; }
    .player .tempo { flex: 1 1 120px; }
  }
  :global(body:has(.player) .toast) { bottom: 7rem !important; }
</style>
