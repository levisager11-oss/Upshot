/**
 * Copies the masthead (src/ui/kit/logo.ts) into the splash of index.html, so that it shows before
 * the game's code has arrived. Run it after changing the logo: node tools/logo.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { masthead } from '../src/ui/kit/logo.ts';

const page = fileURLToPath(new URL('../index.html', import.meta.url));
const html = readFileSync(page, 'utf8');
const next = html.replace(/(<div class="sp-logo">)[\s\S]*?(<\/div><!-- \/logo -->)/, (_, a, b) => a + masthead('sp') + b);
if (next === html) console.log('The splash already has this logo (or its marker is missing).');
else writeFileSync(page, next);
