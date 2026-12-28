// Builds js/icons.js (an inline SVG sprite) from Lucide icons (ISC licence).
import fs from 'node:fs'; import path from 'node:path';
const dir = path.resolve('node_modules/lucide-static/icons');
const names = process.argv.slice(2);
let out = '';
for (const n of names) {
  const s = fs.readFileSync(path.join(dir, n + '.svg'), 'utf8');
  const inner = s.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/\s+/g, ' ').trim();
  out += `<symbol id="i-${n}" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</g></symbol>`;
}
const js = `// Icon sprite (Lucide icons, ISC licence).\n(function(){var d=document.createElement('div');d.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" style="display:none" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${out.replace(/'/g, "\\'")}</svg>';document.body.prepend(d.firstChild);})();\n`;
fs.writeFileSync(path.resolve(path.dirname(new URL(import.meta.url).pathname), '../js/icons.js'), js);
console.log(names.length, 'icons');
