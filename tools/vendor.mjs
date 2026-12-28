// Copies and bundles every third-party library into ../lib so Markly runs fully offline.
// Run from a folder whose node_modules holds the packages in package.json: node /path/to/tools/vendor.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { build } = createRequire(path.resolve('package.json'))('esbuild');
const NM = path.resolve('node_modules');
const TOOLS = path.dirname(new URL(import.meta.url).pathname);
const LIB = path.resolve(TOOLS, '..', 'lib');
const LIC = path.resolve(TOOLS, '..', 'LICENSES');
fs.rmSync(LIB, { recursive: true, force: true }); fs.mkdirSync(LIB, { recursive: true });
fs.rmSync(LIC, { recursive: true, force: true }); fs.mkdirSync(LIC, { recursive: true });
const cp = (from, to) => { const d = path.join(LIB, to); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.cpSync(path.join(NM, from), d, { recursive: true }); };
const bundle = (entry, out) => build({ entryPoints: [path.join(TOOLS, entry)], bundle: true, minify: true, format: 'iife', outfile: path.join(LIB, out), nodePaths: [NM], legalComments: 'none', target: ['chrome90', 'firefox90', 'safari15'] });
await bundle('entry-core.js', 'core.js');
await bundle('entry-markmap.js', 'markmap.js');
await bundle('entry-image.js', 'html-to-image.js');
cp('katex/dist/katex.min.js', 'katex/katex.min.js');
cp('katex/dist/katex.min.css', 'katex/katex.min.css');
cp('katex/dist/fonts', 'katex/fonts');
{ // keep only woff2 sources so nothing else is requested offline
  const kc = path.join(LIB, 'katex/katex.min.css');
  fs.writeFileSync(kc, fs.readFileSync(kc, 'utf8').replace(/,url\(fonts\/[^)]+\.(woff|ttf)\) format\("(woff|truetype)"\)/g, ''));
}
for (const f of fs.readdirSync(path.join(LIB, 'katex/fonts'))) if (!f.endsWith('.woff2')) fs.rmSync(path.join(LIB, 'katex/fonts', f));
cp('katex/dist/contrib/mhchem.min.js', 'katex/mhchem.min.js');
cp('mermaid/dist/mermaid.min.js', 'mermaid.min.js');
cp('pdfjs-dist/legacy/build/pdf.min.mjs', 'pdfjs/pdf.min.mjs');
cp('pdfjs-dist/legacy/build/pdf.worker.min.mjs', 'pdfjs/pdf.worker.min.mjs');
cp('mammoth/mammoth.browser.min.js', 'mammoth.browser.min.js');
cp('xlsx/dist/xlsx.full.min.js', 'xlsx.full.min.js');
cp('docx/dist/index.iife.js', 'docx.iife.js');
cp('pptxgenjs/dist/pptxgen.bundle.js', 'pptxgen.bundle.js');
cp('jszip/dist/jszip.min.js', 'jszip.min.js');
cp('html2pdf.js/dist/html2pdf.bundle.min.js', 'html2pdf.bundle.min.js');
// Highlight themes
fs.mkdirSync(path.join(LIB, 'hljs'), { recursive: true });
for (const t of ['github', 'github-dark', 'atom-one-dark', 'atom-one-light', 'monokai', 'nord', 'vs', 'vs2015', 'tokyo-night-dark', 'stackoverflow-light'])
  fs.copyFileSync(path.join(NM, 'highlight.js/styles', t + '.min.css'), path.join(LIB, 'hljs', t + '.css'));
// Emoji data, trimmed to what the picker needs
const groups = JSON.parse(fs.readFileSync(path.join(NM, 'unicode-emoji-json/data-by-group.json')));
fs.writeFileSync(path.join(LIB, 'emoji.json'), JSON.stringify(groups.map(g => ({ n: g.name, e: g.emojis.map(e => [e.emoji, e.slug]) }))));
// Fonts (open licence, latin subset, regular + bold)
const fonts = JSON.parse(fs.readFileSync(path.join(TOOLS, 'fonts.json')));
let css = '/* Bundled fonts. Each is under the SIL Open Font License or Apache 2.0, see LICENSES/fonts. */\n';
fs.mkdirSync(path.join(LIB, 'fonts'), { recursive: true });
for (const f of fonts) {
  const dir = path.join(NM, '@fontsource', f.pkg, 'files');
  for (const w of f.weights) {
    for (const subset of f.subsets || ['latin']) {
      const fn = `${f.pkg}-${subset}-${w}-normal.woff2`;
      if (!fs.existsSync(path.join(dir, fn))) { console.warn('missing', fn); continue; }
      fs.copyFileSync(path.join(dir, fn), path.join(LIB, 'fonts', fn));
      css += `@font-face{font-family:'${f.name}';font-style:normal;font-weight:${w};font-display:swap;src:url(${fn}) format('woff2')}\n`;
    }
  }
  const lic = ['LICENSE', 'LICENSE.md', 'OFL.txt'].map(n => path.join(NM, '@fontsource', f.pkg, n)).find(p => fs.existsSync(p));
  if (lic) { fs.mkdirSync(path.join(LIC, 'fonts'), { recursive: true }); fs.copyFileSync(lic, path.join(LIC, 'fonts', f.pkg + '.txt')); }
}
fs.writeFileSync(path.join(LIB, 'fonts', 'fonts.css'), css);
// Licence texts
const pkgs = JSON.parse(fs.readFileSync(path.join(TOOLS, 'package.json'))).dependencies;
const list = [];
for (const p of Object.keys(pkgs)) {
  if (p.startsWith('@fontsource') || p === 'esbuild') continue;
  const dir = path.join(NM, p);
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'package.json')));
  const lf = fs.readdirSync(dir).find(n => /^(licen[cs]e|copying)/i.test(n));
  if (lf) fs.copyFileSync(path.join(dir, lf), path.join(LIC, p.replace('/', '__') + '.txt'));
  list.push({ name: p, version: meta.version, license: typeof meta.license === 'string' ? meta.license : (meta.license && meta.license.type) || '', url: (meta.homepage || '').replace(/#.*$/, '') });
}
list.push(...fonts.map(f => ({ name: f.name + ' (font)', version: '', license: f.license || 'OFL-1.1', url: '' })));
fs.writeFileSync(path.join(LIB, 'licenses.json'), JSON.stringify(list, null, 1));
console.log('done', list.length, 'entries');
