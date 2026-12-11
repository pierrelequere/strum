<script lang="ts">
  import { theme, chooseTheme, prefs, progress, setInstrument, type ThemeName } from '../lib/stores';
  import { wipeAll } from '../lib/db';
  import ChordDiagram from '../components/ChordDiagram.svelte';
  import GoogleAccount from '../components/GoogleAccount.svelte';

  const THEMES: { id: ThemeName; name: string; desc: string; paper: string; ink: string; accent: string; wood: string }[] = [
    { id: 'carnet', name: 'Carnet', desc: 'Crème et encre. Le thème par défaut.', paper: '#F4EFE6', ink: '#1C1A17', accent: '#B5452E', wood: '#A0522D' },
    { id: 'nuit', name: 'Nuit', desc: 'Brun très sombre, texte crème, accent ambre. Pour jouer tard.', paper: '#16130F', ink: '#EFE6D6', accent: '#E0A040', wood: '#C9814F' },
    { id: 'plage', name: 'Plage 1962', desc: 'Sable et turquoise passé, comme une vieille pochette.', paper: '#E9DFC9', ink: '#2A2823', accent: '#2C6E6A', wood: '#9C6B43' }
  ];
  let confirmWipe = $state(false);
  let msg = $state('');

  function exportData() {
    const data = JSON.stringify({ app: 'koa', version: 1, exported: new Date().toISOString(), prefs: $prefs, progress: $progress }, null, 2);
    const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'koa-progression.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importData(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data?.app !== 'koa') throw new Error();
      if (data.prefs) prefs.update((p) => ({ ...p, ...data.prefs }));
      if (data.progress) progress.update((p) => ({ ...p, ...data.progress }));
      msg = 'Progression restaurée.';
    } catch {
      msg = 'Ce fichier ne vient pas de Koa.';
    }
  }
  async function wipe() {
    await wipeAll();
    try { localStorage.removeItem('koa-theme'); localStorage.removeItem('koa-install-dismissed'); } catch { /* rien */ }
    location.reload();
  }
</script>

<div class="page">
  <header class="page-head">
    <h1>Réglages</h1>
    <p class="lede">Tout est enregistré sur cet appareil. Le compte Google est facultatif : il sert seulement à retrouver tes données sur tes autres appareils.</p>
  </header>

  <section class="section" id="compte" aria-labelledby="t-acct">
    <div class="section-title"><h2 id="t-acct">Compte</h2></div>
    <GoogleAccount />
  </section>

  <section class="section" aria-labelledby="t-inst">
    <div class="section-title"><h2 id="t-inst">Instrument</h2></div>
    <div class="row" role="radiogroup" aria-labelledby="t-inst">
      <label class="check"><input type="radio" name="inst" checked={$prefs.instrument === 'ukulele'} onchange={() => setInstrument('ukulele')} /> Ukulélé (G C E A)</label>
      <label class="check"><input type="radio" name="inst" checked={$prefs.instrument === 'guitar'} onchange={() => setInstrument('guitar')} /> Guitare (E A D G B E)</label>
    </div>
    <p class="small muted">Les accords, les chansons, l'accordeur et ta progression suivent l'instrument choisi. Chaque instrument garde sa propre progression.</p>
  </section>

  <section class="section" aria-labelledby="t-theme">
    <div class="section-title"><h2 id="t-theme">Thème</h2></div>
    <div class="themes" role="radiogroup" aria-labelledby="t-theme">
      {#each THEMES as t}
        <label class="theme" class:on={$theme === t.id}>
          <input type="radio" name="theme" value={t.id} checked={$theme === t.id} onchange={() => chooseTheme(t.id)} class="visually-hidden" />
          <span class="swatch" style="background:{t.paper};color:{t.ink}" aria-hidden="true">
            <span class="sw-title" style="font-family:var(--serif)">Aa</span>
            <span class="sw-line" style="background:{t.ink}"></span>
            <span class="sw-dots"><i style="background:{t.wood}"></i><i style="background:{t.accent}"></i></span>
          </span>
          <span class="t-name">{t.name}</span>
          <span class="small muted">{t.desc}</span>
        </label>
      {/each}
    </div>
  </section>

  <details class="adv">
  <summary><span class="adv-t">Plus d'options</span> <span class="small muted">gaucher, sol grave, décompte, tempo…</span></summary>
  <section class="section" aria-labelledby="t-play">
    <div class="section-title"><h2 id="t-play">Jeu</h2></div>
    <div class="opts">
      <div class="opt">
        <label class="check"><input type="checkbox" checked={$prefs.lefty} onchange={(e) => prefs.update((p) => ({ ...p, lefty: e.currentTarget.checked }))} /> Gaucher</label>
        <p class="small muted">Les diagrammes, la vue main et le manche sont inversés gauche-droite.</p>
      </div>
      {#if $prefs.instrument === 'ukulele'}
      <div class="opt">
        <label class="check"><input type="checkbox" checked={$prefs.lowG} onchange={(e) => prefs.update((p) => ({ ...p, lowG: e.currentTarget.checked }))} /> Sol grave (low G)</label>
        <p class="small muted">Si ta corde de Sol sonne une octave plus bas. Change le son des accords et l'accordeur.</p>
      </div>
      {/if}
      <div class="opt">
        <label class="check"><input type="checkbox" checked={$prefs.countIn} onchange={(e) => prefs.update((p) => ({ ...p, countIn: e.currentTarget.checked }))} /> Décompte d'une mesure avant de jouer</label>
      </div>
      <div class="opt">
        <label class="check"><input type="checkbox" checked={$prefs.metronomeInPlayer} onchange={(e) => prefs.update((p) => ({ ...p, metronomeInPlayer: e.currentTarget.checked }))} /> Métronome activé dans le lecteur</label>
      </div>
      <div class="opt">
        <label class="check"><input type="checkbox" checked={$prefs.handView} onchange={(e) => prefs.update((p) => ({ ...p, handView: e.currentTarget.checked }))} /> Vue main par défaut dans le dictionnaire</label>
      </div>
      <div class="opt tempo">
        <label for="tp" class="kicker">Tempo de départ du lecteur : <span class="mono">{$prefs.tempoPct} %</span></label>
        <input id="tp" type="range" min="40" max="100" step="5" value={$prefs.tempoPct} oninput={(e) => prefs.update((p) => ({ ...p, tempoPct: Number(e.currentTarget.value) }))} />
        <p class="small muted">On apprend plus vite lentement. 70 % est un bon début.</p>
      </div>
    </div>
    <div class="preview">
      <ChordDiagram name="F" size="md" showFr caption="Aperçu avec tes réglages" />
    </div>
  </section>

  </details>

  <section class="section" aria-labelledby="t-data">
    <div class="section-title"><h2 id="t-data">Tes données</h2></div>
    <div class="row">
      <button class="btn-quiet" onclick={exportData}>Exporter ma progression</button>
      <label class="btn-quiet file">Restaurer une sauvegarde<input type="file" accept="application/json,.json" onchange={importData} /></label>
      {#if !confirmWipe}
        <button class="btn-quiet" onclick={() => (confirmWipe = true)}>Tout effacer…</button>
      {:else}
        <span class="warn small">Progression, records et chansons importées seront effacés. Sûr ?</span>
        <button class="btn" onclick={wipe}>Oui, tout effacer</button>
        <button class="btn-quiet" onclick={() => (confirmWipe = false)}>Non</button>
      {/if}
    </div>
    {#if msg}<p class="small" role="status">{msg}</p>{/if}
  </section>
</div>

<style>
  .adv { border-top: 1px solid var(--rule-strong); }
  .adv summary { cursor: pointer; min-height: 56px; display: flex; align-items: center; gap: 0.75rem; }
  .adv-t { font: 600 var(--step-1) var(--serif); }
  .themes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); gap: 1.5rem; }
  .theme { display: grid; gap: 0.4rem; cursor: pointer; padding-bottom: 0.75rem; border-bottom: 2px solid transparent; transition: border-color var(--fast) var(--ease); }
  .theme.on { border-bottom-color: var(--ink); }
  .theme:focus-within { outline: 2px solid var(--accent); outline-offset: 4px; }
  .swatch { position: relative; height: 120px; border: 1px solid var(--rule); display: block; padding: 0.9rem; overflow: hidden; }
  .sw-title { font-size: 2.2rem; line-height: 1; display: block; }
  .sw-line { display: block; height: 1px; margin-top: 0.8rem; width: 70%; }
  .sw-dots { position: absolute; right: 0.9rem; bottom: 0.9rem; display: flex; gap: 0.35rem; }
  .sw-dots i { width: 18px; height: 18px; border-radius: 50%; display: block; }
  .t-name { font-family: var(--serif); font-size: var(--step-1); }
  .opts { display: grid; gap: 0.5rem; max-width: 640px; }
  .opt { padding: 0.5rem 0; border-bottom: 1px solid var(--rule); }
  .opt p { margin-left: 1.95rem; margin-bottom: 0.4rem; }
  .check { display: inline-flex; align-items: center; gap: 0.6rem; min-height: 44px; }
  .tempo { display: grid; gap: 0.25rem; padding-top: 1rem; }
  .tempo p { margin-left: 0; }
  .preview { margin-top: 1.5rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .file { position: relative; overflow: hidden; }
  .file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .warn { color: var(--accent-text); }
</style>
