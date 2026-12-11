<script lang="ts">
  // « Tes paroles, nos accords » : coller ses paroles, laisser Koa placer les accords, ajuster, enregistrer.
  import type { Song } from '../lib/chordpro';
  import { gridSections, buildDraft, draftToChordPro, type DraftLine } from '../lib/merge';
  import { importSong, allSongs } from '../lib/stores';
  import { navigate, href } from '../lib/router';

  let { grid }: { grid: Song } = $props();

  const sections = $derived(gridSections(grid));
  const mine = $derived($allSongs.filter((s) => s.from === grid.id));
  const hint = $derived(sections.map((s) => `${s.label} : ${s.lines.length} ligne${s.lines.length > 1 ? 's' : ''}`).join('\n\n'));

  let open = $state(false);
  let step = $state<'paste' | 'adjust'>('paste');
  let lyrics = $state('');
  let draft = $state<DraftLine[]>([]);
  let picked = $state<{ line: number; chord: number } | null>(null);
  let error = $state('');
  let saving = $state(false);

  function place() {
    error = '';
    draft = buildDraft(sections, lyrics);
    picked = null;
    step = 'adjust';
  }
  function pickChord(line: number, chord: number) {
    picked = picked && picked.line === line && picked.chord === chord ? null : { line, chord };
  }
  function dropOn(line: number, word: number) {
    if (!picked || picked.line !== line) return;
    draft[line].chords[picked.chord].at = word;
    picked = null;
  }
  async function save() {
    saving = true;
    error = '';
    try {
      const song = await importSong(draftToChordPro(grid, draft));
      navigate('/chanson/' + song.id);
    } catch (e) {
      error = e instanceof Error ? e.message : 'Impossible d’enregistrer.';
    } finally {
      saving = false;
    }
  }
</script>

<section class="merge" aria-labelledby="merge-title">
  <h2 id="merge-title">Ajouter tes paroles</h2>
  <p class="muted">
    Cette chanson est protégée : Koa ne fournit que la grille d'accords. Colle les paroles depuis une source légale
    (livret du disque, site ou appli de paroles sous licence) et Koa place les accords dessus.
    <strong>Tes paroles restent sur cet appareil</strong> : elles ne sont ni envoyées, ni partageables.
  </p>

  {#if mine.length}
    <p class="small">
      Tu as déjà ta version :
      {#each mine as m, i}<a href={href('/chanson/' + m.id)}>{m.title}{mine.length > 1 ? ` (${i + 1})` : ''}</a>{i < mine.length - 1 ? ', ' : ''}{/each}.
    </p>
  {/if}

  {#if !open}
    <button class="btn-quiet" onclick={() => (open = true)}>Coller mes paroles</button>
  {:else if step === 'paste'}
    <div class="paste">
      <p class="small muted">
        Laisse une ligne vide entre chaque partie, dans l'ordre de la grille. Une ligne de paroles par ligne d'accords :
      </p>
      <pre class="structure mono small">{hint}</pre>
      <label for="lyr" class="visually-hidden">Paroles</label>
      <textarea id="lyr" rows="14" bind:value={lyrics} placeholder="Colle tes paroles ici"></textarea>
      <div class="row">
        <button class="btn" disabled={!lyrics.trim()} onclick={place}>Placer les accords</button>
        <button class="btn-quiet" onclick={() => (open = false)}>Annuler</button>
      </div>
    </div>
  {:else}
    <div class="adjust">
      <p class="small muted">
        Vérifie la place de chaque accord. Pour en déplacer un : touche l'accord, puis le mot sur lequel il tombe.
      </p>
      <div class="sheet">
        {#each draft as line, li}
          {#if line.section}<h3 class="sec mono">{line.section.label}</h3>{/if}
          <div class="line">
            {#each line.chords.filter((c) => c.at < 0 || c.at >= line.words.length) as c}
              {@const ci = line.chords.indexOf(c)}
              <button class="chord mono" aria-pressed={picked?.line === li && picked?.chord === ci} onclick={() => pickChord(li, ci)}>{c.name}</button>
            {/each}
            {#each line.words as w, wi}
              <span class="word">
                <span class="above">
                  {#each line.chords as c, ci}
                    {#if c.at === wi}
                      <button class="chord mono" aria-pressed={picked?.line === li && picked?.chord === ci} aria-label="Accord {c.name}, sur « {w} ». Touche puis choisis un autre mot." onclick={() => pickChord(li, ci)}>{c.name}</button>
                    {/if}
                  {/each}
                </span>
                <button class="w" class:target={picked?.line === li} disabled={picked?.line !== li} onclick={() => dropOn(li, wi)}>{w}</button>
              </span>
            {/each}
          </div>
        {/each}
      </div>
      <div class="row">
        <button class="btn" onclick={save} disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer sur cet appareil'}</button>
        <button class="btn-quiet" onclick={() => (step = 'paste')}>Modifier les paroles</button>
      </div>
    </div>
  {/if}
  {#if error}<p class="error" role="alert">{error}</p>{/if}
</section>

<style>
  .merge { display: grid; gap: 0.9rem; padding-top: 1.5rem; border-top: 1px solid var(--rule); max-width: 760px; }
  h2 { font-size: var(--step-2); }
  .merge > p { max-width: 64ch; }
  .paste, .adjust { display: grid; gap: 0.75rem; }
  .structure { margin: 0; padding: 0.6rem 0.8rem; border-left: 2px solid var(--wood); color: var(--ink-2); white-space: pre-wrap; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; }
  .sheet { border-top: 1px solid var(--rule); padding-top: 0.5rem; }
  .sec { font-size: var(--step--1); font-weight: 400; color: var(--wood); margin: 1rem 0 0.25rem; }
  .line { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0 0.35rem; padding: 0.2rem 0; }
  .word { display: inline-flex; flex-direction: column; align-items: flex-start; }
  .above { display: flex; gap: 0.15rem; min-height: 1.9rem; align-items: flex-end; }
  .chord {
    min-height: 28px; padding: 0 0.4rem; border: 1px solid var(--rule); background: var(--paper);
    color: var(--wood); font-size: 0.8rem; cursor: pointer; border-radius: 2px;
  }
  .chord[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
  .w {
    background: none; border: 0; padding: 0.1rem 0; min-height: 32px; cursor: default; color: var(--ink);
    font: inherit; font-family: var(--serif); font-size: var(--step-1); line-height: 1.2;
  }
  .w:disabled { opacity: 1; }
  .w.target { cursor: pointer; text-decoration: underline dotted; text-underline-offset: 4px; }
  .w.target:hover { color: var(--accent-text); }
  .error { color: var(--accent-text); }
</style>
