// Routeur minimal : vraies adresses (/chansons, /chanson/:id…), sans dépendance.
import { writable } from 'svelte/store';

const BASE = import.meta.env.BASE_URL.replace(/\/$/, ''); // '' ou '/koa'

export interface Route {
  name: 'home' | 'accords' | 'chansons' | 'chanson' | 'catalogue' | 'lecteur' | 'bases' | 'cours' | 'importer' | 'exercices' | 'outils' | 'progres' | 'reglages' | 'notfound';
  params: Record<string, string>;
  query: URLSearchParams;
  path: string;
}

function match(pathname: string, search: string): Route {
  let path = pathname.startsWith(BASE) ? pathname.slice(BASE.length) : pathname;
  path = '/' + path.replace(/^\/+|\/+$/g, '');
  const query = new URLSearchParams(search);
  const seg = path.split('/').filter(Boolean).map(decodeURIComponent);
  const r = (name: Route['name'], params: Record<string, string> = {}): Route => ({ name, params, query, path });
  if (seg.length === 0) return r('home');
  if (seg.length === 2 && seg[0] === 'chanson') return r('chanson', { id: seg[1] });
  if (seg.length === 1 && seg[0] === 'studio') return r('lecteur'); // ancienne adresse
  if (seg[0] === 'cours' && seg.length <= 2) return r('cours', { id: seg[1] ?? '' });
  if (seg.length === 1 && ['accords', 'chansons', 'catalogue', 'lecteur', 'bases', 'importer', 'exercices', 'outils', 'progres', 'reglages'].includes(seg[0])) {
    return r(seg[0] as Route['name']);
  }
  return r('notfound');
}

export const route = writable<Route>(match(location.pathname, location.search));

export function href(path: string): string {
  return BASE + path;
}

export function navigate(path: string, replace = false): void {
  const url = href(path);
  if (replace) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
  const u = new URL(url, location.origin);
  route.set(match(u.pathname, u.search));
  if (!replace) window.scrollTo({ top: 0 });
}

addEventListener('popstate', () => route.set(match(location.pathname, location.search)));

/** Intercepte les liens internes pour éviter les rechargements. */
export function linkHandler(e: MouseEvent): void {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = (e.target as HTMLElement).closest('a');
  if (!a || a.target || a.hasAttribute('download')) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || !url.pathname.startsWith(BASE + '/') && url.pathname !== BASE) return;
  if (/\.[a-z0-9]+$/i.test(url.pathname)) return; // fichiers
  e.preventDefault();
  const path = url.pathname.slice(BASE.length) + url.search;
  if (path + url.hash !== location.pathname.slice(BASE.length) + location.search) navigate(path || '/');
  if (url.hash) document.getElementById(url.hash.slice(1))?.scrollIntoView();
}
