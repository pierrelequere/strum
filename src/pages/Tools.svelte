<script lang="ts">
  import Tuner from '../components/Tuner.svelte';
  import MetronomeTool from '../components/MetronomeTool.svelte';
  import Fretboard from '../components/Fretboard.svelte';
</script>

<div class="page">
  <header class="page-head">
    <div>
      <span class="num">Établi</span>
      <h1>Outils</h1>
    </div>
    <p class="lede">Un ukulélé désaccordé rend tout le monde triste. Commence par là.</p>
  </header>

  <nav class="toc small" aria-label="Outils">
    <a href="#accordeur"><span class="num">01</span> Accordeur</a>
    <a href="#metronome"><span class="num">02</span> Métronome</a>
    <a href="#manche"><span class="num">03</span> Manche</a>
  </nav>

  <section id="accordeur" class="section" aria-labelledby="t-acc">
    <div class="section-title"><span class="num">01</span><h2 id="t-acc">Accordeur</h2></div>
    <Tuner />
  </section>

  <section id="metronome" class="section" aria-labelledby="t-met">
    <div class="section-title"><span class="num">02</span><h2 id="t-met">Métronome</h2></div>
    <MetronomeTool />
  </section>

  <section id="manche" class="section" aria-labelledby="t-man">
    <div class="section-title"><span class="num">03</span><h2 id="t-man">Manche</h2></div>
    <p class="muted intro">Douze cases, quatre cordes. Les noms apparaissent au survol ; en mode « trouve la note », à toi de jouer.</p>
    <Fretboard />
  </section>
</div>

<style>
  .toc { display: flex; flex-wrap: wrap; gap: 0.25rem 1.5rem; margin-bottom: 1rem; }
  .toc a { color: var(--ink); text-decoration: none; min-height: 44px; display: inline-flex; align-items: center; gap: 0.5rem; }
  .toc a:hover { text-decoration: underline; }
  .intro { max-width: 60ch; margin-bottom: 1rem; }
</style>
