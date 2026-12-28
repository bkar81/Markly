/* Markly renderer: Markdown to safe HTML, plus maths, diagrams, mind maps and code. (c) BYK. All Rights Reserved. */
window.Render = (function () {
  const { MarkdownIt, plugins: P, hljs, DOMPurify } = window.MK;

  /* ---------- lazy loading of libraries ---------- */
  const loaded = {};
  function loadScript(src) {
    if (!loaded[src]) loaded[src] = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = () => res(); s.onerror = () => { delete loaded[src]; rej(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    });
    return loaded[src];
  }
  function loadCSS(href) {
    if (!loaded[href]) loaded[href] = new Promise((res) => {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.onload = res; l.onerror = res;
      document.head.appendChild(l);
    });
    return loaded[href];
  }
  const Lib = {
    katex: () => Promise.all([loadCSS('lib/katex/katex.min.css'), loadScript('lib/katex/katex.min.js')]).then(() => loadScript('lib/katex/mhchem.min.js')).then(() => window.katex),
    mermaid: () => loadScript('lib/mermaid.min.js').then(() => window.mermaid),
    markmap: () => loadScript('lib/markmap.js').then(() => window.MarkmapLib)
  };

  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // attribute values are URI-encoded: the sanitizer drops attributes that contain markup-like text such as -->
  const enc = s => encodeURIComponent(s);
  const dec = s => { try { return decodeURIComponent(s); } catch (e) { return s; } };
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const slugify = s => s.trim().toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s+/g, '-');

  /* ---------- markdown-it plugins written for Markly ---------- */
  function mathPlugin(md) {
    md.inline.ruler.before('escape', 'mk_math_inline', (state, silent) => {
      const src = state.src, pos = state.pos;
      let open, close, display = false;
      if (src[pos] === '\\' && src[pos + 1] === '(') { open = '\\('; close = '\\)'; }
      else if (src[pos] === '\\' && src[pos + 1] === '[') { open = '\\['; close = '\\]'; display = true; }
      else if (src[pos] === '$') {
        if (src[pos + 1] === '$') { open = close = '$$'; display = true; }
        else { open = close = '$'; }
      } else return false;
      const start = pos + open.length;
      if (open === '$') {
        const c = src[start];
        if (!c || /\s/.test(c)) return false;
      }
      let end = start;
      while (true) {
        end = src.indexOf(close, end);
        if (end < 0) return false;
        if (src[end - 1] === '\\') { end += 1; continue; }
        if (open === '$') {
          if (/\s/.test(src[end - 1])) { end += 1; continue; }
          if (/\d/.test(src[end + 1] || '')) { end += 1; continue; }
        }
        break;
      }
      if (end === start) return false;
      if (!silent) {
        const t = state.push('mk_math_inline', 'span', 0);
        t.content = src.slice(start, end); t.markup = open; t.meta = { display };
      }
      state.pos = end + close.length;
      return true;
    });
    md.block.ruler.before('fence', 'mk_math_block', (state, startLine, endLine, silent) => {
      let pos = state.bMarks[startLine] + state.tShift[startLine], max = state.eMarks[startLine];
      if (state.sCount[startLine] - state.blkIndent >= 4) return false;
      const first = state.src.slice(pos, max).trim();
      let open, close;
      if (first.startsWith('$$')) { open = '$$'; close = '$$'; }
      else if (first.startsWith('\\[')) { open = '\\['; close = '\\]'; }
      else return false;
      let body = first.slice(open.length), line = startLine, found = false;
      if (body.trim().endsWith(close) && body.trim().length >= close.length) { body = body.trim().slice(0, -close.length); found = true; }
      else {
        const parts = [body];
        for (line = startLine + 1; line < endLine; line++) {
          const s = state.src.slice(state.bMarks[line] + state.tShift[line], state.eMarks[line]);
          if (s.trim().endsWith(close)) { parts.push(s.trim().slice(0, -close.length)); found = true; break; }
          parts.push(s);
        }
        body = parts.join('\n');
      }
      if (!found) return false;
      if (silent) return true;
      state.line = line + 1;
      const t = state.push('mk_math_block', 'div', 0);
      t.block = true; t.content = body.trim(); t.map = [startLine, state.line]; t.markup = open;
      return true;
    });
    md.renderer.rules.mk_math_inline = (tk, i) => `<span class="mk-math${tk[i].meta.display ? ' mk-math-dinline' : ''}" data-tex="${enc(tk[i].content)}" data-display="${tk[i].meta.display ? 1 : 0}"></span>`;
    md.renderer.rules.mk_math_block = (tk, i, o, env) => `<div class="mk-math-block" data-line="${tk[i].map[0] + (env.lineOffset || 0)}" data-tex="${enc(tk[i].content)}" data-display="1"></div>\n`;
  }

  function lineMapPlugin(md) {
    md.core.ruler.push('mk_lines', state => {
      const off = (state.env && state.env.lineOffset) || 0;
      for (const t of state.tokens) if (t.map && t.nesting !== -1 && t.type !== 'inline') t.attrSet('data-line', String(t.map[0] + off));
    });
  }

  function specialParagraphs(md) {
    // [TOC] and page breaks written on a line of their own
    md.core.ruler.after('block', 'mk_special', state => {
      const toks = state.tokens;
      for (let i = 0; i < toks.length - 2; i++) {
        if (toks[i].type !== 'paragraph_open' || toks[i + 1].type !== 'inline' || toks[i + 2].type !== 'paragraph_close') continue;
        const c = toks[i + 1].content.trim();
        let html = null;
        if (/^\[(toc|\[toc\])\]$/i.test(c) || /^\[\[_?toc_?\]\]$/i.test(c)) html = '<nav class="toc" data-toc="1"></nav>\n';
        else if (/^\\(pagebreak|newpage)$/.test(c) || /^<!--\s*page-?break\s*-->$/i.test(c)) html = '<div class="page-break"></div>\n';
        if (html) {
          const t = new state.Token('html_block', '', 0); t.content = html; t.map = toks[i].map; t.block = true;
          toks.splice(i, 3, t);
        }
      }
    });
    const prevHtml = md.renderer.rules.html_block;
    md.renderer.rules.html_block = (tk, i, o, env, self) => {
      const c = tk[i].content.trim();
      if (/^<!--\s*page-?break\s*-->$/i.test(c)) return '<div class="page-break"></div>\n';
      return prevHtml ? prevHtml(tk, i, o, env, self) : tk[i].content;
    };
  }

  let opts = { codeLines: true, breaks: false, typographer: true };
  function fenceRule(tk, idx, o, env) {
    const t = tk[idx];
    const info = (t.info || '').trim();
    const lang = info.split(/\s+/)[0].toLowerCase();
    const line = t.map ? t.map[0] + (env.lineOffset || 0) : '';
    const src = t.content;
    if (lang === 'mermaid') return `<div class="mk-mermaid" data-line="${line}" data-src="${enc(src)}"><div class="mk-pending">Drawing diagram…</div></div>\n`;
    if (lang === 'markmap' || lang === 'mindmap-md') return `<div class="mk-markmap" data-line="${line}" data-src="${enc(src)}"><div class="mk-pending">Drawing mind map…</div></div>\n`;
    if (lang === 'math' || lang === 'katex') return `<div class="mk-math-block" data-line="${line}" data-tex="${enc(src.trim())}" data-display="1"></div>\n`;
    let body;
    const l = lang && hljs.getLanguage(lang) ? lang : '';
    try { body = l ? hljs.highlight(src, { language: l, ignoreIllegals: true }).value : esc(src); } catch (e) { body = esc(src); }
    const n = src.replace(/\n$/, '').split('\n').length;
    let gut = ''; for (let i = 1; i <= n; i++) gut += i + (i < n ? '\n' : '');
    return `<pre class="mk-code hljs-pre${opts.codeLines ? ' has-ln' : ''}" data-line="${line}" data-lang="${esc(lang)}">${lang ? `<span class="code-lang">${esc(lang)}</span>` : ''}<code class="hljs${l ? ' language-' + l : ''}"><span class="code-gutter">${gut}</span><span class="code-text">${body.replace(/\n$/, '')}</span></code></pre>\n`;
  }

  function build() {
    const md = new MarkdownIt({ html: true, linkify: true, typographer: opts.typographer, breaks: opts.breaks });
    md.use(P.taskLists, { enabled: true, label: false });
    md.use(P.emoji).use(P.footnote).use(P.sub).use(P.sup).use(P.mark).use(P.deflist).use(P.abbr).use(P.ins);
    for (const kind of ['note', 'tip', 'info', 'important', 'warning', 'caution', 'danger', 'details']) {
      md.use(P.container, kind, {
        render(tk, i) {
          const m = tk[i].info.trim().slice(kind.length).trim();
          if (tk[i].nesting === 1) {
            if (kind === 'details') return `<details><summary>${md.utils.escapeHtml(m || 'Details')}</summary>\n`;
            return `<div class="admonition al-${kind}"><p class="admonition-title">${md.utils.escapeHtml(m || kind[0].toUpperCase() + kind.slice(1))}</p>\n`;
          }
          return kind === 'details' ? '</details>\n' : '</div>\n';
        }
      });
    }
    md.use(P.anchor, { slugify, permalink: P.anchor.permalink.linkInsideHeader({ symbol: '#', placement: 'before', class: 'header-anchor', ariaHidden: true }) });
    md.use(mathPlugin).use(specialParagraphs).use(lineMapPlugin);
    md.renderer.rules.fence = fenceRule;
    md.renderer.rules.code_block = (tk, i, o, env) => { const t = tk[i], s = t.info; t.info = ''; const r = fenceRule(tk, i, o, env); t.info = s; return r; };
    md.validateLink = url => !/^\s*(javascript|vbscript):/i.test(url);
    return md;
  }
  let md = build();
  function configure(o) { opts = Object.assign(opts, o); md = build(); }

  /* ---------- front matter ---------- */
  function splitFrontMatter(src) {
    const m = /^---[ \t]*\r?\n([\s\S]*?)\r?\n(---|\.\.\.)[ \t]*(\r?\n|$)/.exec(src);
    if (!m) return { fm: null, body: src, offset: 0 };
    const offset = m[0].split('\n').length - 1;
    return { fm: m[1], body: src.slice(m[0].length), offset };
  }
  function frontMatterHtml(fm) {
    const rows = [];
    for (const line of fm.split(/\r?\n/)) {
      const k = /^([A-Za-z0-9_ -]+):\s*(.*)$/.exec(line);
      if (k) rows.push(`<tr><th>${esc(k[1])}</th><td>${esc(k[2].replace(/^["']|["']$/g, ''))}</td></tr>`);
    }
    return `<details class="frontmatter" data-line="0"><summary>Front matter</summary>${rows.length ? `<table>${rows.join('')}</table>` : `<pre><code>${esc(fm)}</code></pre>`}</details>\n`;
  }

  function toHtml(src) {
    const { fm, body, offset } = splitFrontMatter(src || '');
    const html = (fm !== null ? frontMatterHtml(fm) : '') + md.render(body, { lineOffset: offset });
    return DOMPurify.sanitize(html, {
      ADD_TAGS: ['input', 'details', 'summary', 'nav'],
      ADD_ATTR: ['target', 'checked', 'disabled', 'data-line', 'data-src', 'data-tex', 'data-display', 'data-lang', 'data-toc', 'aria-hidden'],
      FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form'],
      ALLOW_DATA_ATTR: true
    });
  }

  /* ---------- post-processing in the page ---------- */
  const katexCache = new Map();
  const mermaidCache = new Map();
  let markmapNodes = new Map();
  let mmTheme = 'default', dark = false, fontFam = '';
  function setLook(o) { if ('dark' in o) dark = o.dark; if ('font' in o) fontFam = o.font; mmTheme = dark ? 'dark' : 'default'; }

  function alerts(root) {
    root.querySelectorAll('blockquote').forEach(bq => {
      const p = bq.firstElementChild;
      if (!p || p.tagName !== 'P') return;
      const m = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION|INFO|DANGER)\]\s*/i.exec(p.innerHTML);
      if (!m) return;
      const kind = m[1].toLowerCase();
      p.innerHTML = p.innerHTML.slice(m[0].length).replace(/^<br>\s*/, '');
      if (!p.textContent.trim() && !p.querySelector('img')) p.remove();
      const div = document.createElement('div');
      div.className = 'markdown-alert al-' + kind;
      if (bq.dataset.line) div.dataset.line = bq.dataset.line;
      div.innerHTML = `<p class="markdown-alert-title">${kind[0].toUpperCase() + kind.slice(1)}</p>`;
      while (bq.firstChild) div.appendChild(bq.firstChild);
      bq.replaceWith(div);
    });
  }
  function toc(root) {
    const navs = root.querySelectorAll('nav[data-toc]');
    if (!navs.length) return;
    const hs = [...root.querySelectorAll('h1,h2,h3,h4')].filter(h => h.id);
    if (!hs.length) return navs.forEach(n => n.innerHTML = '<b>Contents</b><p class="muted">No headings yet.</p>');
    const min = Math.min(...hs.map(h => +h.tagName[1]));
    let html = '<b>Contents</b><ul>', level = min;
    for (const h of hs) {
      const l = +h.tagName[1];
      while (level < l) { html += '<ul>'; level++; }
      while (level > l) { html += '</ul>'; level--; }
      const txt = h.textContent.replace(/^#\s*/, '');
      html += `<li><a href="#${esc(h.id)}">${esc(txt)}</a></li>`;
    }
    while (level-- >= min) html += '</ul>';
    navs.forEach(n => n.innerHTML = html);
  }
  function codeTools(root) {
    root.querySelectorAll('pre.mk-code').forEach(pre => {
      if (pre.querySelector('.code-copy')) return;
      const b = document.createElement('button');
      b.className = 'code-copy'; b.type = 'button'; b.title = 'Copy code'; b.setAttribute('aria-label', 'Copy code');
      b.innerHTML = '<svg><use href="#i-copy"/></svg>';
      pre.appendChild(b);
    });
  }
  function links(root) {
    root.querySelectorAll('a[href]').forEach(a => {
      const h = a.getAttribute('href');
      if (/^https?:|^mailto:/i.test(h)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    });
  }

  async function maths(root) {
    const els = root.querySelectorAll('[data-tex]');
    if (!els.length) return;
    const katex = window.katex || await Lib.katex().catch(() => null);
    els.forEach(el => {
      const tex = dec(el.dataset.tex), display = el.dataset.display === '1';
      const key = (display ? 'D' : 'I') + tex;
      let html = katexCache.get(key);
      if (!html) {
        if (!katex) { el.textContent = tex; return; }
        try { html = katex.renderToString(tex, { displayMode: display, throwOnError: false, output: 'htmlAndMathml', strict: 'ignore', trust: false }); }
        catch (e) { html = `<span class="mk-math-err">${esc(e.message)}</span>`; }
        katexCache.set(key, html);
        if (katexCache.size > 800) katexCache.delete(katexCache.keys().next().value);
      }
      el.innerHTML = html;
    });
  }

  let mermaidReady = null, mermaidInitTheme = null, mmCounter = 0;
  async function mermaids(root) {
    const els = [...root.querySelectorAll('.mk-mermaid[data-src]')];
    if (!els.length) return;
    const pending = [];
    for (const el of els) {
      const key = mmTheme + '|' + fontFam + '|' + el.dataset.src;
      el._src = dec(el.dataset.src);
      if (mermaidCache.has(key)) { setMermaid(el, mermaidCache.get(key)); continue; }
      pending.push([el, key]);
    }
    if (!pending.length) return;
    const mermaid = await (mermaidReady || (mermaidReady = Lib.mermaid())).catch(() => null);
    if (!mermaid) { pending.forEach(([el]) => el.innerHTML = '<div class="mk-pending">Diagram library could not load.</div>'); return; }
    if (mermaidInitTheme !== mmTheme + fontFam) {
      mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: mmTheme, htmlLabels: false, flowchart: { htmlLabels: false }, fontFamily: fontFam || 'sans-serif' });
      mermaidInitTheme = mmTheme + fontFam;
    }
    for (const [el, key] of pending) {
      let out;
      try {
        const r = await mermaid.render('mkm' + (++mmCounter), el._src);
        out = { svg: r.svg };
      } catch (e) {
        out = { err: (e && (e.message || e.str)) || String(e) };
        document.querySelectorAll('[id^="dmkm"]').forEach(n => n.remove());
      }
      mermaidCache.set(key, out);
      if (mermaidCache.size > 200) mermaidCache.delete(mermaidCache.keys().next().value);
      if (el.isConnected || root.contains(el)) setMermaid(el, out);
    }
  }
  function setMermaid(el, out) {
    if (out.err) { el.innerHTML = `<div class="mk-math-err">Diagram error: ${esc(out.err)}</div>`; return; }
    el.innerHTML = out.svg + '<div class="mk-tools"><button type="button" data-act="svg">SVG</button><button type="button" data-act="png">PNG</button></div>';
  }

  let mmTransformer = null;
  async function markmaps(root, isLive) {
    const els = [...root.querySelectorAll('.mk-markmap[data-src]')];
    const used = new Map();
    if (!els.length) { if (isLive) markmapNodes = used; return; }
    const lib = await Lib.markmap().catch(() => null);
    if (!lib) { els.forEach(el => el.innerHTML = '<div class="mk-pending">Mind map library could not load.</div>'); return; }
    if (!mmTransformer) mmTransformer = new lib.Transformer();
    for (const el of els) {
      const key = (dark ? 'd|' : 'l|') + el.dataset.src;
      let node = isLive ? markmapNodes.get(key) : null;
      if (node && !used.has(key)) { el.innerHTML = ''; el.appendChild(node); el.appendChild(mmTools()); used.set(key, node); continue; }
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      el.innerHTML = '';
      el.appendChild(svg);
      svg.setAttribute('width', Math.max(200, el.clientWidth || 800));
      svg.setAttribute('height', 420);
      if (dark) svg.style.color = '#e6edf3';
      try {
        const { root: tree } = mmTransformer.transform(dec(el.dataset.src));
        const mm = lib.Markmap.create(svg, { autoFit: true, duration: 0, maxWidth: 260, maxInitialScale: 1 }, tree);
        svg._mm = mm;
      } catch (e) { el.innerHTML = `<div class="mk-math-err">Mind map error: ${esc(e.message)}</div>`; continue; }
      el.appendChild(mmTools());
      if (isLive) used.set(key, svg);
    }
    if (isLive) markmapNodes = used;
  }
  function mmTools() {
    const tools = document.createElement('div');
    tools.className = 'mk-tools';
    tools.innerHTML = '<button type="button" data-act="fit">Fit</button><button type="button" data-act="svg">SVG</button><button type="button" data-act="png">PNG</button>';
    return tools;
  }
  function refitMarkmaps(root) {
    (root || document).querySelectorAll('.mk-markmap svg').forEach(s => { try { s._mm && s._mm.fit(); } catch (e) { } });
  }

  // Render into an element. live=true keeps diagram nodes between keystrokes.
  async function into(el, src, live) {
    el.innerHTML = toHtml(src);
    alerts(el); toc(el); codeTools(el); links(el);
    await maths(el);
    await Promise.all([mermaids(el), markmaps(el, live)]);
  }
  // Wait for all rendering (used before export)
  async function full(el, src) { await into(el, src, false); }

  return { enc, dec, into, full, toHtml, configure, setLook, loadScript, loadCSS, Lib, esc, hash, slugify, refitMarkmaps, splitFrontMatter, md: () => md };
})();
