/* Markly import and export converters. All work happens on the device. (c) BYK. All Rights Reserved. */
window.IO = (function () {
  const esc = s => Render.esc(s);
  const L = Render.loadScript;
  const lib = {
    pdfjs: async () => {
      const m = await import(new URL('lib/pdfjs/pdf.min.mjs', location.href).href);
      m.GlobalWorkerOptions.workerSrc = new URL('lib/pdfjs/pdf.worker.min.mjs', location.href).href;
      return m;
    },
    mammoth: () => L('lib/mammoth.browser.min.js').then(() => window.mammoth),
    xlsx: () => L('lib/xlsx.full.min.js').then(() => window.XLSX),
    jszip: () => L('lib/jszip.min.js').then(() => window.JSZip),
    docx: () => L('lib/docx.iife.js').then(() => window.docx),
    pptx: () => L('lib/pptxgen.bundle.js').then(() => window.PptxGenJS),
    html2pdf: () => L('lib/html2pdf.bundle.min.js').then(() => window.html2pdf),
    h2i: () => L('lib/html-to-image.js').then(() => window.htmlToImage)
  };
  const safeName = t => (String(t || 'document').replace(/[\\/:*?"<>|#%]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'document');
  const ext = n => (/\.([^.]+)$/.exec(n || '') || [, ''])[1].toLowerCase();
  const baseName = n => (n || 'document').replace(/\.[^.]+$/, '');
  const readText = f => f.text ? f.text() : new Response(f).text();
  const blobToDataUrl = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
  const dataUrlToBytes = u => { const b = atob(u.split(',')[1]); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* ================= helpers ================= */
  async function imageToDataUrl(file, max = 1600) {
    if (/svg|gif/.test(file.type)) return blobToDataUrl(file);
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImg(url);
      const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      if (s === 1 && file.size < 900000) return blobToDataUrl(file);
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL(/png/.test(file.type) ? 'image/png' : 'image/jpeg', 0.88);
    } finally { URL.revokeObjectURL(url); }
  }
  const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image failed')); i.src = src; });

  function parseDelimited(text) {
    const first = text.split(/\r?\n/)[0] || '';
    const d = first.includes('\t') ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',');
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"' && cell === '') q = true;
      else if (c === d) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(c => c.trim() !== ''));
  }
  function rowsToTable(rows, align) {
    if (!rows.length) return '';
    const n = Math.max(...rows.map(r => r.length));
    const cell = c => String(c == null ? '' : c).replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>').trim();
    const pad = r => Array.from({ length: n }, (_, i) => cell(r[i]));
    const sep = align === 'c' ? ':---:' : align === 'r' ? '---:' : '---';
    const head = pad(rows[0]).map((h, i) => h || 'Column ' + (i + 1));
    let t = '| ' + head.join(' | ') + ' |\n| ' + Array(n).fill(sep).join(' | ') + ' |\n';
    for (const r of rows.slice(1)) t += '| ' + pad(r).join(' | ') + ' |\n';
    return t;
  }
  const delimitedToTable = (text, align) => rowsToTable(parseDelimited(text), align);

  /* ================= HTML to Markdown ================= */
  let td = null;
  function turndown() {
    if (td) return td;
    td = new MK.TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-', emDelimiter: '*', strongDelimiter: '**', hr: '---', linkStyle: 'inlined' });
    td.use(MK.turndownGfm);
    td.remove(['script', 'style', 'meta', 'link', 'noscript', 'title', 'head', 'button']);
    const st = n => (n.getAttribute && n.getAttribute('style')) || '';
    td.addRule('gdocsWrapper', { filter: n => n.nodeName === 'B' && /font-weight:\s*normal/.test(st(n)), replacement: c => c });
    td.addRule('styledSpan', {
      filter: n => n.nodeName === 'SPAN' && /font-weight:\s*(bold|[6-9]00)|font-style:\s*italic|line-through/.test(st(n)),
      replacement: (c, n) => {
        if (!c.trim()) return c;
        const s = st(n); let r = c.trim();
        if (/line-through/.test(s)) r = '~~' + r + '~~';
        if (/font-style:\s*italic/.test(s)) r = '*' + r + '*';
        if (/font-weight:\s*(bold|[6-9]00)/.test(s)) r = '**' + r + '**';
        return c.match(/^\s*/)[0] + r + c.match(/\s*$/)[0];
      }
    });
    td.addRule('strike', { filter: ['del', 's', 'strike'], replacement: c => c.trim() ? '~~' + c + '~~' : c });
    td.addRule('mark', { filter: ['mark'], replacement: c => c.trim() ? '==' + c + '==' : c });
    td.addRule('sub', { filter: ['sub'], replacement: c => c.trim() ? '~' + c + '~' : c });
    td.addRule('sup', { filter: n => n.nodeName === 'SUP' && !n.querySelector('a'), replacement: c => c.trim() ? '^' + c + '^' : c });
    td.addRule('ins', { filter: ['ins', 'u'], replacement: c => c.trim() ? '++' + c + '++' : c });
    td.addRule('markly-code', {
      filter: n => n.nodeName === 'PRE' && n.querySelector && n.querySelector('.code-text'),
      replacement: (c, n) => '\n\n```' + (n.getAttribute('data-lang') || '') + '\n' + n.querySelector('.code-text').textContent.replace(/\n$/, '') + '\n```\n\n'
    });
    td.addRule('katex', { filter: n => n.classList && n.classList.contains('katex'), replacement: (c, n) => { const a = n.querySelector('annotation'); return a ? '$' + a.textContent + '$' : c; } });
    td.addRule('emptyPara', { filter: n => n.nodeName === 'P' && !n.textContent.trim() && !n.querySelector('img'), replacement: () => '\n\n' });
    td.keep(['kbd', 'details', 'summary']);
    return td;
  }
  function cleanHtml(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script,style,meta,link,o\\:p,xml').forEach(n => n.remove());
    doc.querySelectorAll('.code-copy,.code-gutter,.mk-tools,.header-anchor').forEach(n => n.remove());
    // tables: first row becomes the header, the rest the body (Markdown tables need exactly one header row)
    doc.querySelectorAll('table').forEach(t => {
      if (t.querySelector('table')) return;
      const rows = [...t.querySelectorAll('tr')]; if (!rows.length) return;
      const thead = doc.createElement('thead'), tbody = doc.createElement('tbody');
      rows.forEach((tr, i) => {
        [...tr.children].forEach(c => { const want = i === 0 ? 'th' : 'td'; if (c.tagName.toLowerCase() !== want) { const n = doc.createElement(want); n.innerHTML = c.innerHTML; if (c.getAttribute('align')) n.setAttribute('align', c.getAttribute('align')); c.replaceWith(n); } });
        (i === 0 ? thead : tbody).appendChild(tr);
      });
      t.innerHTML = ''; t.appendChild(thead); t.appendChild(tbody);
    });
    // <pre> without <code> (from Word): keep line breaks
    doc.querySelectorAll('pre').forEach(pre => {
      if (pre.querySelector('code')) return;
      pre.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
      const code = doc.createElement('code'); code.textContent = pre.textContent; pre.innerHTML = ''; pre.appendChild(code);
    });
    // flatten paragraphs inside table cells
    doc.querySelectorAll('td p, th p').forEach(p => { p.insertAdjacentHTML('afterend', ' '); p.replaceWith(...p.childNodes); });
    // header cells: drop bold that only marks the header
    doc.querySelectorAll('th').forEach(th => { const b = th.querySelector('strong,b'); if (b && b.textContent.trim() === th.textContent.trim()) b.replaceWith(...b.childNodes); });
    // Word lists pasted as paragraphs
    doc.querySelectorAll('p[class^=MsoListParagraph]').forEach(p => {
      const t = p.textContent.replace(/\s+/g, ' ').trim();
      const m = /^([·•o§▪-]|\d+[.)])\s*/.exec(t);
      if (m) { p.textContent = (/\d/.test(m[1]) ? m[1] + ' ' : '- ') + t.slice(m[0].length); }
    });
    return doc.body;
  }
  function htmlToMd(html) {
    const body = cleanHtml(html);
    return turndown().turndown(body).replace(/\n{3,}/g, '\n\n').replace(/\u00a0/g, ' ').trim() + '\n';
  }

  /* ================= IMPORT ================= */
  async function importFile(f) {
    const e = ext(f.name), name = baseName(f.name);
    if (['md', 'markdown', 'mdown', 'mkd', 'mdx', 'txt', 'text', 'json', 'yml', 'yaml', 'log', ''].includes(e)) return { content: await readText(f) };
    if (['html', 'htm', 'xhtml'].includes(e)) return { content: htmlToMd(await readText(f)) };
    if (e === 'docx') return importDocx(f);
    if (e === 'pdf') return importPdf(f);
    if (['xlsx', 'xls', 'xlsm', 'ods'].includes(e)) return importSheet(f, name);
    if (['csv', 'tsv'].includes(e)) return { content: `# ${name}\n\n` + delimitedToTable(await readText(f)) };
    if (e === 'epub') return importEpub(f);
    if (e === 'pptx') return importPptx(f, name);
    if (['tex', 'latex'].includes(e)) return { content: latexToMd(await readText(f)), note: 'Converted from LaTeX. Check complex parts.' };
    if (e === 'rtf') return { content: rtfToText(await readText(f)), note: 'Converted from RTF as plain text.' };
    if (e === 'doc') throw new Error('old .doc files are not supported; save it as .docx first');
    if (e === 'ppt' || e === 'odt') throw new Error(`.${e} files are not supported; save it as .${e === 'ppt' ? 'pptx' : 'docx'} first`);
    const t = await readText(f);
    if (/\u0000/.test(t.slice(0, 2000))) throw new Error('this file type is not supported');
    return { content: t };
  }

  async function importDocx(f) {
    const mammoth = await lib.mammoth();
    const r = await mammoth.convertToHtml({ arrayBuffer: await f.arrayBuffer() }, {
      styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => h2:fresh", "p[style-name='Quote'] => blockquote:fresh", "p[style-name='Intense Quote'] => blockquote:fresh", "r[style-name='Code'] => code", "p[style-name='Code'] => pre:separator('\\n')"]
    });
    return { content: htmlToMd(r.value) };
  }

  async function importPdf(f) {
    const pdfjs = await lib.pdfjs();
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false, useSystemFonts: true }).promise;
    const lines = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const items = tc.items.filter(it => 'str' in it && it.str.length).map(it => ({
        s: it.str, x: it.transform[4], y: it.transform[5], h: Math.abs(it.transform[3]) || it.height || 10, w: it.width || 0,
        bold: /bold|black|heavy|semibold/i.test(((tc.styles[it.fontName] || {}).fontFamily || '') + it.fontName)
      }));
      items.sort((a, b) => (b.y - a.y) || (a.x - b.x));
      const pageLines = [];
      for (const it of items) {
        let ln = pageLines.find(l => Math.abs(l.y - it.y) <= Math.max(l.h, it.h) * 0.5);
        if (!ln) { ln = { y: it.y, h: it.h, items: [], page: p }; pageLines.push(ln); }
        ln.items.push(it);
      }
      pageLines.sort((a, b) => b.y - a.y);
      for (const l of pageLines) {
        l.items.sort((a, b) => a.x - b.x);
        let text = '', end = null, chars = 0, bold = true, h = 0;
        for (const it of l.items) {
          if (end !== null && text && !/\s$/.test(text) && !/^\s/.test(it.s) && it.x - end > it.h * 0.18) text += ' ';
          text += it.s; end = it.x + it.w;
          if (it.s.trim()) { h = Math.max(h, it.h); bold = bold && it.bold; chars += it.s.length; }
        }
        if (text.trim()) lines.push({ y: l.y, x: l.items[0].x, h: h || l.h, text, page: p, bold, chars });
      }
      lines.push({ pageEnd: true });
    }
    const textLines = lines.filter(l => !l.pageEnd && l.text.trim());
    if (!textLines.length) return { content: `# ${baseName(f.name)}\n\n_This PDF has no text layer (it may be a scan). Reading scanned pages comes in a later version._\n`, note: 'No text found in this PDF' };
    // body size = most common height weighted by characters
    const hist = {}; textLines.forEach(l => { const k = Math.round(l.h * 2) / 2; hist[k] = (hist[k] || 0) + l.text.length; });
    const body = +Object.entries(hist).sort((a, b) => b[1] - a[1])[0][0];
    // remove repeated headers/footers (same text on many pages)
    const pages = pdf.numPages, freq = {};
    textLines.forEach(l => { const k = l.text.trim().replace(/\d+/g, '#'); freq[k] = (freq[k] || 0) + 1; });
    const out = []; let para = '', prev = null;
    const flush = () => { if (para.trim()) out.push(para.trim()); para = ''; };
    for (const l of lines) {
      if (l.pageEnd) { prev = null; continue; }
      let t = l.text.replace(/\s+/g, ' ').trim();
      if (!t) continue;
      if (pages > 2 && freq[t.replace(/\d+/g, '#')] >= Math.max(3, pages * 0.6) && t.length < 90) continue;
      const ratio = l.h / body;
      let head = 0;
      if (t.length < 120) {
        if (ratio >= 1.6) head = 1; else if (ratio >= 1.3) head = 2; else if (ratio >= 1.12 || (l.bold && t.length < 70 && !/[.,;:]$/.test(t) && ratio >= 0.98)) head = 3;
      }
      const bullet = /^[•●▪◦‣■□➢►–-]\s*/.exec(t);
      const num = /^(\d{1,3}|[a-z])[.)]\s+/.exec(t);
      const gap = prev ? prev.y - l.y : 0;
      if (head) { flush(); out.push('#'.repeat(head) + ' ' + t); prev = l; continue; }
      if (bullet) { flush(); para = '- ' + t.slice(bullet[0].length); prev = l; continue; }
      if (num && /^\d/.test(num[1])) { flush(); para = num[1] + '. ' + t.slice(num[0].length); prev = l; continue; }
      if (prev && (gap > l.h * 1.9 || gap < 0)) flush();
      if (!para) para = t;
      else if (para.endsWith('-') && /^[a-z]/.test(t)) para = para.slice(0, -1) + t;
      else para += ' ' + t;
      prev = l;
    }
    flush();
    return { content: out.join('\n\n') + '\n', note: 'Converted from PDF. Tables and columns may need tidying.' };
  }

  async function importSheet(f, name) {
    const XLSX = await lib.xlsx();
    const wb = XLSX.read(new Uint8Array(await f.arrayBuffer()), { type: 'array', cellDates: true });
    let md = `# ${name}\n\n`;
    for (const sn of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: false, defval: '', blankrows: false });
      const cols = rows.reduce((m, r) => Math.max(m, r.reduce((k, c, i) => String(c).trim() ? i + 1 : k, 0)), 0);
      const trimmed = rows.map(r => r.slice(0, cols)).filter(r => r.some(c => String(c).trim()));
      if (wb.SheetNames.length > 1) md += `## ${sn}\n\n`;
      md += trimmed.length ? rowsToTable(trimmed) + '\n' : '_Empty sheet_\n\n';
    }
    return { content: md };
  }

  async function importEpub(f) {
    const JSZip = await lib.jszip();
    const zip = await JSZip.loadAsync(await f.arrayBuffer());
    const xml = async p => new DOMParser().parseFromString(await zip.file(p).async('string'), 'application/xml');
    const cont = await xml('META-INF/container.xml');
    const opfPath = cont.querySelector('rootfile').getAttribute('full-path');
    const dir = opfPath.includes('/') ? opfPath.replace(/[^/]+$/, '') : '';
    const opf = await xml(opfPath);
    const title = (opf.getElementsByTagName('dc:title')[0] || {}).textContent || baseName(f.name);
    const items = {};
    for (const it of opf.getElementsByTagName('item')) items[it.getAttribute('id')] = { href: it.getAttribute('href'), type: it.getAttribute('media-type') };
    const resolve = (base, rel) => { const parts = (base.replace(/[^/]+$/, '') + rel).split('/'); const o = []; for (const p of parts) { if (p === '..') o.pop(); else if (p !== '.') o.push(p); } return decodeURIComponent(o.join('/')); };
    let md = `# ${title}\n\n`, imgBytes = 0;
    for (const ref of opf.getElementsByTagName('itemref')) {
      const it = items[ref.getAttribute('idref')]; if (!it) continue;
      const path = dir + it.href;
      const zf = zip.file(decodeURIComponent(path)); if (!zf) continue;
      const html = await zf.async('string');
      const doc = new DOMParser().parseFromString(html, /xhtml|xml/.test(it.type) ? 'application/xhtml+xml' : 'text/html');
      const bodyEl = doc.body || doc.getElementsByTagName('body')[0];
      if (!bodyEl) continue;
      for (const img of [...bodyEl.querySelectorAll('img, image')]) {
        const attr = img.hasAttribute('src') ? 'src' : (img.hasAttribute('xlink:href') ? 'xlink:href' : 'href');
        const src = img.getAttribute(attr); if (!src || /^data:|^https?:/.test(src)) continue;
        const ip = resolve(path, src), izf = zip.file(ip);
        if (!izf || imgBytes > 15e6) { img.remove(); continue; }
        const b64 = await izf.async('base64'); imgBytes += b64.length;
        const mt = /\.png$/i.test(ip) ? 'image/png' : /\.gif$/i.test(ip) ? 'image/gif' : /\.svg$/i.test(ip) ? 'image/svg+xml' : 'image/jpeg';
        if (img.tagName.toLowerCase() === 'image') { const n = document.createElement('img'); n.src = `data:${mt};base64,${b64}`; n.alt = ''; (img.closest('svg') || img).replaceWith(n); }
        else img.setAttribute('src', `data:${mt};base64,${b64}`);
      }
      let part = htmlToMd(new XMLSerializer().serializeToString(bodyEl).replace(/^<body[^>]*>|<\/body>$/g, ''));
      if (md === `# ${title}\n\n` && part.trim().startsWith(`# ${title}`)) md = '';
      if (part.trim()) md += part.trim() + '\n\n';
    }
    return { content: md, note: imgBytes > 15e6 ? 'Some pictures were left out to keep the file small.' : '' };
  }

  async function importPptx(f, name) {
    const JSZip = await lib.jszip();
    const zip = await JSZip.loadAsync(await f.arrayBuffer());
    const X = async p => { const z = zip.file(p); return z ? new DOMParser().parseFromString(await z.async('string'), 'application/xml') : null; };
    const pres = await X('ppt/presentation.xml'), prels = await X('ppt/_rels/presentation.xml.rels');
    const relMap = {}; if (prels) for (const r of prels.getElementsByTagName('Relationship')) relMap[r.getAttribute('Id')] = r.getAttribute('Target');
    let order = [];
    if (pres) for (const s of pres.getElementsByTagName('p:sldId')) { const t = relMap[s.getAttribute('r:id')]; if (t) order.push('ppt/' + t.replace(/^\/?(ppt\/)?/, '')); }
    if (!order.length) order = Object.keys(zip.files).filter(p => /^ppt\/slides\/slide\d+\.xml$/.test(p)).sort((a, b) => +a.match(/\d+/)[0] - +b.match(/\d+/)[0]);
    const ns = 'http://schemas.openxmlformats.org/drawingml/2006/main';
    const out = [`# ${name}`];
    for (const sp of order) {
      const doc = await X(sp); if (!doc) continue;
      const rels = await X(sp.replace(/slides\/(slide\d+\.xml)$/, 'slides/_rels/$1.rels'));
      const rmap = {}; if (rels) for (const r of rels.getElementsByTagName('Relationship')) rmap[r.getAttribute('Id')] = r.getAttribute('Target');
      let title = '', body = [];
      const textOf = p => [...p.getElementsByTagNameNS(ns, 't')].map(t => t.textContent).join('');
      for (const shape of doc.getElementsByTagName('p:sp')) {
        const ph = shape.getElementsByTagName('p:ph')[0];
        const isTitle = ph && /title|ctrTitle/i.test(ph.getAttribute('type') || '');
        const paras = [...shape.getElementsByTagNameNS(ns, 'p')];
        if (isTitle) { title = paras.map(textOf).join(' ').trim(); continue; }
        if (!title && !body.length && paras.length) {
          const rPr = paras[0].getElementsByTagNameNS(ns, 'rPr')[0];
          if (rPr && +(rPr.getAttribute('sz') || 0) >= 2400) { title = textOf(paras[0]).trim(); paras.shift(); }
        }
        for (const p of paras) {
          const t = textOf(p).trim(); if (!t) continue;
          const pPr = p.getElementsByTagNameNS(ns, 'pPr')[0];
          const lvl = pPr ? +(pPr.getAttribute('lvl') || 0) : 0;
          const noBullet = pPr && pPr.getElementsByTagNameNS(ns, 'buNone').length;
          body.push(noBullet && !lvl ? t : '  '.repeat(lvl) + '- ' + t);
        }
      }
      for (const tbl of doc.getElementsByTagNameNS(ns, 'tbl')) {
        const rows = [...tbl.getElementsByTagNameNS(ns, 'tr')].map(tr => [...tr.getElementsByTagNameNS(ns, 'tc')].map(tc => [...tc.getElementsByTagNameNS(ns, 'p')].map(textOf).join(' ')));
        if (rows.length) body.push('\n' + rowsToTable(rows));
      }
      for (const pic of doc.getElementsByTagName('p:pic')) {
        const blip = pic.getElementsByTagNameNS(ns, 'blip')[0]; if (!blip) continue;
        const target = rmap[blip.getAttribute('r:embed')]; if (!target) continue;
        const ip = 'ppt/' + target.replace(/^\.\.\//, ''), z = zip.file(ip); if (!z) continue;
        const mt = /\.png$/i.test(ip) ? 'image/png' : /\.gif$/i.test(ip) ? 'image/gif' : /\.svg$/i.test(ip) ? 'image/svg+xml' : 'image/jpeg';
        if (!/png|jpe?g|gif|svg/i.test(ip)) continue;
        body.push(`\n![picture](data:${mt};base64,${await z.async('base64')})`);
      }
      out.push('---', title ? '## ' + title : '', body.join('\n'));
    }
    return { content: out.filter((x, i) => !(i === 1 && x === '---')).join('\n\n').replace(/\n{3,}/g, '\n\n') + '\n', note: 'Converted from PowerPoint. Slides are split by ---.' };
  }

  function latexToMd(src) {
    let s = src.replace(/\r\n/g, '\n');
    const title = /\\title\{([^}]*)\}/.exec(s);
    const bd = s.indexOf('\\begin{document}');
    if (bd >= 0) s = s.slice(bd + 16);
    s = s.replace(/\\end\{document\}[\s\S]*$/, '');
    s = s.replace(/(^|[^\\])%.*$/gm, '$1');
    const blocks = [];
    const keep = t => { blocks.push(t); return `\u0000${blocks.length - 1}\u0000`; };
    s = s.replace(/\\begin\{(verbatim|lstlisting|minted)\}(\[[^\]]*\]|\{[^}]*\})*\n?([\s\S]*?)\\end\{\1\}/g, (m, e, o, body) => keep('```\n' + body.replace(/\n$/, '') + '\n```'));
    s = s.replace(/\\begin\{(equation|align|gather|multline|eqnarray)(\*?)\}([\s\S]*?)\\end\{\1\2\}/g, (m, e, st, b) => keep('$$\n' + (e === 'equation' ? b.trim() : `\\begin{${e === 'eqnarray' ? 'aligned' : e === 'multline' ? 'gathered' : e === 'gather' ? 'gathered' : 'aligned'}}${b}\\end{${e === 'eqnarray' ? 'aligned' : e === 'multline' ? 'gathered' : e === 'gather' ? 'gathered' : 'aligned'}}`) + '\n$$'));
    s = s.replace(/\\\[([\s\S]*?)\\\]/g, (m, b) => keep('$$\n' + b.trim() + '\n$$'));
    s = s.replace(/\$\$([\s\S]*?)\$\$/g, (m, b) => keep('$$\n' + b.trim() + '\n$$'));
    s = s.replace(/\$([^$\n]+)\$/g, (m, b) => keep('$' + b + '$'));
    s = s.replace(/\\begin\{tabular\}\{[^}]*\}([\s\S]*?)\\end\{tabular\}/g, (m, b) => {
      const rows = b.replace(/\\(hline|toprule|midrule|bottomrule|cline\{[^}]*\})/g, '').split(/\\\\/).map(r => r.trim()).filter(Boolean).map(r => r.split(/(?<!\\)&/).map(c => c.trim()));
      return keep(rowsToTable(rows));
    });
    s = s.replace(/\\begin\{(table|figure|center)\*?\}(\[[^\]]*\])?|\\end\{(table|figure|center)\*?\}|\\centering|\\label\{[^}]*\}/g, '');
    s = s.replace(/\\caption\{([^}]*)\}/g, '\n*$1*\n');
    s = s.replace(/\\includegraphics(\[[^\]]*\])?\{([^}]*)\}/g, '![]($2)');
    if (title && /\\maketitle/.test(s)) s = s.replace(/\\maketitle/, '# ' + title[1]);
    s = s.replace(/\\maketitle/g, '');
    const hasChapter = /\\chapter\*?\{/.test(s);
    const lv = { part: 1, chapter: 1, section: hasChapter ? 2 : 1, subsection: hasChapter ? 3 : 2, subsubsection: hasChapter ? 4 : 3, paragraph: 4, subparagraph: 5 };
    s = s.replace(/\\(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)\*?\{([^}]*)\}/g, (m, k, t) => '\n' + '#'.repeat(lv[k] + (title && /^# /m.test(s) ? 1 : 0)) + ' ' + t + '\n');
    // lists
    const lines = s.split('\n'), out = [], stack = [];
    for (let line of lines) {
      const b = /\\begin\{(itemize|enumerate|description)\}/.exec(line), e = /\\end\{(itemize|enumerate|description)\}/.exec(line);
      if (b) { stack.push(b[1]); line = line.replace(b[0], ''); }
      if (e) { stack.pop(); line = line.replace(e[0], ''); }
      line = line.replace(/\\item(\[([^\]]*)\])?\s*/, (m, o, lab, off, whole) => {
        const ind = '  '.repeat(Math.max(0, stack.length - 1));
        const kind = stack[stack.length - 1];
        return (whole.slice(0, off).trim() ? '\n' : '') + ind + (kind === 'enumerate' ? '1. ' : '- ') + (lab ? `**${lab}** ` : '');
      });
      out.push(line);
    }
    s = out.join('\n');
    const rep = [[/\\textbf\{([^{}]*)\}/g, '**$1**'], [/\\(emph|textit)\{([^{}]*)\}/g, '*$2*'], [/\\texttt\{([^{}]*)\}/g, '`$1`'], [/\\underline\{([^{}]*)\}/g, '++$1++'], [/\\(sout|st)\{([^{}]*)\}/g, '~~$2~~'],
    [/\\href\{([^}]*)\}\{([^}]*)\}/g, '[$2]($1)'], [/\\url\{([^}]*)\}/g, '<$1>'], [/\\footnote\{([^{}]*)\}/g, ' ($1)'], [/\\tableofcontents/g, '[TOC]'], [/\\(newpage|clearpage|pagebreak)/g, '\n\\pagebreak\n'],
    [/\\begin\{quote\}|\\begin\{quotation\}/g, '\n> '], [/\\end\{quote\}|\\end\{quotation\}/g, '\n'], [/\\\\(\[[^\]]*\])?/g, '  \n'], [/``|''/g, '"'], [/~/g, ' '],
    [/\\(&|%|_|#|\$|\{|\})/g, '$1'], [/\\ldots|\\dots/g, '…'], [/\\(noindent|medskip|bigskip|smallskip|hfill|vfill|par)\b/g, ''], [/\\[a-zA-Z]+\*?(\[[^\]]*\])?\{([^{}]*)\}/g, '$2'], [/\\[a-zA-Z]+\*?/g, '']];
    for (let i = 0; i < 3; i++) for (const [a, b] of rep.slice(0, 5)) s = s.replace(a, b);
    for (const [a, b] of rep) s = s.replace(a, b);
    s = s.replace(/\u0000(\d+)\u0000/g, (m, i) => '\n' + blocks[+i] + '\n').replace(/\n(\$[^$\n]+\$)\n/g, '$1');
    s = s.replace(/\u0000(\d+)\u0000/g, (m, i) => blocks[+i]);
    return s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }
  function rtfToText(r) {
    let s = r.replace(/\{\\\*[^{}]*\}/g, '').replace(/\{\\(fonttbl|colortbl|stylesheet|info)[\s\S]*?\}\s*(?=\\)/g, '');
    s = s.replace(/\\par[d]?\b ?/g, '\n').replace(/\\line\b ?/g, '\n').replace(/\\tab\b ?/g, '\t');
    s = s.replace(/\\'([0-9a-f]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16)));
    s = s.replace(/\\u(-?\d+)\??/g, (m, n) => String.fromCharCode(n < 0 ? 65536 + +n : +n));
    s = s.replace(/\\[a-z]+-?\d* ?/gi, '').replace(/[{}]/g, '');
    return s.replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  /* ================= EXPORT ================= */
  // Render into an off-screen stage so exports work in any view mode.
  async function stage(ctx, widthPx) {
    const holder = document.createElement('div');
    holder.style.cssText = `position:fixed;left:-20000px;top:0;width:${widthPx}px;background:${ctx.theme.bg};z-index:-1;pointer-events:none`;
    const art = document.createElement('article');
    art.className = ctx.preview.className; art.setAttribute('style', ctx.preview.getAttribute('style') || '');
    art.id = 'markly-stage';
    art.style.padding = '0'; art.style.maxWidth = 'none'; art.style.minHeight = '0';
    holder.appendChild(art);
    document.body.appendChild(holder);
    await Render.full(art, ctx.md);
    try { await document.fonts.ready; } catch (e) { }
    await sleep(120);
    return { holder, art, done: () => holder.remove() };
  }
  function cleanClone(el) {
    const c = el.cloneNode(true);
    c.querySelectorAll('.code-copy,.mk-tools,.mk-pending').forEach(n => n.remove());
    c.querySelectorAll('nav.toc').forEach(n => n.classList.add('toc'));
    return c;
  }
  const cssCache = {};
  async function fetchText(u) { if (!(u in cssCache)) cssCache[u] = await fetch(u).then(r => r.ok ? r.text() : '').catch(() => ''); return cssCache[u]; }
  async function inlineUrls(css, base) {
    const urls = [...new Set([...css.matchAll(/url\(([^)'"]+|'[^']+'|"[^"]+")\)/g)].map(m => m[1].replace(/['"]/g, '')))].filter(u => !/^data:/.test(u));
    for (const u of urls) {
      try {
        const b = await fetch(new URL(u, new URL(base, location.href)).href).then(r => r.blob());
        const d = await blobToDataUrl(b);
        css = css.split(u).join(d);
      } catch (e) { }
    }
    return css;
  }
  async function exportCss(ctx, root) {
    let css = await fetchText('css/preview.css');
    const ct = (document.getElementById('hljsTheme').getAttribute('href'));
    css += '\n' + await fetchText(ct);
    if (root.querySelector('.katex')) css += '\n' + await inlineUrls(await fetchText('lib/katex/katex.min.css'), 'lib/katex/');
    // fonts that are used
    const s = ctx.settings, used = new Set([s.previewFont, s.headingFont, s.codeFont].filter(Boolean));
    ({ clean: ['Inter'], nord: ['Inter'], academic: ['Source Serif 4'], sepia: ['Lora'] }[s.previewTheme] || []).forEach(f => used.add(f));
    if (used.size) {
      const fc = await fetchText('lib/fonts/fonts.css');
      const faces = fc.split('\n').filter(l => [...used].some(f => l.includes(`'${f}'`)));
      if (faces.length) css += '\n' + await inlineUrls(faces.join('\n'), 'lib/fonts/');
    }
    if (ctx.customCss) css += '\n' + ctx.customCss.replace(/#preview/g, '#markly-doc');
    css += `\n@page{size:${s.page.size} ${s.page.orient};margin:${s.page.margin}mm}\nhtml,body{margin:0;background:${ctx.theme.bg}}\n.md-body{padding:32px 28px 48px}\n.md-body .page-break{border:0;height:0;margin:0}.md-body .page-break::after{display:none}\n@media print{.md-body{padding:0;max-width:none}.page-break{break-after:page}pre,table,img,svg,blockquote{break-inside:avoid}}\n`;
    return css;
  }
  async function standaloneHtml(ctx, st) {
    const clone = cleanClone(st.art);
    clone.id = 'markly-doc';
    clone.removeAttribute('style');
    const styleAttr = (ctx.preview.getAttribute('style') || '');
    const css = await exportCss(ctx, clone);
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Markly">
<title>${esc(ctx.title)}</title>
<style>
${css}
</style>
</head>
<body>
<article id="markly-doc" class="${esc(clone.className)}" style="${esc(styleAttr)}">
${clone.innerHTML}
</article>
</body>
</html>
`;
  }
  function svgString(svg) {
    const c = svg.cloneNode(true);
    c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    c.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
    const r = svg.getBoundingClientRect(), vb = svg.viewBox && svg.viewBox.baseVal;
    const w = (vb && vb.width) || r.width || 800, h = (vb && vb.height) || r.height || 600;
    if (!c.getAttribute('viewBox')) c.setAttribute('viewBox', `0 0 ${r.width || w} ${r.height || h}`);
    c.setAttribute('width', Math.round(r.width || w)); c.setAttribute('height', Math.round(r.height || h));
    c.style.maxWidth = '';
    return new XMLSerializer().serializeToString(c);
  }
  async function svgToPng(svg, scale = 2, bg) {
    const str = svgString(svg);
    const w = +(/width="(\d+)/.exec(str) || [, 800])[1], h = +(/height="(\d+)/.exec(str) || [, 600])[1];
    try {
      const img = await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(str));
      const c = document.createElement('canvas'); c.width = Math.ceil(w * scale); c.height = Math.ceil(h * scale);
      const g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); }
      g.drawImage(img, 0, 0, c.width, c.height);
      return await new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('canvas')), 'image/png'));
    } catch (e) {
      const h2i = await lib.h2i();
      const box = svg.parentElement;
      return await h2i.toBlob(box, { pixelRatio: scale, backgroundColor: bg || '#fff', filter: n => !(n.classList && n.classList.contains('mk-tools')) });
    }
  }
  async function elementPng(el, bg, scale = 2) {
    const svg = el.querySelector && el.querySelector('svg');
    if (svg && el.classList.contains('mk-mermaid')) { try { return await svgToPng(svg, scale, bg); } catch (e) { } }
    const h2i = await lib.h2i();
    return h2i.toBlob(el, { pixelRatio: scale, backgroundColor: bg || '#ffffff', filter: n => !(n.classList && (n.classList.contains('mk-tools') || n.classList.contains('code-copy'))) });
  }
  const pageMm = { A4: [210, 297], Letter: [215.9, 279.4], Legal: [215.9, 355.6], A5: [148, 210], A3: [297, 420] };
  function pageWidthPx(s) {
    const [w, h] = pageMm[s.page.size] || pageMm.A4;
    const pw = (s.page.orient === 'landscape' ? h : w) - 2 * s.page.margin;
    return Math.round(pw / 25.4 * 96);
  }

  /* ---------- Markdown to a simple document tree (for Word, PowerPoint, LaTeX) ---------- */
  function toAst(md) {
    const { body } = Render.splitFrontMatter(md);
    const toks = Render.md().parse(body, {});
    const fnotes = {};
    function inl(children) {
      const out = [], f = { b: 0, i: 0, s: 0, code: 0, mark: 0, sub: 0, sup: 0, u: 0 }; let link = null;
      for (const t of children || []) {
        const flags = () => ({ b: !!f.b, i: !!f.i, s: !!f.s, mark: !!f.mark, sub: !!f.sub, sup: !!f.sup, u: !!f.u, link });
        switch (t.type) {
          case 'text': case 'emoji': if (t.content) out.push(Object.assign({ text: t.content }, flags())); break;
          case 'softbreak': out.push(Object.assign({ text: ' ' }, flags())); break;
          case 'hardbreak': out.push({ br: true }); break;
          case 'code_inline': out.push(Object.assign({ text: t.content, code: true }, flags())); break;
          case 'strong_open': f.b++; break; case 'strong_close': f.b--; break;
          case 'em_open': f.i++; break; case 'em_close': f.i--; break;
          case 's_open': f.s++; break; case 's_close': f.s--; break;
          case 'mark_open': f.mark++; break; case 'mark_close': f.mark--; break;
          case 'sub_open': f.sub++; break; case 'sub_close': f.sub--; break;
          case 'sup_open': f.sup++; break; case 'sup_close': f.sup--; break;
          case 'ins_open': f.u++; break; case 'ins_close': f.u--; break;
          case 'link_open': link = t.attrGet('href'); break; case 'link_close': link = null; break;
          case 'image': out.push({ img: { src: t.attrGet('src'), alt: t.content || (t.children || []).map(c => c.content).join('') } }); break;
          case 'mk_math_inline': out.push(Object.assign({ math: t.content }, flags())); break;
          case 'footnote_ref': out.push({ fn: t.meta.id, label: String(t.meta.id + 1) }); break;
          case 'html_inline': {
            if (/^<br\s*\/?>$/i.test(t.content)) out.push({ br: true });
            else if (/^<input[^>]*checkbox/i.test(t.content)) out.push({ check: /checked/.test(t.content) });
            break;
          }
        }
      }
      return out;
    }
    function blocks(i, stop) {
      const out = [];
      while (i < toks.length) {
        const t = toks[i];
        if (stop && t.type === stop) return [out, i + 1];
        if (t.type === 'heading_open') { out.push({ type: 'heading', level: +t.tag[1], runs: inl(toks[i + 1].children) }); i += 3; continue; }
        if (t.type === 'paragraph_open') { out.push({ type: 'para', runs: inl(toks[i + 1].children) }); i += 3; continue; }
        if (t.type === 'bullet_list_open' || t.type === 'ordered_list_open') {
          const items = []; i++;
          while (toks[i] && toks[i].type === 'list_item_open') { const [b, n] = blocks(i + 1, 'list_item_close'); items.push(b); i = n; }
          out.push({ type: 'list', ordered: t.type === 'ordered_list_open', start: +(t.attrGet('start') || 1), items }); i++; continue;
        }
        if (t.type === 'blockquote_open') {
          const [b, n] = blocks(i + 1, 'blockquote_close');
          const first = b[0] && b[0].type === 'para' && b[0].runs[0] && b[0].runs[0].text && /^\[!(\w+)\]/.exec(b[0].runs[0].text);
          if (first) { b[0].runs[0] = Object.assign({}, b[0].runs[0], { text: b[0].runs[0].text.slice(first[0].length).replace(/^\s+/, '') }); out.push({ type: 'callout', kind: first[1].toLowerCase(), title: first[1][0] + first[1].slice(1).toLowerCase(), blocks: b }); }
          else out.push({ type: 'quote', blocks: b });
          i = n; continue;
        }
        if (t.type === 'fence' || t.type === 'code_block') {
          const lang = (t.info || '').trim().split(/\s+/)[0].toLowerCase();
          if (lang === 'mermaid') out.push({ type: 'mermaid', text: t.content });
          else if (lang === 'markmap') out.push({ type: 'markmap', text: t.content });
          else if (lang === 'math' || lang === 'katex') out.push({ type: 'math', tex: t.content.trim() });
          else out.push({ type: 'code', lang, text: t.content.replace(/\n$/, '') });
          i++; continue;
        }
        if (t.type === 'mk_math_block') { out.push({ type: 'math', tex: t.content }); i++; continue; }
        if (t.type === 'hr') { out.push({ type: 'hr' }); i++; continue; }
        if (t.type === 'html_block') {
          if (/page-break/.test(t.content)) out.push({ type: 'pagebreak' });
          else if (/data-toc/.test(t.content)) out.push({ type: 'toc' });
          else { const txt = new DOMParser().parseFromString(t.content, 'text/html').body.textContent.trim(); if (txt) out.push({ type: 'para', runs: [{ text: txt }] }); }
          i++; continue;
        }
        if (t.type === 'table_open') {
          const rows = []; let row = null, head = false; i++;
          while (toks[i].type !== 'table_close') {
            const x = toks[i];
            if (x.type === 'thead_open') head = true; if (x.type === 'tbody_open') head = false;
            if (x.type === 'tr_open') row = { header: head, cells: [] };
            if (x.type === 'tr_close') rows.push(row);
            if (x.type === 'th_open' || x.type === 'td_open') { const a = /text-align:(\w+)/.exec(x.attrGet('style') || ''); row.cells.push({ runs: inl(toks[i + 1].children), align: a ? a[1] : '' }); }
            i++;
          }
          out.push({ type: 'table', rows }); i++; continue;
        }
        if (t.type === 'dl_open') {
          const items = []; i++;
          while (toks[i].type !== 'dl_close') {
            if (toks[i].type === 'dt_open') { items.push({ term: inl(toks[i + 1].children), defs: [] }); i += 3; continue; }
            if (toks[i].type === 'dd_open') { const [b, n] = blocks(i + 1, 'dd_close'); items[items.length - 1].defs.push(...b); i = n; continue; }
            i++;
          }
          out.push({ type: 'dl', items }); i++; continue;
        }
        if (t.type === 'footnote_block_open') {
          i++;
          while (toks[i] && toks[i].type !== 'footnote_block_close') {
            if (toks[i].type === 'footnote_open') { const id = toks[i].meta.id; const [b, n] = blocks(i + 1, 'footnote_close'); fnotes[id] = b; i = n; continue; }
            i++;
          }
          i++; continue;
        }
        if (/^container_.*_open$/.test(t.type)) {
          const kind = t.type.slice(10, -5);
          const [b, n] = blocks(i + 1, t.type.replace(/_open$/, '_close'));
          const title = t.info.trim().slice(kind.length).trim();
          out.push({ type: 'callout', kind, title: title || kind[0].toUpperCase() + kind.slice(1), blocks: b });
          i = n; continue;
        }
        i++;
      }
      return [out, i];
    }
    const [tree] = blocks(0, null);
    // strip footnote back-references
    for (const k in fnotes) fnotes[k].forEach(b => b.runs && (b.runs = b.runs.filter(r => !(r.text && /↩/.test(r.text)))));
    return { blocks: tree, footnotes: fnotes };
  }
  const runsText = runs => (runs || []).map(r => r.text || (r.math ? r.math : '') || (r.img ? r.img.alt : '') || (r.br ? '\n' : '') || (r.check !== undefined ? (r.check ? '☑ ' : '☐ ') : '') || (r.fn !== undefined ? `[${r.label}]` : '')).join('');
  const blocksText = bs => bs.map(b => b.runs ? runsText(b.runs) : b.blocks ? blocksText(b.blocks) : b.text || '').join(' ');

  // Collect rendered pictures for diagrams and display maths from the stage, in document order
  async function renderedImages(art, bg) {
    const list = [];
    for (const el of art.querySelectorAll('.mk-mermaid, .mk-markmap, .mk-math-block')) {
      try {
        const blob = await elementPng(el, bg, 2);
        const r = el.getBoundingClientRect();
        let w = r.width, h = r.height;
        const svg = el.querySelector('svg'); if (svg && el.classList.contains('mk-mermaid')) { const sr = svg.getBoundingClientRect(); w = sr.width; h = sr.height; }
        list.push({ kind: el.classList.contains('mk-mermaid') ? 'mermaid' : el.classList.contains('mk-markmap') ? 'markmap' : 'math', blob, w, h });
      } catch (e) { list.push(null); }
    }
    return list;
  }
  async function imageData(src) {
    try {
      let blob;
      if (/^data:/.test(src)) blob = await (await fetch(src)).blob();
      else blob = await fetch(src, { mode: 'cors' }).then(r => { if (!r.ok) throw 0; return r.blob(); });
      let type = /png/.test(blob.type) ? 'png' : /gif/.test(blob.type) ? 'gif' : /bmp/.test(blob.type) ? 'bmp' : /jpe?g/.test(blob.type) ? 'jpg' : null;
      const url = URL.createObjectURL(blob);
      const img = await loadImg(url); URL.revokeObjectURL(url);
      if (!type) { // svg, webp → png
        const c = document.createElement('canvas'); c.width = img.naturalWidth || 600; c.height = img.naturalHeight || 400;
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        blob = await new Promise(r => c.toBlob(r, 'image/png')); type = 'png';
      }
      return { data: new Uint8Array(await blob.arrayBuffer()), type, w: img.naturalWidth || 600, h: img.naturalHeight || 400, blob };
    } catch (e) { return null; }
  }
  const fit = (w, h, maxW, maxH) => { const s = Math.min(1, maxW / w, maxH ? maxH / h : 1); return [Math.round(w * s), Math.round(h * s)]; };

  /* ---------- Word ---------- */
  async function toDocx(ctx, st) {
    const D = await lib.docx();
    const ast = toAst(ctx.md);
    const pics = await renderedImages(st.art, '#ffffff');
    let picI = 0;
    const children = [];
    let olInstance = 0;
    const font = ctx.settings.previewFont && !/mono/i.test(ctx.settings.previewFont) ? ctx.settings.previewFont : 'Calibri';
    const runs = async (rs, base = {}) => {
      const out = [];
      for (const r of rs) {
        if (r.br) { out.push(new D.TextRun({ text: '', break: 1 })); continue; }
        if (r.check !== undefined) { out.push(new D.TextRun({ text: r.check ? '☑ ' : '☐ ', font: 'Segoe UI Symbol' })); continue; }
        if (r.fn !== undefined) { out.push(new D.FootnoteReferenceRun(r.fn + 1)); continue; }
        if (r.img) {
          const im = await imageData(r.img.src);
          if (im) { const [w, h] = fit(im.w, im.h, 600, 800); out.push(new D.ImageRun({ type: im.type, data: im.data, transformation: { width: w, height: h }, altText: { title: r.img.alt || 'image', description: r.img.alt || 'image', name: 'image' } })); }
          else out.push(new D.TextRun({ text: `[${r.img.alt || 'image'}]`, italics: true }));
          continue;
        }
        const o = Object.assign({ text: r.math != null ? r.math : r.text, bold: r.b || base.bold, italics: r.i || base.italics || r.math != null, strike: r.s, subScript: r.sub, superScript: r.sup }, base.color ? { color: base.color } : {});
        if (r.u) o.underline = {};
        if (r.mark) o.highlight = 'yellow';
        if (r.code) { o.font = 'Consolas'; o.shading = { type: D.ShadingType.CLEAR, fill: 'EFF1F5', color: 'auto' }; }
        if (r.math != null) o.font = 'Cambria Math';
        if (r.link) out.push(new D.ExternalHyperlink({ link: r.link, children: [new D.TextRun(Object.assign(o, { style: 'Hyperlink' }))] }));
        else out.push(new D.TextRun(o));
      }
      return out;
    };
    const HL = [null, D.HeadingLevel.HEADING_1, D.HeadingLevel.HEADING_2, D.HeadingLevel.HEADING_3, D.HeadingLevel.HEADING_4, D.HeadingLevel.HEADING_5, D.HeadingLevel.HEADING_6];
    const imgPara = (p) => {
      if (!p) return new D.Paragraph({ children: [new D.TextRun({ text: '[diagram]', italics: true })] });
      const [w, h] = fit(p.w, p.h, 600, 820);
      return p.blob.arrayBuffer().then(ab => new D.Paragraph({ alignment: D.AlignmentType.CENTER, spacing: { after: 160 }, children: [new D.ImageRun({ type: 'png', data: new Uint8Array(ab), transformation: { width: w, height: h }, altText: { title: p.kind, description: p.kind, name: p.kind } })] }));
    };
    async function emit(bs, ctxB = {}) {
      const out = [];
      for (const b of bs) {
        if (b.type === 'heading') out.push(new D.Paragraph({ heading: HL[b.level], children: await runs(b.runs) }));
        else if (b.type === 'para') out.push(new D.Paragraph(Object.assign({ children: await runs(b.runs), spacing: { after: 140 } }, ctxB.indent ? { indent: { left: ctxB.indent } } : {}, ctxB.border ? { border: { left: { style: D.BorderStyle.SINGLE, size: 18, color: ctxB.border, space: 10 } } } : {}, ctxB.shade ? { shading: { type: D.ShadingType.CLEAR, fill: ctxB.shade, color: 'auto' } } : {})));
        else if (b.type === 'list') {
          const inst = b.ordered ? ++olInstance : 0;
          for (const item of b.items) {
            let first = true;
            for (const sub of item) {
              if (sub.type === 'para' && first) {
                out.push(new D.Paragraph({ children: await runs(sub.runs), numbering: b.ordered ? { reference: 'mk-num', level: ctxB.level || 0, instance: inst } : { reference: 'mk-bullet', level: ctxB.level || 0 }, spacing: { after: 60 } }));
                first = false;
              } else if (sub.type === 'list') out.push(...await emit([sub], Object.assign({}, ctxB, { level: (ctxB.level || 0) + 1 })));
              else out.push(...await emit([sub], Object.assign({}, ctxB, { indent: 720 * ((ctxB.level || 0) + 1) })));
            }
          }
        }
        else if (b.type === 'quote') out.push(...await emit(b.blocks, { indent: 360, border: 'B8C2D6' }));
        else if (b.type === 'callout') {
          const col = { note: '0969DA', tip: '1A7F37', important: '8250DF', warning: '9A6700', caution: 'CF222E', danger: 'CF222E', info: '0E7490' }[b.kind] || '0969DA';
          out.push(new D.Paragraph({ children: [new D.TextRun({ text: b.title, bold: true, color: col })], border: { left: { style: D.BorderStyle.SINGLE, size: 24, color: col, space: 10 } }, indent: { left: 240 } }));
          out.push(...await emit(b.blocks, { indent: 240, border: col }));
        }
        else if (b.type === 'code') {
          const lines = b.text.split('\n');
          out.push(new D.Paragraph({ style: 'Code', shading: { type: D.ShadingType.CLEAR, fill: 'F3F4F6', color: 'auto' }, border: { top: { style: D.BorderStyle.SINGLE, size: 4, color: 'D9DEE7', space: 4 }, bottom: { style: D.BorderStyle.SINGLE, size: 4, color: 'D9DEE7', space: 4 }, left: { style: D.BorderStyle.SINGLE, size: 4, color: 'D9DEE7', space: 4 }, right: { style: D.BorderStyle.SINGLE, size: 4, color: 'D9DEE7', space: 4 } }, spacing: { after: 160 }, children: lines.map((l, i) => new D.TextRun({ text: l, font: 'Consolas', size: 19, break: i ? 1 : 0 })) }));
        }
        else if (b.type === 'mermaid' || b.type === 'markmap' || b.type === 'math') out.push(await imgPara(pics[picI++]));
        else if (b.type === 'hr') out.push(new D.Paragraph({ border: { bottom: { style: D.BorderStyle.SINGLE, size: 6, color: 'C9CFDB', space: 1 } }, spacing: { after: 200 } }));
        else if (b.type === 'pagebreak') out.push(new D.Paragraph({ children: [new D.PageBreak()] }));
        else if (b.type === 'toc') out.push(new D.TableOfContents('Contents', { hyperlink: true, headingStyleRange: '1-3' }));
        else if (b.type === 'table') {
          const n = Math.max(...b.rows.map(r => r.cells.length));
          const rows = [];
          for (const r of b.rows) {
            const cells = [];
            for (let c = 0; c < n; c++) {
              const cell = r.cells[c] || { runs: [], align: '' };
              const al = cell.align === 'center' ? D.AlignmentType.CENTER : cell.align === 'right' ? D.AlignmentType.RIGHT : D.AlignmentType.LEFT;
              cells.push(new D.TableCell({ shading: r.header ? { type: D.ShadingType.CLEAR, fill: 'EEF2F8', color: 'auto' } : undefined, margins: { top: 60, bottom: 60, left: 100, right: 100 }, children: [new D.Paragraph({ alignment: al, children: await runs(cell.runs, r.header ? { bold: true } : {}) })] }));
            }
            rows.push(new D.TableRow({ children: cells, tableHeader: r.header }));
          }
          out.push(new D.Table({ rows, width: { size: 100, type: D.WidthType.PERCENTAGE } }));
          out.push(new D.Paragraph({ text: '' }));
        }
        else if (b.type === 'dl') {
          for (const it of b.items) {
            out.push(new D.Paragraph({ children: await runs(it.term, { bold: true }), spacing: { after: 40 } }));
            out.push(...await emit(it.defs, { indent: 480 }));
          }
        }
      }
      return out;
    }
    children.push(...await emit(ast.blocks));
    const footnotes = {};
    for (const k in ast.footnotes) footnotes[+k + 1] = { children: await emit(ast.footnotes[k]) };
    const levels = (kind) => Array.from({ length: 6 }, (_, l) => ({ level: l, format: kind === 'b' ? D.LevelFormat.BULLET : [D.LevelFormat.DECIMAL, D.LevelFormat.LOWER_LETTER, D.LevelFormat.LOWER_ROMAN][l % 3], text: kind === 'b' ? ['•', '◦', '▪'][l % 3] : `%${l + 1}.`, alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: 720 * (l + 1), hanging: 360 } } } }));
    const docObj = new D.Document({
      creator: 'Markly', title: ctx.title, features: { updateFields: ast.blocks.some(b => b.type === 'toc') },
      styles: { paragraphStyles: [{ id: 'Code', name: 'Code', basedOn: 'Normal', run: { font: 'Consolas', size: 19 }, paragraph: { spacing: { after: 160 } } }], default: { document: { run: { font, size: 22 } }, heading1: { run: { color: '1F3B73', size: 36, bold: true } }, heading2: { run: { color: '1F3B73', size: 30, bold: true } }, heading3: { run: { color: '1F3B73', size: 26, bold: true } } } },
      numbering: { config: [{ reference: 'mk-bullet', levels: levels('b') }, { reference: 'mk-num', levels: levels('n') }] },
      footnotes,
      sections: [{ properties: { page: { size: docxPageSize(ctx.settings, D), margin: { top: mmTw(ctx.settings.page.margin), bottom: mmTw(ctx.settings.page.margin), left: mmTw(ctx.settings.page.margin), right: mmTw(ctx.settings.page.margin) } } }, children }]
    });
    return D.Packer.toBlob(docObj);
  }
  const mmTw = mm => Math.round(mm / 25.4 * 1440);
  function docxPageSize(s, D) {
    const [w, h] = pageMm[s.page.size] || pageMm.A4;
    return { width: mmTw(w), height: mmTw(h), orientation: s.page.orient === 'landscape' ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT };
  }

  /* ---------- slides (PowerPoint and Beamer share the split) ---------- */
  function splitSlides(blocks) {
    const slides = [];
    const hasHr = blocks.some(b => b.type === 'hr');
    let cur = { title: '', blocks: [] };
    const push = () => { if (cur.title || cur.blocks.length) slides.push(cur); };
    for (const b of blocks) {
      if (hasHr && b.type === 'hr') { push(); cur = { title: '', blocks: [] }; continue; }
      if (b.type === 'heading' && (b.level <= 2 || (hasHr && !cur.title))) {
        if (!hasHr && (cur.title || cur.blocks.length)) { push(); cur = { title: '', blocks: [] }; }
        if (!cur.title) { cur.title = runsText(b.runs); cur.level = b.level; continue; }
      }
      if (b.type === 'pagebreak' || b.type === 'toc') continue;
      cur.blocks.push(b);
    }
    push();
    return slides;
  }
  async function toPptx(ctx, st) {
    const Pptx = await lib.pptx();
    const pptx = new Pptx();
    pptx.layout = 'LAYOUT_WIDE'; pptx.title = ctx.title; pptx.author = 'Markly';
    const ast = toAst(ctx.md);
    const pics = await renderedImages(st.art, '#ffffff');
    let picI = 0;
    // map each diagram block to its picture index in order
    const order = []; (function walk(bs) { for (const b of bs) { if (['mermaid', 'markmap', 'math'].includes(b.type)) b._pic = picI++; if (b.blocks) walk(b.blocks); if (b.items && b.type === 'list') b.items.forEach(walk); } })(ast.blocks);
    const slides = splitSlides(ast.blocks);
    const W = 13.333, H = 7.5, BLUE = '1F3B73';
    const toRuns = (rs, extra = {}) => rs.filter(r => !r.img).map(r => r.br ? { text: '', options: { breakLine: true } } : ({ text: r.check !== undefined ? (r.check ? '☑ ' : '☐ ') : r.fn !== undefined ? `[${r.label}]` : (r.math != null ? r.math : r.text || ''), options: Object.assign({ bold: r.b, italic: r.i || r.math != null, strike: r.s ? 'sngStrike' : undefined, underline: r.u ? { style: 'sng' } : undefined, highlight: r.mark ? 'FFFF00' : undefined, subscript: r.sub, superscript: r.sup, fontFace: r.code ? 'Consolas' : undefined, hyperlink: r.link ? { url: r.link } : undefined, color: r.link ? '0563C1' : undefined }, extra) }));
    for (let si = 0; si < slides.length; si++) {
      const sl = slides[si], s = pptx.addSlide();
      const isTitle = si === 0 && sl.level === 1 && sl.blocks.every(b => b.type === 'para') && sl.blocks.length <= 2;
      if (isTitle) {
        s.background = { color: 'F4F7FC' };
        s.addText(sl.title, { x: 0.8, y: 2.3, w: W - 1.6, h: 1.4, fontSize: 40, bold: true, color: BLUE, align: 'center', fontFace: 'Calibri' });
        if (sl.blocks.length) s.addText(sl.blocks.map(b => runsText(b.runs)).join('\n'), { x: 0.8, y: 3.8, w: W - 1.6, h: 1, fontSize: 20, color: '5B6478', align: 'center' });
        continue;
      }
      let y = 0.35;
      if (sl.title) { s.addText(sl.title, { x: 0.6, y, w: W - 1.2, h: 0.9, fontSize: 30, bold: true, color: BLUE, fontFace: 'Calibri', valign: 'middle' }); y = 1.35; }
      const text = [], visuals = [];
      const addList = (b, lvl) => {
        b.items.forEach((item, idx) => {
          item.forEach((sub, k) => {
            if (sub.type === 'para') text.push({ runs: toRuns(sub.runs), opts: { bullet: k === 0 ? (b.ordered ? { type: 'number', startAt: b.start } : true) : false, indentLevel: lvl } });
            else if (sub.type === 'list') addList(sub, lvl + 1);
          });
        });
      };
      const collect = (bs) => {
        for (const b of bs) {
          if (b.type === 'para') {
            const imgs = b.runs.filter(r => r.img); imgs.forEach(r => visuals.push({ img: r.img }));
            if (runsText(b.runs).trim()) text.push({ runs: toRuns(b.runs), opts: {} });
          }
          else if (b.type === 'heading') text.push({ runs: toRuns(b.runs, { bold: true, color: BLUE }), opts: {} });
          else if (b.type === 'list') addList(b, 0);
          else if (b.type === 'quote' || b.type === 'callout') { if (b.title) text.push({ runs: [{ text: b.title, options: { bold: true } }], opts: {} }); b.blocks.forEach(x => x.runs && text.push({ runs: toRuns(x.runs, { italic: b.type === 'quote', color: '5B6478' }), opts: {} })); }
          else if (b.type === 'code') visuals.push({ code: b.text });
          else if (b.type === 'table') visuals.push({ table: b });
          else if (['mermaid', 'markmap', 'math'].includes(b.type)) visuals.push({ pic: pics[b._pic] });
          else if (b.type === 'dl') b.items.forEach(it => { text.push({ runs: toRuns(it.term, { bold: true }), opts: {} }); it.defs.forEach(d => d.runs && text.push({ runs: toRuns(d.runs), opts: { indentLevel: 1 } })); });
        }
      };
      collect(sl.blocks);
      const bodyH = H - y - 0.4;
      const hasText = text.length > 0, hasVis = visuals.length > 0;
      const textW = hasVis && hasText ? (W - 1.2) * 0.48 : W - 1.2;
      if (hasText) {
        const arr = [];
        text.forEach((t, i) => t.runs.forEach((r, j) => arr.push({ text: r.text, options: Object.assign({}, r.options, j === 0 ? { bullet: t.opts.bullet, indentLevel: t.opts.indentLevel } : {}, j === t.runs.length - 1 ? { breakLine: true } : {}) })));
        s.addText(arr, { x: 0.6, y, w: textW, h: bodyH, fontSize: 20, color: '1C2333', valign: 'top', fit: 'shrink', paraSpaceAfter: 6, fontFace: 'Calibri' });
      }
      let vx = hasText ? 0.6 + textW + 0.3 : 0.6, vw = hasText ? W - vx - 0.6 : W - 1.2, vy = y, vh = bodyH / Math.max(1, visuals.length);
      for (const v of visuals) {
        if (v.code) s.addText(v.code, { x: vx, y: vy, w: vw, h: vh - 0.1, fontFace: 'Consolas', fontSize: 13, color: '1C2333', fill: { color: 'F3F4F6' }, valign: 'top', fit: 'shrink', margin: 8 });
        else if (v.table) {
          const rows = v.table.rows.map(r => r.cells.map(c => ({ text: runsText(c.runs), options: { bold: r.header, fill: r.header ? { color: 'EEF2F8' } : undefined, align: c.align || 'left' } })));
          s.addTable(rows, { x: vx, y: vy, w: vw, fontSize: 13, border: { type: 'solid', color: 'C9CFDB', pt: 0.75 }, autoPage: false, fontFace: 'Calibri' });
        }
        else if (v.pic || v.img) {
          let im = v.pic ? { blob: v.pic.blob, w: v.pic.w, h: v.pic.h } : await imageData(v.img.src);
          if (im) {
            const data = await blobToDataUrl(im.blob);
            const [w, h] = fit(im.w, im.h, vw * 96, (vh - 0.1) * 96);
            s.addImage({ data, x: vx + (vw - w / 96) / 2, y: vy, w: w / 96, h: h / 96 });
          }
        }
        vy += vh;
      }
    }
    if (!slides.length) pptx.addSlide().addText(ctx.title, { x: 0.8, y: 3, w: 11.7, h: 1.2, fontSize: 36, bold: true, align: 'center' });
    return pptx.write({ outputType: 'blob' });
  }

  /* ---------- Excel ---------- */
  async function toXlsx(ctx, st) {
    const XLSX = await lib.xlsx();
    const tables = [...st.art.querySelectorAll('table')].filter(t => !t.closest('.frontmatter'));
    if (!tables.length) throw new Error('this document has no tables to put in Excel');
    const wb = XLSX.utils.book_new(), used = new Set();
    tables.forEach((t, i) => {
      let h = null, n = t;
      while (n && !h) { let p = n.previousElementSibling; while (p && !/^H[1-6]$/.test(p.tagName)) p = p.previousElementSibling; h = p; n = n.parentElement; if (n === st.art) break; }
      let name = (h ? h.textContent.replace(/^#\s*/, '') : 'Table ' + (i + 1)).replace(/[\[\]:*?/\\]/g, ' ').trim().slice(0, 28) || 'Table ' + (i + 1);
      let nm = name, k = 2; while (used.has(nm.toLowerCase())) nm = name.slice(0, 26) + ' ' + k++;
      used.add(nm.toLowerCase());
      const ws = XLSX.utils.table_to_sheet(t, { raw: false });
      const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
      ws['!cols'] = Array.from({ length: range.e.c + 1 }, (_, c) => { let m = 8; for (let r = range.s.r; r <= range.e.r; r++) { const cell = ws[XLSX.utils.encode_cell({ r, c })]; if (cell) m = Math.max(m, String(cell.w || cell.v || '').length + 2); } return { wch: Math.min(60, m) }; });
      XLSX.utils.book_append_sheet(wb, ws, nm);
    });
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    return new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  /* ---------- LaTeX ---------- */
  const lstLang = { python: 'Python', py: 'Python', java: 'Java', c: 'C', cpp: 'C++', 'c++': 'C++', sql: 'SQL', html: 'HTML', xml: 'XML', bash: 'bash', sh: 'bash', shell: 'bash', r: 'R', matlab: 'Matlab', php: 'PHP', ruby: 'Ruby', perl: 'Perl', tex: 'TeX', latex: 'TeX' };
  function texEsc(s) {
    return String(s).replace(/\\/g, '\u0001').replace(/([&%$#_{}])/g, '\\$1').replace(/~/g, '\\textasciitilde{}').replace(/\^/g, '\\textasciicircum{}').replace(/\u0001/g, '\\textbackslash{}')
      .replace(/[“”]/g, m => m === '“' ? '``' : "''").replace(/[‘’]/g, m => m === '‘' ? '`' : "'").replace(/—/g, '---').replace(/–/g, '--').replace(/…/g, '\\ldots{}');
  }
  function toLatex(ctx, beamer) {
    const ast = toAst(ctx.md);
    const fn = ast.footnotes;
    const R = rs => rs.map(r => {
      if (r.br) return '\\\\\n';
      if (r.check !== undefined) return r.check ? '$\\boxtimes$ ' : '$\\square$ ';
      if (r.fn !== undefined) return '\\footnote{' + (fn[r.fn] ? fn[r.fn].map(b => b.runs ? R(b.runs) : '').join(' ') : '') + '}';
      if (r.img) return /^data:/.test(r.img.src) ? `% picture "${texEsc(r.img.alt || '')}" was embedded in Markdown; save it as a file and use \\includegraphics\n` : `\\includegraphics[width=0.8\\linewidth]{${r.img.src}}`;
      if (r.math != null) return '$' + r.math + '$';
      let t = r.code ? '\\texttt{' + texEsc(r.text) + '}' : texEsc(r.text);
      if (r.b) t = '\\textbf{' + t + '}'; if (r.i) t = '\\emph{' + t + '}'; if (r.s) t = '\\sout{' + t + '}'; if (r.u) t = '\\uline{' + t + '}';
      if (r.mark) t = '\\colorbox{yellow}{' + t + '}'; if (r.sub) t = '\\textsubscript{' + t + '}'; if (r.sup) t = '\\textsuperscript{' + t + '}';
      if (r.link) t = '\\href{' + r.link.replace(/([%#])/g, '\\$1') + '}{' + t + '}';
      return t;
    }).join('');
    const secs = beamer ? ['', '\\section', '\\subsection', '\\subsubsection', '\\paragraph', '\\subparagraph', '\\subparagraph'] : ['', '\\section', '\\subsection', '\\subsubsection', '\\paragraph', '\\subparagraph', '\\subparagraph'];
    let titleUsed = false;
    const B = (bs, inFrame) => bs.map(b => {
      switch (b.type) {
        case 'heading': return inFrame ? `\\textbf{${R(b.runs)}}\\par\n` : `${secs[b.level]}{${R(b.runs)}}\n`;
        case 'para': return R(b.runs) + '\n';
        case 'list': {
          const env = b.items.some(it => it[0] && it[0].runs && it[0].runs[0] && it[0].runs[0].check !== undefined) ? 'itemize' : b.ordered ? 'enumerate' : 'itemize';
          return `\\begin{${env}}\n` + b.items.map(it => '  \\item ' + B(it, inFrame).trim()).join('\n') + `\n\\end{${env}}\n`;
        }
        case 'quote': return '\\begin{quote}\n' + B(b.blocks, inFrame) + '\\end{quote}\n';
        case 'callout': return `\\begin{quote}\n\\textbf{${texEsc(b.title)}:} ` + B(b.blocks, inFrame) + '\\end{quote}\n';
        case 'code': return `\\begin{lstlisting}${lstLang[b.lang] ? `[language=${lstLang[b.lang]}]` : ''}\n${b.text}\n\\end{lstlisting}\n`;
        case 'math': return '\\[\n' + b.tex + '\n\\]\n';
        case 'mermaid': case 'markmap': return `% ${b.type} diagram: export it as PNG from Markly and include it with \\includegraphics\n\\begin{verbatim}\n${b.text}\\end{verbatim}\n`;
        case 'hr': return beamer ? '' : '\\noindent\\rule{\\linewidth}{0.4pt}\n';
        case 'pagebreak': return beamer ? '' : '\\newpage\n';
        case 'toc': return beamer ? '' : '\\tableofcontents\n';
        case 'table': {
          const n = Math.max(...b.rows.map(r => r.cells.length));
          const al = Array.from({ length: n }, (_, i) => { const a = (b.rows[0].cells[i] || {}).align; return a === 'center' ? 'c' : a === 'right' ? 'r' : 'l'; }).join('');
          let t = `\\begin{center}\n\\begin{tabular}{${al}}\n\\toprule\n`;
          b.rows.forEach((r, i) => { t += r.cells.map(c => R(c.runs)).join(' & ') + ' \\\\\n'; if (r.header && !(b.rows[i + 1] || {}).header) t += '\\midrule\n'; });
          return t + '\\bottomrule\n\\end{tabular}\n\\end{center}\n';
        }
        case 'dl': return '\\begin{description}\n' + b.items.map(it => `  \\item[${R(it.term)}] ` + B(it.defs, inFrame).trim()).join('\n') + '\n\\end{description}\n';
        default: return '';
      }
    }).join('\n');
    const s = ctx.settings;
    const paper = { A4: 'a4paper', Letter: 'letterpaper', Legal: 'legalpaper', A5: 'a5paper', A3: 'a3paper' }[s.page.size] || 'a4paper';
    const pkgs = `\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\usepackage{amsmath,amssymb}
\\usepackage{graphicx}
\\usepackage[normalem]{ulem}
\\usepackage{xcolor}
\\usepackage{booktabs}
\\usepackage{listings}
\\usepackage{hyperref}
\\lstset{basicstyle=\\ttfamily\\small,breaklines=true,frame=single,backgroundcolor=\\color{gray!8},columns=fullflexible}
% Made with Markly. For Tamil, other scripts or emoji, compile with XeLaTeX or LuaLaTeX and add \\usepackage{fontspec}.`;
    let blocks = ast.blocks;
    let title = ctx.title;
    if (blocks[0] && blocks[0].type === 'heading' && blocks[0].level === 1) { title = runsText(blocks[0].runs); blocks = blocks.slice(1); titleUsed = true; }
    if (!beamer) {
      return `\\documentclass[11pt,${paper}${s.page.orient === 'landscape' ? ',landscape' : ''}]{article}
${pkgs}
\\usepackage[margin=${s.page.margin}mm]{geometry}
\\title{${texEsc(title)}}
\\author{}
\\date{\\today}

\\begin{document}
${titleUsed ? '\\maketitle\n' : ''}
${B(blocks)}
\\end{document}
`;
    }
    const slides = splitSlides(ast.blocks);
    const first = slides[0] && slides[0].level === 1 ? slides.shift() : null;
    return `\\documentclass[aspectratio=169]{beamer}
\\usetheme{Madrid}
${pkgs.replace('\\usepackage{hyperref}\n', '')}
\\title{${texEsc(first ? first.title : title)}}
${first && first.blocks.length ? `\\subtitle{${texEsc(blocksText(first.blocks).slice(0, 120))}}` : ''}
\\date{\\today}

\\begin{document}

\\begin{frame}
\\titlepage
\\end{frame}

${slides.map(sl => `\\begin{frame}[fragile]{${texEsc(sl.title || '')}}
${B(sl.blocks, true)}
\\end{frame}
`).join('\n')}
\\end{document}
`;
  }

  /* ---------- EPUB ---------- */
  async function toEpub(ctx, st) {
    const JSZip = await lib.jszip();
    const zip = new JSZip();
    zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
    zip.file('META-INF/container.xml', '<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
    const clone = cleanClone(st.art);
    clone.querySelectorAll('.header-anchor').forEach(a => a.remove());
    clone.querySelectorAll('input').forEach(i => { const s = document.createElement('span'); s.textContent = i.checked ? '☑ ' : '☐ '; i.replaceWith(s); });
    // pictures: data URLs become files
    const media = []; let mi = 0;
    clone.querySelectorAll('img').forEach(img => {
      const src = img.getAttribute('src') || '';
      const m = /^data:image\/(png|jpe?g|gif|svg\+xml|webp);base64,(.*)$/.exec(src);
      if (m) { const e = m[1].replace('jpeg', 'jpg').replace('svg+xml', 'svg'); const name = `images/img${++mi}.${e}`; zip.file('OEBPS/' + name, m[2], { base64: true }); media.push({ id: 'img' + mi, href: name, type: 'image/' + m[1].replace('jpg', 'jpeg') }); img.setAttribute('src', name); }
      else if (!/^https?:/.test(src)) img.removeAttribute('src');
    });
    clone.querySelectorAll('.katex-html').forEach(n => n.remove());
    // split into chapters by the top heading level
    const top = clone.querySelector('h1') ? 'H1' : clone.querySelector('h2') ? 'H2' : null;
    const chapters = []; let cur = { title: ctx.title, nodes: [] };
    for (const n of [...clone.childNodes]) {
      if (top && n.nodeName === top) { if (cur.nodes.some(x => x.textContent && x.textContent.trim() || x.nodeName === 'IMG')) chapters.push(cur); cur = { title: n.textContent.replace(/^#\s*/, '').trim(), nodes: [] }; }
      cur.nodes.push(n);
    }
    chapters.push(cur);
    let css = (await fetchText('css/preview.css')) + '\n' + await fetchText(document.getElementById('hljsTheme').getAttribute('href'));
    css += '\n.md-body{max-width:none;padding:0 4px;min-height:0}body{margin:0 4px}';
    zip.file('OEBPS/style.css', css);
    const ser = new XMLSerializer();
    const xhtml = (title, inner) => `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en"><head><meta charset="UTF-8"/><title>${esc(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body><div class="md-body ${esc(ctx.preview.className.replace(/md-body/, ''))}">${inner}</div></body></html>`;
    chapters.forEach((c, i) => {
      const div = document.createElement('div'); c.nodes.forEach(n => div.appendChild(n));
      const inner = [...div.childNodes].map(n => ser.serializeToString(n)).join('').replace(/ xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/g, '');
      zip.file(`OEBPS/ch${i + 1}.xhtml`, xhtml(c.title, inner));
    });
    zip.file('OEBPS/nav.xhtml', xhtml('Contents', `<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>${chapters.map((c, i) => `<li><a href="ch${i + 1}.xhtml">${esc(c.title || 'Chapter ' + (i + 1))}</a></li>`).join('')}</ol></nav>`));
    const uidv = 'urn:uuid:' + (crypto.randomUUID ? crypto.randomUUID() : Date.now());
    const hasSvg = chapters.map(c => c.nodes.some(n => n.querySelector && n.querySelector('svg')));
    const hasMath = chapters.map(c => c.nodes.some(n => n.querySelector && n.querySelector('math')));
    zip.file('OEBPS/content.opf', `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">${uidv}</dc:identifier><dc:title>${esc(ctx.title)}</dc:title><dc:language>en</dc:language><dc:creator>Markly</dc:creator><meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta></metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="style.css" media-type="text/css"/>
${chapters.map((c, i) => `<item id="ch${i + 1}" href="ch${i + 1}.xhtml" media-type="application/xhtml+xml"${hasSvg[i] || hasMath[i] ? ` properties="${[hasSvg[i] ? 'svg' : '', hasMath[i] ? 'mathml' : ''].filter(Boolean).join(' ')}"` : ''}/>`).join('\n')}
${media.map(m => `<item id="${m.id}" href="${m.href}" media-type="${m.type}"/>`).join('\n')}
</manifest>
<spine>${chapters.map((c, i) => `<itemref idref="ch${i + 1}"/>`).join('')}</spine>
</package>`);
    return zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' });
  }

  /* ---------- PDF and PNG ---------- */
  async function toPdf(ctx) {
    const s = ctx.settings;
    const st = await stage(ctx, pageWidthPx(s));
    try {
      const html2pdf = await lib.html2pdf();
      st.art.querySelectorAll('.page-break').forEach(p => { p.style.border = '0'; p.classList.add('html2pdf__page-break'); });
      st.art.querySelectorAll('.code-copy,.mk-tools').forEach(n => n.remove());
      await flattenSvgs(st.art, ctx.theme.bg);
      st.art.style.padding = '0';
      const blob = await html2pdf().set({
        margin: s.page.margin, filename: safeName(ctx.title) + '.pdf',
        image: { type: 'jpeg', quality: 0.95 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: ctx.theme.bg, logging: false },
        jsPDF: { unit: 'mm', format: s.page.size.toLowerCase(), orientation: s.page.orient },
        pagebreak: { mode: ['css', 'legacy'], avoid: ['pre', 'tr', 'img', 'blockquote', '.mk-mermaid', '.mk-math-block', 'h1', 'h2', 'h3'] }
      }).from(st.art).outputPdf('blob');
      return blob;
    } finally { st.done(); }
  }
  // The PDF engine cannot draw some SVG content (mind maps), so swap those for pictures first
  async function flattenSvgs(root, bg) {
    for (const box of root.querySelectorAll('.mk-markmap, .mk-mermaid')) {
      const svg = box.querySelector('svg'); if (!svg) continue;
      try {
        const blob = await elementPng(box, bg, 2);
        const r = svg.getBoundingClientRect();
        const img = new Image(); img.src = await blobToDataUrl(blob); img.style.width = Math.round(r.width) + 'px'; img.style.maxWidth = '100%';
        await img.decode().catch(() => { });
        svg.replaceWith(img);
      } catch (e) { }
    }
  }
  async function toPng(ctx) {
    const st = await stage(ctx, 900);
    try {
      const h2i = await lib.h2i();
      st.art.querySelectorAll('.code-copy,.mk-tools').forEach(n => n.remove());
      st.art.style.padding = '32px';
      await sleep(50);
      return await h2i.toBlob(st.art, { pixelRatio: 2, backgroundColor: ctx.theme.bg, filter: n => !(n.classList && (n.classList.contains('mk-tools') || n.classList.contains('code-copy'))) });
    } finally { st.done(); }
  }

  async function exportAs(kind, ctx) {
    const name = safeName(ctx.title);
    const dl = (b, e) => UI.download(b, name + '.' + e);
    if (kind === 'copymd') { await UI.copyText(ctx.md); UI.toast('Markdown copied'); return; }
    if (kind === 'pdf') { dl(await toPdf(ctx), 'pdf'); UI.toast('PDF saved. For sharp text use "PDF (best quality, via print)".', false, 4500); return; }
    if (kind === 'png') { dl(await toPng(ctx), 'png'); return; }
    if (kind === 'tex' || kind === 'beamer') { dl(new Blob([toLatex(ctx, kind === 'beamer')], { type: 'application/x-tex' }), kind === 'beamer' ? 'slides.tex' : 'tex'); return; }
    const st = await stage(ctx, kind === 'pptx' ? 1000 : 800);
    try {
      if (kind === 'html') dl(new Blob([await standaloneHtml(ctx, st)], { type: 'text/html;charset=utf-8' }), 'html');
      else if (kind === 'copyhtml' || kind === 'copyhtmlsrc') {
        const html = await standaloneHtml(ctx, st);
        if (kind === 'copyhtmlsrc') { await UI.copyText(html); UI.toast('HTML code copied'); }
        else {
          try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([st.art.innerText], { type: 'text/plain' }) })]); UI.toast('Formatted text copied'); }
          catch (e) { const sel = getSelection(); const r = document.createRange(); r.selectNodeContents(st.art); sel.removeAllRanges(); sel.addRange(r); document.execCommand('copy'); sel.removeAllRanges(); UI.toast('Formatted text copied'); }
        }
      }
      else if (kind === 'txt') { const c = cleanClone(st.art); st.holder.appendChild(c); const t = c.innerText.replace(/\n{3,}/g, '\n\n'); c.remove(); dl(new Blob([t], { type: 'text/plain;charset=utf-8' }), 'txt'); }
      else if (kind === 'docx') dl(await toDocx(ctx, st), 'docx');
      else if (kind === 'pptx') dl(await toPptx(ctx, st), 'pptx');
      else if (kind === 'xlsx') dl(await toXlsx(ctx, st), 'xlsx');
      else if (kind === 'epub') dl(await toEpub(ctx, st), 'epub');
    } finally { st.done(); }
  }

  return { importFile, exportAs, htmlToMd, delimitedToTable, imageToDataUrl, safeName, svgString, svgToPng, toAst, toLatex, latexToMd, stage, lib };
})();
