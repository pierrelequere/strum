// Catalogue : des titres et des artistes (des faits, libres de droits), jamais de paroles.
// Pour les paroles, Koa renvoie vers des sites qui ont les licences, sans rien copier ni stocker.

export interface CatalogSong {
  title: string;
  artist: string;
  lang: 'fr' | 'en';
  grid?: string; // identifiant d'une grille d'accords Koa, s'il y en a une
}

const FR: [string, string][] = [
  ['Les Champs-Élysées', 'Joe Dassin'], ["L'Été indien", 'Joe Dassin'], ['La Bohème', 'Charles Aznavour'],
  ['Emmenez-moi', 'Charles Aznavour'], ["Je m'voyais déjà", 'Charles Aznavour'], ["Comme d'habitude", 'Claude François'],
  ['Le Sud', 'Nino Ferrer'], ['Santiano', 'Hugues Aufray'], ['Céline', 'Hugues Aufray'], ['La Javanaise', 'Serge Gainsbourg'],
  ['Le Poinçonneur des Lilas', 'Serge Gainsbourg'], ["Les Copains d'abord", 'Georges Brassens'],
  ['La Mauvaise Réputation', 'Georges Brassens'], ["Chanson pour l'Auvergnat", 'Georges Brassens'], ['Les Passantes', 'Georges Brassens'],
  ['Le Petit Bonheur', 'Félix Leclerc'], ["Quand on n'a que l'amour", 'Jacques Brel'], ['Ne me quitte pas', 'Jacques Brel'],
  ['La Vie en rose', 'Édith Piaf'], ['Non, je ne regrette rien', 'Édith Piaf'], ["L'Hymne à l'amour", 'Édith Piaf'],
  ["L'Aventurier", 'Indochine'], ["J'ai demandé à la lune", 'Indochine'], ['Foule sentimentale', 'Alain Souchon'],
  ['La Ballade des gens heureux', 'Gérard Lenorman'], ["Il est cinq heures, Paris s'éveille", 'Jacques Dutronc'],
  ['Les Lacs du Connemara', 'Michel Sardou'], ['Je te promets', 'Johnny Hallyday'], ['Allumer le feu', 'Johnny Hallyday'],
  ['Quelque chose de Tennessee', 'Johnny Hallyday'], ['Mistral gagnant', 'Renaud'], ['Dès que le vent soufflera', 'Renaud'],
  ['Lettre à France', 'Michel Polnareff'], ['Le vent nous portera', 'Noir Désir'], ['Je veux', 'Zaz'], ['On ira', 'Zaz'],
  ['Elle me dit', 'Mika'], ['Papaoutai', 'Stromae'], ['Alors on danse', 'Stromae'], ['Formidable', 'Stromae'],
  ['Tous les mêmes', 'Stromae'], ['Dernière danse', 'Indila'], ['Je vole', 'Louane'], ['Avenir', 'Louane'],
  ['Balance ton quoi', 'Angèle'], ['Tout oublier', 'Angèle'], ["Bruxelles je t'aime", 'Angèle'], ['Ta reine', 'Angèle'],
  ['La Grenade', 'Clara Luciani'], ['Le Reste', 'Clara Luciani'], ['Tout le bonheur du monde', 'Sinsemilia'],
  ['Les Démons de minuit', 'Images'], ['Sur ma route', 'Black M'], ["Je l'aime à mourir", 'Francis Cabrel'],
  ['Petite Marie', 'Francis Cabrel'], ['La Corrida', 'Francis Cabrel'], ['Le lion est mort ce soir', 'Henri Salvador'],
  ["Jardin d'hiver", 'Henri Salvador'], ['Fais-moi une place', 'Julien Clerc'], ['Ma préférence', 'Julien Clerc'],
  ['Les Mots bleus', 'Christophe'], ['Aline', 'Christophe'], ['La Groupie du pianiste', 'Michel Berger'],
  ['Le Chanteur', 'Daniel Balavoine'], ["L'Aziza", 'Daniel Balavoine'], ["J'envoie valser", 'Zazie']
];

const EN: [string, string, string?][] = [
  ['Wonderwall', 'Oasis'], ['Hallelujah', 'Leonard Cohen'], ['Let It Be', 'The Beatles', 'let-it-be'], ['Hey Jude', 'The Beatles'],
  ['Yellow Submarine', 'The Beatles'], ['Stand by Me', 'Ben E. King', 'stand-by-me'], ["I'm Yours", 'Jason Mraz', 'i-m-yours'],
  ['Riptide', 'Vance Joy'], ['Somewhere Over the Rainbow', 'Israel Kamakawiwoʻole', 'somewhere-over-the-rainbow'],
  ['Hey, Soul Sister', 'Train'], ['Count on Me', 'Bruno Mars'], ['Perfect', 'Ed Sheeran'], ['Shape of You', 'Ed Sheeran'],
  ['Thinking Out Loud', 'Ed Sheeran'], ['Photograph', 'Ed Sheeran'], ["Knockin' on Heaven's Door", 'Bob Dylan'],
  ["Blowin' in the Wind", 'Bob Dylan'], ['The House of the Rising Sun', 'The Animals'], ['Wish You Were Here', 'Pink Floyd'],
  ['Hotel California', 'Eagles'], ['Take Me Home, Country Roads', 'John Denver'], ['Leaving on a Jet Plane', 'John Denver'],
  ['Three Little Birds', 'Bob Marley & The Wailers'], ['Redemption Song', 'Bob Marley & The Wailers'],
  ['No Woman, No Cry', 'Bob Marley & The Wailers'], ['Have You Ever Seen the Rain', 'Creedence Clearwater Revival'],
  ['Bad Moon Rising', 'Creedence Clearwater Revival'], ['Sweet Home Alabama', 'Lynyrd Skynyrd'], ['Wild World', 'Cat Stevens'],
  ['Father and Son', 'Cat Stevens'], ['Imagine', 'John Lennon'], ['Zombie', 'The Cranberries'], ['Creep', 'Radiohead'],
  ['Losing My Religion', 'R.E.M.'], ['Wonderful Tonight', 'Eric Clapton'], ['Tears in Heaven', 'Eric Clapton'],
  ['Viva la Vida', 'Coldplay'], ['Yellow', 'Coldplay'], ['The Scientist', 'Coldplay'], ['Let Her Go', 'Passenger'],
  ['Hey There Delilah', "Plain White T's"], ['Budapest', 'George Ezra'], ['Shotgun', 'George Ezra'], ['7 Years', 'Lukas Graham'],
  ['Jolene', 'Dolly Parton'], ['Ring of Fire', 'Johnny Cash'], ["Can't Help Falling in Love", 'Elvis Presley'],
  ['Brown Eyed Girl', 'Van Morrison'], ["Free Fallin'", 'Tom Petty'], ['Ho Hey', 'The Lumineers'],
  ['Banana Pancakes', 'Jack Johnson'], ['Upside Down', 'Jack Johnson'], ['Better Together', 'Jack Johnson'], ['Rude', 'MAGIC!'],
  ['Dreams', 'Fleetwood Mac'], ['Landslide', 'Fleetwood Mac'], ['Africa', 'Toto'], ['Stay with Me', 'Sam Smith'],
  ['Someone Like You', 'Adele']
];

export const CATALOG: CatalogSong[] = [
  ...FR.map(([title, artist]) => ({ title, artist, lang: 'fr' as const })),
  ...EN.map(([title, artist, grid]) => ({ title, artist, lang: 'en' as const, grid }))
];

/** Les sites de paroles vers lesquels Koa renvoie. Koa n'en lit ni n'en garde rien. */
export interface LyricsSite {
  name: string;
  url: (s: { title: string; artist: string }) => string;
}
const q = (s: { title: string; artist: string }) => encodeURIComponent(`${s.title} ${s.artist}`);
export const LYRICS_SITES: LyricsSite[] = [
  // Paroles.net n'a pas d'adresse de recherche publique stable : on passe par la recherche
  // « directe » de DuckDuckGo (le « \ »), qui ouvre la première page trouvée sur paroles.net.
  { name: 'Paroles.net', url: (s) => `https://duckduckgo.com/?q=${encodeURIComponent('\\ site:paroles.net ' + s.title + ' ' + s.artist)}` },
  { name: 'Genius', url: (s) => `https://genius.com/search?q=${q(s)}` },
  { name: 'Musixmatch', url: (s) => `https://www.musixmatch.com/search/${q(s)}` }
];
export const listenUrl = (s: { title: string; artist: string }) => `https://www.youtube.com/results?search_query=${q(s)}`;

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Le grand catalogue : les titres entrés dans le top 3 du Billboard Hot 100 depuis 1958
 * (données publiques du projet utdata/rwd-billboard-data, licence MIT), chargé à la demande
 * et mis en cache pour le mode hors ligne. Uniquement des titres, des artistes et des années.
 */
export interface FullSong extends CatalogSong {
  year?: number;
}
let full: Promise<FullSong[]> | null = null;
export function loadCatalog(): Promise<FullSong[]> {
  if (full) return full;
  full = fetch(import.meta.env.BASE_URL + 'catalogue-en.json')
    .then((r) => (r.ok ? (r.json() as Promise<[string, string, number][]>) : []))
    .catch(() => [] as [string, string, number][])
    .then((rows) => {
      const seen = new Set(CATALOG.map((c) => norm(c.title + '|' + c.artist)));
      const extra: FullSong[] = [];
      for (const [title, artist, year] of rows) {
        const k = norm(title + '|' + artist);
        if (seen.has(k)) continue;
        seen.add(k);
        extra.push({ title, artist, year, lang: 'en' });
      }
      return [...CATALOG, ...extra];
    });
  return full;
}
export function filterSongs(list: FullSong[], query: string, lang: 'all' | 'fr' | 'en' = 'all'): FullSong[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  return list.filter((s) => (lang === 'all' || s.lang === lang) && words.every((w) => norm(s.title + ' ' + s.artist + ' ' + (s.year ?? '')).includes(w)));
}
