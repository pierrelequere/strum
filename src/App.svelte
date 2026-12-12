<script lang="ts">
  import { onMount, type Component } from 'svelte';
  import { route, linkHandler, href } from './lib/router';
  import { theme, instrument, setInstrument } from './lib/stores';
  import InstallPrompt from './components/InstallPrompt.svelte';
  import { account } from './lib/google';
  import Home from './pages/Home.svelte';
  import Chords from './pages/Chords.svelte';
  import Songs from './pages/Songs.svelte';
  import Lecteur from './pages/Lecteur.svelte';
  import Bases from './pages/Bases.svelte';
  import Importer from './pages/Importer.svelte';
  import Cours from './pages/Cours.svelte';
  import Catalog from './pages/Catalog.svelte';
  import SongPage from './pages/SongPage.svelte';
  import Exercises from './pages/Exercises.svelte';
  import Tools from './pages/Tools.svelte';
  import Progress from './pages/Progress.svelte';
  import Settings from './pages/Settings.svelte';
  import NotFound from './pages/NotFound.svelte';

  // Toutes les pages dans un seul paquet (~70 Ko compressés) : pas d'attente entre deux pages.
  const pages: Record<string, Component<any>> = {
    home: Home,
    accords: Chords,
    chansons: Songs,
    chanson: SongPage,
    lecteur: Lecteur,
    bases: Bases,
    importer: Importer,
    cours: Cours,
    catalogue: Catalog,
    exercices: Exercises,
    outils: Tools,
    progres: Progress,
    reglages: Settings,
    notfound: NotFound,
  };
  const nav = [
    { name: 'cours', path: '/cours', label: 'Cours' },
    { name: 'chansons', path: '/chansons', label: 'Chansons' },
    { name: 'accords', path: '/accords', label: 'Accords' },
    { name: 'lecteur', path: '/lecteur', label: 'Lecteur' }
  ];
  const titles: Record<string, string> = {
    home: 'Koa — ukulélé et guitare, chanson après chanson',
    accords: 'Accords · Koa', chansons: 'Chansons · Koa', chanson: 'Chanson · Koa', lecteur: 'Lecteur · Koa', bases: 'Les bases · Koa', importer: 'Envoyer à Koa', cours: 'Cours · Koa', catalogue: 'Catalogue · Koa', exercices: 'Exercices · Koa',
    outils: 'Outils · Koa', progres: 'Progrès · Koa', reglages: 'Réglages · Koa', notfound: 'Page introuvable · Koa'
  };

  const Page = $derived(pages[$route.name]);
  $effect(() => {
    document.title = titles[$route.name];
  });

  let headerH = $state(57);
  $effect(() => {
    document.documentElement.style.setProperty('--header-h', headerH + 'px');
  });
  let main: HTMLElement;
  let first = true;
  $effect(() => {
    $route;
    if (first) { first = false; return; }
    // Après une navigation, le focus va au contenu (lecteurs d'écran, clavier).
    queueMicrotask(() => main?.focus({ preventScroll: true }));
  });

  // Mise à jour du service worker : on prévient, on ne force pas.
  let needRefresh = $state(false);
  let offlineReady = $state(false);
  let updateSW: ((reload?: boolean) => Promise<void>) | null = null;
  onMount(async () => {
    $theme;
    if (!import.meta.env.DEV && 'serviceWorker' in navigator) {
      const { registerSW } = await import('virtual:pwa-register');
      updateSW = registerSW({
        onNeedRefresh: () => (needRefresh = true),
        onOfflineReady: () => {
          offlineReady = true;
          setTimeout(() => (offlineReady = false), 6000);
        }
      });
    }
  });
</script>

<svelte:window onclick={linkHandler} />

<a class="skip-link" href="#contenu">Aller au contenu</a>

<header class="top" bind:clientHeight={headerH}>
  <div class="bar">
    <a class="brand" href={href('/')} aria-label="Koa, accueil">
      <svg viewBox="0 0 28 28" width="26" height="26" aria-hidden="true">
        <circle cx="14" cy="15" r="7.5" fill="none" stroke="var(--wood)" stroke-width="2.2" />
        <path d="M11 3v22M13 3v22M15 3v22M17 3v22" stroke="currentColor" stroke-width="0.9" />
      </svg>
      <span>Koa</span>
    </a>
    <div class="inst" role="group" aria-label="Instrument">
      <button aria-pressed={$instrument === 'ukulele'} onclick={() => setInstrument('ukulele')}>Ukulélé</button>
      <button aria-pressed={$instrument === 'guitar'} onclick={() => setInstrument('guitar')}>Guitare</button>
    </div>
    <nav aria-label="Principale">
      <ul>
        {#each nav as n}
          <li>
            <a href={href(n.path)} aria-current={$route.name === n.name || (['chanson', 'catalogue'].includes($route.name) && n.name === 'chansons') || (['exercices', 'progres', 'bases'].includes($route.name) && n.name === 'cours') ? 'page' : undefined}>{n.label}</a>
          </li>
        {/each}
      </ul>
    </nav>
    <div class="icons">
      <a href={href('/outils')} aria-current={$route.name === 'outils' ? 'page' : undefined} aria-label="Accordeur et métronome" title="Accordeur et métronome">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M9 3v8a3 3 0 0 0 6 0V3M12 14v7M8 21h8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
      </a>
      <a href={href('/reglages')} aria-current={$route.name === 'reglages' ? 'page' : undefined} aria-label={$account ? `Réglages et compte (${$account.name})` : 'Réglages'} title="Réglages">
        {#if $account?.picture}<img class="avatar" src={$account.picture} alt="" width="26" height="26" referrerpolicy="no-referrer" />{:else}
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>{/if}
      </a>
    </div>
  </div>
</header>

<main id="contenu" tabindex="-1" bind:this={main}>
  {#key $route.path}
    <Page />
  {/key}
</main>

<footer class="foot">
  <div class="foot-in">
    <p class="small muted">Koa, pour le ukulélé et la guitare. Sans compte, utilisable hors ligne. Chansons du domaine public.</p>
    <InstallPrompt />
  </div>
</footer>

{#if needRefresh}
  <div class="toast" role="status">
    <span>Une nouvelle version de Koa est prête.</span>
    <button class="btn" onclick={() => updateSW?.(true)}>Recharger</button>
    <button class="btn-quiet" onclick={() => (needRefresh = false)}>Plus tard</button>
  </div>
{:else if offlineReady}
  <div class="toast" role="status"><span>Koa est prêt à fonctionner hors ligne.</span></div>
{/if}

<style>
  .top {
    position: sticky; top: 0; z-index: 50;
    background: color-mix(in srgb, var(--paper) 94%, transparent);
    backdrop-filter: saturate(1.1);
    border-bottom: 1px solid var(--rule-strong);
  }
  .bar {
    max-width: 1160px; margin: 0 auto; padding: 0 var(--gutter);
    display: flex; align-items: center; gap: 1.5rem; min-height: 56px;
  }
  .brand {
    display: inline-flex; align-items: center; gap: 0.45rem;
    font: 500 1.5rem/1 var(--serif); font-variation-settings: 'opsz' 72;
    color: var(--ink); text-decoration: none; min-height: 44px; flex: none;
  }
  .avatar { border-radius: 50%; }
  .icons { display: flex; gap: 0.15rem; flex: none; }
  .icons a { display: grid; place-items: center; width: 44px; height: 44px; color: var(--ink-2); }
  .icons a:hover, .icons a[aria-current='page'] { color: var(--ink); }
  .icons a[aria-current='page'] { box-shadow: inset 0 -2px 0 var(--accent); }
  .inst { display: flex; flex: none; border: 1px solid var(--rule-strong); }
  .inst button {
    min-height: 34px; padding: 0 0.7rem; border: 0; background: transparent; color: var(--ink-2);
    font: 500 var(--step--1) / 1 var(--sans); cursor: pointer; position: relative;
    transition: background-color var(--fast) var(--ease), color var(--fast) var(--ease);
  }
  .inst button + button { border-left: 1px solid var(--rule-strong); }
  .inst button[aria-pressed='true'] { background: var(--ink); color: var(--paper); }
  .inst button::after { content: ''; position: absolute; inset: -5px 0; }
  nav { flex: 1; min-width: 0; overflow-x: auto; scrollbar-width: none; }
  nav::-webkit-scrollbar { display: none; }
  ul { list-style: none; margin: 0; padding: 0 1.5rem 0 0; display: flex; gap: 0.2rem; justify-content: flex-end; }
  li { flex: none; }
  nav a {
    display: inline-flex; align-items: center; min-height: 44px; padding: 0 0.6rem;
    color: var(--ink-2); text-decoration: none; font-size: var(--step--1); position: relative;
    transition: color var(--fast) var(--ease);
  }
  nav a:hover { color: var(--ink); }
  nav a[aria-current='page'] { color: var(--ink); }
  nav a[aria-current='page']::after {
    content: ''; position: absolute; left: 0.6rem; right: 0.6rem; bottom: 8px; height: 1px; background: var(--ink);
  }
  @media (max-width: 860px) {
    .bar { flex-wrap: wrap; gap: 0 1rem; padding-top: 0.35rem; }
    .inst { margin-left: auto; }
    nav { flex: 1 1 100%; order: 3; border-top: 1px solid var(--rule); }
    ul { justify-content: flex-start; padding-left: 0; }
    nav a:first-child { padding-left: 0; }
    nav { -webkit-mask-image: linear-gradient(90deg, #000 85%, transparent); mask-image: linear-gradient(90deg, #000 85%, transparent); }
  }
  main { outline: none; min-height: 70vh; }
  .foot { border-top: 1px solid var(--rule); }
  .foot-in {
    max-width: 1160px; margin: 0 auto; padding: 1.5rem var(--gutter) 2.5rem;
    display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; justify-content: space-between;
  }
  .toast {
    position: fixed; left: 50%; bottom: 1rem; transform: translateX(-50%); z-index: 90;
    display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem;
    background: var(--paper); color: var(--ink); border: 1px solid var(--rule-strong);
    padding: 0.6rem 0.75rem 0.6rem 1rem; max-width: calc(100vw - 2rem);
    animation: rise var(--mid) var(--ease);
  }
  @keyframes rise { from { opacity: 0; transform: translate(-50%, 6px); } }
</style>
