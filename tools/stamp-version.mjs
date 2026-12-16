// stamp-version.mjs - Run by hand before each release:  node tools/stamp-version.mjs
//
// Gives every stylesheet and script the page loads a version in its address
// (?v=...), so that a browser that kept old copies loads the new ones after a
// release. The version is a short hash of the files' contents: it changes
// whenever one of them changes. It is written in one place per file kind:
//   - the <link> and <script> tags in index.html,
//   - the import map in index.html, which sends every module, however it is
//     imported, to one versioned address, so no module can load twice,
//   - the font @import in css/modern-theme.css.
// No build step: the files themselves are served as they are.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const list = dir => readdirSync(join(root, dir), { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? list(`${dir}/${e.name}`) : [`${dir}/${e.name}`]);

const js = list('js').filter(f => f.endsWith('.js')).sort();
const css = list('css').filter(f => f.endsWith('.css')).sort();
const strip = text => text.replace(/\?v=[0-9a-f]+/g, '');
const hash = createHash('sha256');
for (const f of [...js, ...css, 'vendor/echarts/echarts.min.js', 'vendor/jetbrains-mono/jetbrains-mono.css']) {
  hash.update(f).update(strip(readFileSync(join(root, f), 'utf8')));
}
const v = hash.digest('hex').slice(0, 10);

// index.html: tags and import map
let html = readFileSync(join(root, 'index.html'), 'utf8');
html = html.replace(/((?:href|src)="(?:css|js|vendor)\/[^"?]+\.(?:css|js))(\?v=[0-9a-f]+)?"/g, `$1?v=${v}"`);
const map = { imports: Object.fromEntries(js.map(f => [`./${f}`, `./${f}?v=${v}`])) };
const block = `<script type="importmap">\n${JSON.stringify(map, null, 2).replace(/^/gm, '    ')}\n    </script>`;
const marker = /<!-- import map: written by tools\/stamp-version\.mjs -->\s*<script type="importmap">[\s\S]*?<\/script>/;
const tagged = `<!-- import map: written by tools/stamp-version.mjs -->\n    ${block}`;
if (marker.test(html)) html = html.replace(marker, tagged);
else html = html.replace(/(\s*)(<script src="vendor\/echarts)/, `$1${tagged}$1$2`);
writeFileSync(join(root, 'index.html'), html);

// The font stylesheet, imported from modern-theme.css
const themePath = join(root, 'css/modern-theme.css');
const theme = readFileSync(themePath, 'utf8')
  .replace(/(@import url\('\.\.\/vendor\/jetbrains-mono\/jetbrains-mono\.css)(\?v=[0-9a-f]+)?('\))/, `$1?v=${v}$3`);
writeFileSync(themePath, theme);

console.log(`version ${v}: ${js.length} modules, ${css.length} stylesheets`);
