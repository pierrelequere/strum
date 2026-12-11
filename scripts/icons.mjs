// Régénère les icônes PNG à partir des SVG (nécessite rsvg-convert : apt install librsvg2-bin).
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
mkdirSync('public/icons', { recursive: true });
const run = (src, size, out) => execFileSync('rsvg-convert', ['-w', String(size), '-h', String(size), src, '-o', out]);
run('scripts/icon-master.svg', 192, 'public/icons/icon-192.png');
run('scripts/icon-master.svg', 512, 'public/icons/icon-512.png');
run('scripts/icon-maskable.svg', 512, 'public/icons/maskable-512.png');
run('scripts/icon-master.svg', 180, 'public/apple-touch-icon.png');
console.log('Icônes générées.');
