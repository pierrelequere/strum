<script lang="ts">
  import ChordDiagram from './ChordDiagram.svelte';
  import { KEYS, PRESETS, EASY_KEYS, generate, preview, randomOptions, chordFor, type Rhythm, type Structure, type Accomp } from '../lib/generator';
  import type { Composition, Section } from '../lib/studio';

  let { comp, open = false, song = '', onplay }: { comp: Composition; open?: boolean; song?: string; onplay?: () => void } = $props();

  const startKey = KEYS.find((k) => k.name === EASY_KEYS[comp.instrument][0])!;
  let keyName = $state(startKey.name);
  let presetId = $state('pop');
  let rhythm = $state<Rhythm>('bar');
  let structure = $state<Structure>('short');
  let accomp = $state<Accomp>('chords');
  let undo = $state<Section[] | null>(null);
  let done = $state('');

  const key = $derived(KEYS.find((k) => k.name === keyName)!);
  const presets = $derived(PRESETS.filter((p) => p.mode === key.mode));
  const preset = $derived(presets.find((p) => p.id === presetId) ?? presets[0]);
  const chords = $derived([...new Set([...preset.verse, ...preset.chorus, ...(structure === 'full' ? preset.bridge : [])].map((d) => chordFor(d, key)))]);

  function apply() {
    undo = JSON.parse(JSON.stringify(comp.sections));
    generate(comp, { key, preset, rhythm, structure, accomp });
    comp.updated = Date.now();
    done = `Grille ${preset.name} en ${key.name} : ${preview(preset, key).join(' – ')}.`;
  }
  function surprise() {
    const r = randomOptions(comp.instrument);
    keyName = r.key.name;
    presetId = r.preset.id;
    apply();
  }
  function revert() {
    if (!undo) return;
    comp.sections = undo;
    undo = null;
    done = 'Grille précédente rétablie.';
  }
</script>

<details class="gen" {open}>
  <summary><span class="kicker">Générateur</span> Une grille d'accords en un clic</summary>
  <div class="body">
    {#if song}
      <p class="small note">
        Koa ne connaît pas les accords de « {song} » et n'invente pas de « vraie » grille. Pars d'un enchaînement
        courant, lance la chanson en écoute, puis corrige mesure par mesure à l'oreille.
      </p>
    {/if}

    <div class="f">
      <span class="kicker">Tonalité</span>
      <div class="row" role="group" aria-label="Tonalité majeure">
        {#each KEYS.filter((k) => k.mode === 'major') as k}<button class="chip mono" aria-pressed={keyName === k.name} onclick={() => (keyName = k.name)}>{k.name}</button>{/each}
      </div>
      <div class="row" role="group" aria-label="Tonalité mineure">
        {#each KEYS.filter((k) => k.mode === 'minor') as k}<button class="chip mono" aria-pressed={keyName === k.name} onclick={() => (keyName = k.name)}>{k.name}</button>{/each}
      </div>
    </div>

    <label class="f">
      <span class="kicker">Enchaînement</span>
      <select value={preset.id} onchange={(e) => (presetId = e.currentTarget.value)}>
        {#each presets as p}<option value={p.id}>{p.name}</option>{/each}
      </select>
    </label>

    <div class="opts">
      <div class="f">
        <span class="kicker">Changement d'accord</span>
        <div class="row">
          <button class="chip" aria-pressed={rhythm === 'two'} onclick={() => (rhythm = 'two')}>Toutes les 2 mesures</button>
          <button class="chip" aria-pressed={rhythm === 'bar'} onclick={() => (rhythm = 'bar')}>Chaque mesure</button>
          <button class="chip" aria-pressed={rhythm === 'half'} onclick={() => (rhythm = 'half')}>Deux par mesure</button>
        </div>
      </div>
      <div class="f">
        <span class="kicker">Forme</span>
        <div class="row">
          <button class="chip" aria-pressed={structure === 'short'} onclick={() => (structure = 'short')}>Couplet + refrain</button>
          <button class="chip" aria-pressed={structure === 'full'} onclick={() => (structure = 'full')}>Chanson complète, avec pont</button>
        </div>
      </div>
      <div class="f">
        <span class="kicker">Tablature</span>
        <div class="row">
          <button class="chip" aria-pressed={accomp === 'chords'} onclick={() => (accomp = 'chords')}>Accords grattés</button>
          <button class="chip" aria-pressed={accomp === 'arpeggio'} onclick={() => (accomp = 'arpeggio')}>Arpèges écrits</button>
        </div>
      </div>
    </div>

    <div class="f">
      <span class="kicker">Les accords à connaître</span>
      <div class="diagrams">
        {#each chords as ch (ch + comp.instrument)}<ChordDiagram name={ch} size="sm" instrument={comp.instrument} />{/each}
      </div>
    </div>

    <div class="row">
      <button class="btn" onclick={apply}>Générer la grille</button>
      <button class="btn-quiet" onclick={surprise}>Autre idée</button>
      {#if onplay}<button class="btn-quiet" onclick={onplay}>Écouter</button>{/if}
      {#if undo}<button class="btn-quiet" onclick={revert}>Annuler</button>{/if}
    </div>
    <p class="small muted">La grille remplace les parties actuelles ; « Annuler » rétablit la précédente.</p>
    {#if done}<p class="small" role="status">{done}</p>{/if}
  </div>
</details>

<style>
  .gen { border: 1px solid var(--rule-strong); background: var(--paper); }
  summary { cursor: pointer; padding: 0.8rem 1rem; min-height: 44px; font-family: var(--serif); font-size: var(--step-1); display: flex; gap: 0.75rem; align-items: baseline; }
  summary .kicker { font-family: var(--mono); }
  .body { display: grid; gap: 1rem; padding: 0 1rem 1rem; }
  .f { display: grid; gap: 0.35rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; }
  .opts { display: flex; flex-wrap: wrap; gap: 1rem 1.75rem; }
  select { max-width: 340px; min-height: 44px; }
  .diagrams { display: flex; flex-wrap: wrap; gap: 0.75rem; }
  .note { border-left: 3px solid var(--accent); padding-left: 0.75rem; }
</style>
