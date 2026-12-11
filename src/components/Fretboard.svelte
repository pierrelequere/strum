<script lang="ts">
  // Manche complet, 12 cases. On tape une case : on entend la note et on lit son nom.
  import { playNote } from '../lib/audio';
  import { TUNINGS, stringMidi, midiName, NOTE_NAMES, frNote } from '../lib/theory';
  import { prefs, progress } from '../lib/stores';

  const FRETS = 12;
  const MARKS = [3, 5, 7, 10, 12];
  // Vue tablature : la corde la plus aiguë en haut.
  const inst = $derived($prefs.instrument);
  const STRINGS = $derived(TUNINGS[inst]);
  const rows = $derived(STRINGS.map((_, i) => STRINGS.length - 1 - i));
  const sm = (s: number) => stringMidi(s, $prefs.lowG, inst);

  let last = $state<{ s: number; f: number } | null>(null);
  let mode = $state<'libre' | 'trouve'>('libre');
  let goal = $state<number>(0);
  let found = $state(0);
  let tries = $state(0);
  let feedback = $state('');
  let flash = $state<{ s: number; f: number; ok: boolean } | null>(null);
  const ROUNDS = 10;

  const lefty = $derived($prefs.lefty);
  const cols = $derived(lefty ? [...Array(FRETS + 1).keys()].reverse() : [...Array(FRETS + 1).keys()]);

  function tapCell(s: number, f: number) {
    const midi = sm(s) + f;
    playNote(midi, 0, 0.85);
    last = { s, f };
    if (mode === 'trouve') {
      const ok = midi % 12 === goal;
      tries++;
      flash = { s, f, ok };
      if (ok) {
        found++;
        feedback = `Oui, ${frNote(NOTE_NAMES[goal])}. `;
        if (tries >= ROUNDS) return finish();
        setTimeout(newGoal, 600);
      } else {
        const n = midiName(midi);
        feedback = `Ça, c'est ${n.fr}. Cherche encore ${frNote(NOTE_NAMES[goal])}.`;
        if (tries >= ROUNDS) finish();
      }
    }
  }
  function newGoal() {
    let g = Math.floor(Math.random() * 12);
    if (g === goal) g = (g + 5) % 12;
    goal = g;
    flash = null;
  }
  function startFind() {
    mode = 'trouve';
    found = 0;
    tries = 0;
    feedback = '';
    newGoal();
  }
  function finish() {
    feedback = `Fini : ${found} trouvées en ${ROUNDS} essais.`;
    progress.update((p) => ({ ...p, findNoteBest: Math.max(p.findNoteBest, found) }));
    mode = 'libre';
  }
  const lastName = $derived(last ? midiName(sm(last.s) + last.f) : null);
</script>

<div class="fb">
  <div class="bar">
    <div class="row" role="group" aria-label="Mode">
      <button class="chip" aria-pressed={mode === 'libre'} onclick={() => { mode = 'libre'; feedback = ''; flash = null; }}>Libre</button>
      <button class="chip" aria-pressed={mode === 'trouve'} onclick={startFind}>Trouve la note</button>
    </div>
    <p class="say" aria-live="polite">
      {#if mode === 'trouve'}
        <span class="kicker">Essai {Math.min(tries + 1, ROUNDS)}/{ROUNDS} · trouvées {found}</span>
        <span class="goal">Trouve un <strong>{frNote(NOTE_NAMES[goal])}</strong> <span class="mono muted">({NOTE_NAMES[goal]})</span></span>
      {:else if lastName}
        <span class="goal">{lastName.fr} <span class="mono muted">{lastName.letter}{lastName.octave}</span></span>
      {:else}
        <span class="muted">Touche une case pour entendre sa note.</span>
      {/if}
    </p>
  </div>
  {#if feedback}<p class="small fbk">{feedback}{#if mode === 'libre' && $progress.findNoteBest} Record : {$progress.findNoteBest}/{ROUNDS}.{/if}</p>{/if}

  <div class="scroll">
    <table class="neck" class:lefty>
      <caption class="visually-hidden">Manche ({inst === 'guitar' ? 'guitare' : 'ukulélé'}), 12 cases</caption>
      <thead>
        <tr>
          <th scope="col"><span class="visually-hidden">Corde</span></th>
          {#each cols as f}<th scope="col" class="mono fnum">{f === 0 ? 'vide' : f}</th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each rows as s}
          <tr>
            <th scope="row" class="mono sname">{STRINGS[s].name}</th>
            {#each cols as f}
              {@const midi = sm(s) + f}
              {@const n = midiName(midi)}
              <td class:open={f === 0} class:nut={(f === 0 && !lefty) || (f === 0 && lefty)}>
                <button
                  class="cell"
                  class:hit={flash && flash.s === s && flash.f === f}
                  class:good={flash && flash.s === s && flash.f === f && flash.ok}
                  class:cur={mode === 'libre' && last && last.s === s && last.f === f}
                  onclick={() => tapCell(s, f)}
                  aria-label={mode === 'trouve' ? `Corde ${STRINGS[s].fr}, case ${f}` : `Corde ${STRINGS[s].fr}, case ${f} : ${n.fr}`}
                >
                  {#if mode === 'libre'}<span class="nn">{n.letter}</span>{/if}
                </button>
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
      <tfoot>
        <tr>
          <td></td>
          {#each cols as f}<td class="mark" aria-hidden="true">{MARKS.includes(f) ? (f === 12 ? '••' : '•') : ''}</td>{/each}
        </tr>
      </tfoot>
    </table>
  </div>
</div>

<style>
  .fb { display: grid; gap: 0.75rem; }
  .bar { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.75rem; align-items: center; }
  .row { display: flex; gap: 0.4rem; flex-wrap: wrap; }
  .say { display: grid; justify-items: end; min-height: 3rem; }
  .goal { font-family: var(--serif); font-size: var(--step-2); line-height: 1.1; }
  .fbk { color: var(--ink-2); }
  .scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; border-top: 1px solid var(--rule); padding-top: 0.5rem; }
  .neck { border-collapse: collapse; min-width: 720px; width: 100%; }
  .neck.lefty { direction: ltr; }
  th { font-weight: 400; }
  .fnum { font-size: 0.7rem; color: var(--ink-2); padding-bottom: 0.35rem; }
  .sname { color: var(--ink-2); font-size: 0.8rem; padding-right: 0.4rem; width: 1.5rem; }
  td { padding: 0; border-right: 2px solid var(--ink); position: relative; height: 46px; }
  td.open { border-right: 6px solid var(--ink); width: 52px; }
  .lefty td { border-right: 0; border-left: 2px solid var(--ink); }
  .lefty td.open { border-left: 6px solid var(--ink); }
  tbody td::before { content: ''; position: absolute; left: 0; right: 0; top: 50%; border-top: 1.2px solid var(--ink); pointer-events: none; }
  tfoot td { border: 0; height: auto; text-align: center; color: var(--wood); font-size: 0.8rem; letter-spacing: 0.2em; }
  .cell {
    position: relative; z-index: 1; width: 100%; height: 46px; min-width: 44px; border: 0; background: transparent; cursor: pointer;
    display: flex; align-items: center; justify-content: center;
  }
  .nn {
    font: 500 0.72rem var(--mono); color: var(--ink-2); background: var(--paper);
    padding: 0 0.25rem; opacity: 0; transition: opacity var(--fast) var(--ease);
  }
  .cell:hover .nn, .cell:focus-visible .nn, .cell.cur .nn { opacity: 1; }
  .cell.cur .nn { color: var(--paper); background: var(--ink); border-radius: 9px; padding: 0.15rem 0.4rem; }
  .cell.hit::after { content: ''; width: 20px; height: 20px; border-radius: 50%; background: var(--accent); position: absolute; }
  .cell.good::after { background: var(--f3); }
</style>
