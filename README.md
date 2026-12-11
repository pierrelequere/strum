# Koa

Apprendre le ukulélé ou la guitare avec de vraies chansons. Site web installable (PWA), utilisable hors ligne, sans compte ni serveur.

Un sélecteur **Ukulélé / Guitare** en haut de chaque page change tout : diagrammes (4 ou 6 cordes), son, accordeur, manche, chansons, exercices. Chaque instrument garde sa propre progression.

- **Accords** : 192 accords par instrument (12 fondamentales × 16 couleurs), dessinés en SVG comme dans une vieille méthode imprimée. Au clic, l'accord est joué corde par corde puis gratté (synthèse Karplus-Strong, aucun fichier audio). Mode gaucher, Sol grave (ukulélé), vue « main ».
- **Chansons** : 8 chansons du domaine public, plus 4 grilles de chansons récentes auxquelles tu ajoutes tes propres paroles (elles restent sur l'appareil), au format ChordPro, classées par difficulté pour chaque instrument. À la guitare, elles démarrent dans la tonalité la plus simple (sans barré), la tonalité d'origine reste à un clic. Import de tes propres chansons (texte collé ou fichier `.cho`).
- **Lecteur** : accords au-dessus des syllabes, défilement au tempo, accord en cours et suivant en grand, compte à rebours avant chaque changement, tempo de 40 % à 100 %, boucle sur un passage, transposition avec suggestion de la tonalité la plus facile, écran « Ce qu'il te faut », écran maintenu allumé (Wake Lock).
- **Exercices** : changement éclair (record par paire), rythmiques en flèches avec métronome visuel et sonore, quiz au diagramme ou à l'oreille.
- **Outils** : accordeur au micro (G C E A ou E A D G B E, autocorrélation, aiguille SVG), métronome précis (planifié sur l'horloge audio), manche de 12 cases avec mode « trouve la note ».
- **Studio** : compose tes chansons (accords, paroles, tablature), écoute-les, exporte-les en ChordPro ou en tablature texte.
- **Progrès** : chemin dessiné à la main, chaque chanson apprise ouvre la suivante. Pas de points ni de badges.
- **Thèmes** : Carnet (défaut), Nuit, Plage 1962. Mémorisés dans `localStorage`, `prefers-color-scheme` respecté au premier lancement.

Lighthouse (mobile, build de production) : 95 à 100 en performance, 100 en accessibilité, bonnes pratiques et SEO, sur les 8 pages.

## Démarrer

Il faut Node.js 20 ou plus récent.

```bash
npm install
npm run dev        # http://localhost:5173
```

```bash
npm run build      # vérification TypeScript (svelte-check) puis build dans dist/
npm run preview    # sert dist/ sur http://localhost:4173, service worker compris
```

Le service worker n'est actif qu'en build de production (`npm run build` puis `npm run preview`), pas en `npm run dev`.

## Déployer

### Netlify

1. Pousse le dossier sur GitHub, GitLab ou Bitbucket.
2. Sur Netlify : **Add new site → Import an existing project**, choisis le dépôt.
3. Les réglages sont lus dans `netlify.toml` (commande `npm run build`, dossier `dist`, redirections et en-têtes). Clique sur **Deploy**.

Sans dépôt : `npm run build`, puis glisse le dossier `dist/` sur https://app.netlify.com/drop. Le fichier `public/_redirects` (copié dans `dist/`) garde les adresses comme `/chansons` valides au rechargement.

### Vercel

1. Sur Vercel : **Add New → Project**, importe le dépôt.
2. Framework : *Vite* (détecté). Les réglages sont dans `vercel.json`. Clique sur **Deploy**.

En ligne de commande : `npx vercel` puis `npx vercel --prod`.

### GitHub Pages (dans un sous-dossier)

Koa peut vivre dans un sous-dossier grâce à la variable `BASE` :

```bash
npm run build:gh   # BASE=/strum/ et copie index.html en 404.html
```

Publie ensuite le contenu de `dist/` sur la branche `main` du dépôt `strum` (le code source vit sur la branche `source`). Le site est sur `https://pierrelequere.github.io/strum/`. Pour un autre nom de dépôt, change `/strum/` dans le script `build:gh` du `package.json`. Sous Windows, lance plutôt `set BASE=/strum/&& npx vite build` puis copie `dist/index.html` en `dist/404.html`.

## Structure

```
koa/
├── index.html                 page unique, thème appliqué avant l'affichage
├── vite.config.ts             Vite, Svelte, PWA (manifest + Workbox), préchargement des polices
├── netlify.toml / vercel.json déploiement
├── public/                    favicon.svg, icônes PNG (192, 512, maskable), robots.txt, _redirects
├── scripts/                   SVG sources des icônes + icons.mjs pour les régénérer
└── src/
    ├── main.ts / App.svelte   point d'entrée, en-tête, routeur, mises à jour du service worker
    ├── styles/                fonts.css (woff2 auto-hébergés), base.css (thèmes en variables)
    ├── lib/
    │   ├── theory.ts          notes, accords, doigtés (livre + recherche automatique), transposition
    │   ├── chordpro.ts        lecture du ChordPro, minutage, difficulté, tonalité la plus facile
    │   ├── audio.ts           Karplus-Strong, grattage, clics, métronome planifié
    │   ├── pitch.ts           détection de hauteur par autocorrélation
    │   ├── db.ts              IndexedDB (réglages, progression, chansons importées)
    │   ├── stores.ts          état partagé, thème, chemin de progression
    │   └── router.ts          routeur sans dépendance, compatible sous-dossier
    ├── components/            ChordDiagram, HandView, SongPlayer, Tuner, MetronomeTool,
    │                          Fretboard, Scribble (annotations tracées), InstallPrompt
    ├── pages/                 Home, Chords, Songs, SongPage, Exercises, Tools, Progress, Settings
    └── songs/                 les 8 chansons .cho
```

## Les chansons

| Chanson | Origine | Accords (ukulélé, tonalité d’origine) |
|---|---|---|
| Au clair de la lune | Traditionnel français | C G7 |
| Frère Jacques | Traditionnel français | C G7 |
| Clementine | Percy Montrose, 1884 | C G7 |
| Aloha ʻOe | Liliʻuokalani, 1878 | C F G7 |
| Oh! Susanna | Stephen Foster, 1848 | C G7 F |
| À la claire fontaine | Traditionnel français | C G7 F |
| Amazing Grace | John Newton, 1779 | C C7 F G7 |
| When the Saints Go Marching In | Traditionnel | C G7 C7 F |

Toutes sont du domaine public. *You Are My Sunshine* (1940) n'est pas incluse : elle est encore protégée.

### Partitions : le moteur alphaTab (l'équivalent de TuxGuitar dans le navigateur)

Le Studio affiche et joue des partitions grâce à [alphaTab](https://alphatab.net), un moteur open source (licence MPL-2.0) chargé seulement quand on en a besoin (environ 325 Ko compressés) :

- **Onglet « Partition »** d'une composition : `src/lib/alphatex.ts` convertit la composition en alphaTex ; alphaTab affiche portée + tablature, les noms d'accords et les parties, et la joue (vitesse, métronome, décompte, boucle, curseur, clic sur une note pour y démarrer).
- **Fichiers de partition** : ouvre un fichier Guitar Pro (`.gp`, `.gp3`, `.gp4`, `.gp5`, `.gpx`) ou MusicXML (`.xml`, `.musicxml`, `.mxl`). TuxGuitar exporte dans ces formats (Fichier › Exporter). Le fichier est lu dans le navigateur et gardé dans IndexedDB (`src/lib/scores.ts`) : il n'est envoyé nulle part, et Koa ne propose pas de le partager.
- Le plugin `@coderline/alphatab-vite` copie la police Bravura et la SoundFont SONiVOX dans `public/font/` et `public/soundfont/` (ignorés par git) ; le service worker les met en cache pour jouer hors ligne (le premier chargement complet fait environ 3,6 Mo, en arrière-plan).

- **Exemple** : « Essayer avec un exemple » ouvre `public/exemples/au-clair-de-la-lune.gp3` (chanson traditionnelle, domaine public : mélodie guitare, mélodie ukulélé, accords). Il est fabriqué par `scripts/make_example_gp3.py` avec PyGuitarPro (`pip install pyguitarpro`).
- **Générateur de grilles** (`src/lib/generator.ts`, `ChordGenerator.svelte`) : choisis une tonalité et un enchaînement courant (pop I–V–vi–IV, années 50, folk, canon de Pachelbel, blues 12 mesures, pop mineure, cadence andalouse, ballade mineure), le rythme des changements, la forme (couplet + refrain, ou chanson complète avec pont) et des accords grattés ou des arpèges écrits. La grille remplit le Studio et se joue tout de suite ; « Annuler » rétablit la précédente. Depuis le catalogue, « Préparer dans le Studio » ouvre le générateur, en disant clairement que Koa ne connaît pas les accords de la chanson : la grille est un point de départ à corriger à l'oreille. Les enchaînements d'accords ne sont pas protégés par le droit d'auteur.

Crédits : alphaTab (MPL-2.0, CoderLine), police Bravura (SIL Open Font License), SoundFont SONiVOX EAS (Apache 2.0).

### Le catalogue : 2 391 chansons, sans paroles

`/catalogue` permet de chercher parmi 2 391 chansons (titre, artiste, année). Koa n'affiche et ne stocke aucune parole : chaque chanson renvoie, dans un nouvel onglet, vers Paroles.net, Genius et Musixmatch (sites sous licence), et vers une recherche d'écoute. Si Koa a une grille d'accords pour la chanson, un bouton y mène ; « Préparer dans le Studio » ouvre une composition vierge avec le titre déjà rempli.

- Titres anglais : les chansons entrées dans le top 3 du Billboard Hot 100 depuis 1958, extraites du projet ouvert [utdata/rwd-billboard-data](https://github.com/utdata/rwd-billboard-data) (licence MIT) par `scripts/make_catalog.py`, dans `public/catalogue-en.json` (chargé à la demande, mis en cache hors ligne).
- Titres français : une liste choisie à la main dans `src/lib/catalog.ts`.

### Le Studio : composer ses propres chansons

`/studio` permet d'écrire ses chansons, pour la guitare ou le ukulélé :

- **Grille et paroles** : des parties (couplet, refrain…), des lignes de paroles, et sous chaque ligne des mesures avec un accord, ou deux (le second à mi-mesure).
- **Tablature** : chaque mesure a sa grille cordes × croches. On touche une case puis un numéro (pavé tactile ou clavier : chiffres, flèches, Retour arrière). « Arpège depuis l'accord » remplit la mesure à partir du doigté.
- **Lecteur** : la tablature et les accords grattés sont joués ensemble, avec métronome, tempo réglable et boucle sur une partie. Un curseur suit la lecture.
- **Exports** : « Ouvrir dans le lecteur » ajoute la chanson à « Les miennes » (remplacée à chaque nouvel envoi), téléchargement en ChordPro (`.cho`), tablature en texte (`.txt`) à télécharger ou à copier.

Les compositions sont enregistrées dans IndexedDB (clé `studio`) et le code est dans `src/lib/studio.ts`, `src/pages/Studio.svelte` et `src/components/TabEditor.svelte`. Une composition appartient à son auteur : c'est la seule façon d'avoir paroles et accords complets qu'on peut afficher et partager sans autorisation.

### Chansons récentes : « tes paroles, nos accords »

Les paroles d'une chanson récente sont protégées par le droit d'auteur ; un enchaînement d'accords simple ne l'est pas. Koa sépare donc les deux :

1. Koa fournit une **grille d'accords sans paroles** (`{x_grid: true}`), avec un lien vers la version officielle (`{x_link: …}`). Quatre grilles sont incluses : *I'm Yours*, *Let It Be*, *Stand by Me*, *Somewhere Over the Rainbow*. Ce sont des grilles simplifiées, à vérifier à l'oreille.
2. La personne colle les paroles depuis une source légale (livret, site ou appli de paroles sous licence), une ligne de paroles par ligne d'accords, une ligne vide entre les parties.
3. `src/lib/merge.ts` place chaque accord sur le mot qui correspond à sa position dans la mesure. On peut ensuite déplacer un accord : on le touche, puis on touche le mot.
4. La chanson complétée est enregistrée **uniquement sur l'appareil** (IndexedDB), avec `{x_from: <id de la grille>}`.

Règles à garder si tu fais évoluer Koa : les paroles ne sont jamais envoyées à un serveur, aucune fonction ne permet de partager une chanson complétée, et Koa ne livre jamais lui-même de paroles d'une chanson protégée. C'est ce qui maintient l'usage dans le cadre de la copie privée (source licite, usage strictement privé). Pour un usage public ou commercial, fais valider par un juriste.

Pour ajouter une grille : un fichier `src/songs/g-<nom>.cho` avec `{x_grid: true}`, des sections, et une ligne d'accords par ligne de paroles (`[C] [G] [Am] [F]`, `[F:2] [C:2]` pour deux accords dans la mesure).

### Écrire une chanson en ChordPro

```
{title: Ma chanson}
{artist: Moi}
{key: C}
{tempo: 90}
{time: 4/4}
{x_strum: ↓ ↓↑ ↑↓↑}

{start_of_verse: Couplet 1}
[C]Une ligne de pa[G7]roles,
[F]les accords entre cro[C]chets.

{start_of_chorus}
[C:2]Deux temps, [G7:2]deux temps.
{end_of_chorus}
```

- `[C]` dure **une mesure** par défaut ; `[C:2]` dure **2 temps**. C'est ce qui permet au lecteur de défiler au bon tempo.
- Directives reconnues : `title` (`t`), `subtitle` (`st`), `artist`, `key`, `tempo`, `time`, `comment` (`c`), `start_of_chorus` / `end_of_chorus` (`soc` / `eoc`), `start_of_verse` (`sov`), et les extensions `x_strum` (rythme conseillé) et `x_note` (conseil affiché avant la chanson).
- Pour ajouter une chanson au livre, dépose un fichier `.cho` dans `src/songs/`. Elle apparaît dans la bibliothèque et sur le chemin de progression, triée par difficulté.

## Notes techniques

- **Doigtés** : les accords courants viennent d'une table « comme dans les méthodes », une par instrument ; les autres sont trouvés par une recherche sur le manche (fenêtre de 4 cases, notes obligatoires présentes, doigts attribués automatiquement, barré détecté ; à la guitare, la basse est la fondamentale et seules les cordes graves peuvent être étouffées). Les 384 doigtés (192 par instrument) ont été vérifiés note par note.
- **Difficulté d'une chanson** : calculée pour chaque instrument à partir du nombre d'accords, de l'accord le plus dur (un barré complet compte lourd à la guitare), de la vitesse des changements, de la densité du rythme et de la mesure à 3 temps.
- **Son** : chaque note est une ligne à retard amortie excitée par un bruit adouci (Karplus-Strong avec interpolation pour la justesse), mise en cache par hauteur.
- **Métronome et lecteur** : un minuteur court planifie les clics 120 ms à l'avance sur `AudioContext.currentTime` ; l'affichage lit la même horloge dans `requestAnimationFrame`.
- **Hors ligne** : Workbox met en cache l'appli, les polices, les icônes et les chansons dès la première visite. Les chansons importées, la progression et les records sont dans IndexedDB (entrées guitare préfixées `g:`).
- **Accessibilité** : navigation clavier complète, lien d'évitement, `aria-label` descriptifs sur chaque diagramme (« Do majeur : annulaire case 3 corde La. À vide : Sol, Do, Mi. »), contrastes AA dans les trois thèmes, `prefers-reduced-motion` respecté. Espace lance ou arrête le lecteur ; pendant le changement éclair, Espace compte un changement.
- **Polices** : Fraunces (titres), IBM Plex Sans (texte), IBM Plex Mono (accords, tempos), en woff2 latin auto-hébergés, `font-display: swap`, les deux du premier écran préchargées.

## Navigateurs

Chrome, Edge, Firefox et Safari récents. L'accordeur demande l'accès au micro (HTTPS obligatoire, `localhost` accepté). Le maintien de l'écran allumé n'existe pas sur tous les navigateurs ; le lecteur fonctionne sans.
