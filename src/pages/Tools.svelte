<script lang="ts">
  import Tuner from '../components/Tuner.svelte';
  import MetronomeTool from '../components/MetronomeTool.svelte';
  import Fretboard from '../components/Fretboard.svelte';
</script>

<div class="page">
  <header class="page-head">
    <h1>Outils</h1>
  </header>

  <nav class="toc small" aria-label="Outils">
    <a href="#accordeur">Accordeur</a>
    <a href="#metronome">Métronome</a>
    <a href="#manche">Manche</a>
  </nav>

  <section id="accordeur" class="section" aria-labelledby="t-acc">
    <div class="section-title"><h2 id="t-acc">Accordeur</h2></div>
    <Tuner />
  </section>

  <section id="metronome" class="section" aria-labelledby="t-met">
    <div class="section-title"><h2 id="t-met">Métronome</h2></div>
    <MetronomeTool />
  </section>

  <section id="manche" class="section" aria-labelledby="t-man">
    <div class="section-title"><h2 id="t-man">Manche</h2></div>
    <p class="muted intro">Touche une case pour entendre la note. En mode « Trouve la note », Koa te donne un nom de note et tu la cherches sur le manche.</p>
    <Fretboard />
  </section>
</div>

<style>
  .toc { display: flex; flex-wrap: wrap; gap: 0.25rem 1.5rem; margin-bottom: 1rem; }
  .toc a { color: var(--ink); text-decoration: none; min-height: 44px; display: inline-flex; align-items: center; gap: 0.5rem; }
  .toc a:hover { text-decoration: underline; }
  .intro { max-width: 60ch; margin-bottom: 1rem; }
</style>
