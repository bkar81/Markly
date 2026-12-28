// Writes precache.json: every file the app needs offline. Run from the repo root: node tools/precache.mjs
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const skip = /^(\.git|tools|node_modules|LICENSES|README\.md|LICENSE|precache\.json|\.nojekyll|\.github)(\/|$)/;
const files = [];
(function walk(d) { for (const n of fs.readdirSync(path.join(root, d))) { const p = d ? d + '/' + n : n; if (skip.test(p) || n.startsWith('.')) continue; fs.statSync(path.join(root, p)).isDirectory() ? walk(p) : files.push(p); } })('');
const core = ['./', ...files.filter(f => !f.startsWith('lib/') || /^lib\/(core\.js|fonts\/fonts\.css|hljs\/github(-dark)?\.css)$/.test(f))];
const lazy = files.filter(f => !core.includes(f));
fs.writeFileSync(path.join(root, 'precache.json'), JSON.stringify({ version: '1.0.2', core, lazy }, null, 1));
console.log('core', core.length, 'lazy', lazy.length);
