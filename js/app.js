/* Markly main screen: tabs, modes, toolbar, menus, settings and dialogs. (c) BYK. All Rights Reserved. */
(function () {
  const D = window.MarklyData;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = Render.esc;
  const icon = n => `<svg><use href="#i-${n}"/></svg>`;
  const isNarrow = () => window.matchMedia('(max-width: 759px)').matches;
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  /* ---------- settings ---------- */
  const DEFAULTS = {
    appTheme: 'auto', previewTheme: 'github', codeTheme: 'auto',
    previewFont: '', headingFont: '', codeFont: '', fontSize: 16, lineHeight: 1.65, width: 860,
    editorFont: 'JetBrains Mono', editorSize: 15, wrap: true, lineNumbers: false, codeLines: true,
    syncScroll: true, breaks: false, typographer: true, spellcheck: false, pasteRich: true,
    mode: 'split', mobileMode: 'edit', splitRatio: 0.5,
    page: { size: 'A4', orient: 'portrait', margin: 18, header: '', footer: '' },
    customCss: '', styleTemplates: [], activeStyle: ''
  };
  let S = Store.settings.load(DEFAULTS);
  S.page = Object.assign({}, DEFAULTS.page, S.page);
  const save = () => Store.settings.save(S);

  /* ---------- UI helpers ---------- */
  const UI = window.UI = {
    toast(msg, err, ms) {
      const t = document.createElement('div');
      t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg;
      $('#toasts').appendChild(t);
      setTimeout(() => t.remove(), ms || (err ? 4500 : 2600));
    },
    modal({ title, body, buttons = [], wide, full, onClose, cls }) {
      const wrap = document.createElement('div');
      wrap.className = 'modal-wrap';
      wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''} ${full ? 'full' : ''} ${cls || ''}" role="dialog" aria-modal="true"><div class="modal-h"><h3></h3><button class="ib" data-x title="Close" aria-label="Close">${icon('x')}</button></div><div class="modal-b"></div>${buttons.length ? '<div class="modal-f"></div>' : ''}</div>`;
      $('h3', wrap).textContent = title;
      const b = $('.modal-b', wrap);
      if (typeof body === 'string') b.innerHTML = body; else if (body) b.appendChild(body);
      const close = (v) => { wrap.remove(); document.removeEventListener('keydown', onKey); onClose && onClose(v); };
      const onKey = e => { if (e.key === 'Escape' && wrap === $('#modalRoot').lastElementChild) close(); };
      document.addEventListener('keydown', onKey);
      $('[data-x]', wrap).onclick = () => close();
      wrap.addEventListener('mousedown', e => { if (e.target === wrap) wrap._down = true; });
      wrap.addEventListener('click', e => { if (e.target === wrap && wrap._down) close(); wrap._down = false; });
      const f = $('.modal-f', wrap);
      for (const bt of buttons) {
        const el = document.createElement('button');
        el.className = 'btn ' + (bt.cls || ''); el.textContent = bt.label;
        el.onclick = async () => { const r = bt.onClick ? await bt.onClick(wrap) : undefined; if (r !== false) close(bt.value); };
        f.appendChild(el);
      }
      $('#modalRoot').appendChild(wrap);
      const first = $('input,select,textarea', b); if (first && !isNarrow()) setTimeout(() => first.focus(), 30);
      return { el: wrap, body: b, close };
    },
    confirm(title, msg, okLabel = 'OK', danger) {
      return new Promise(res => UI.modal({ title, body: `<p>${esc(msg)}</p>`, onClose: v => res(!!v), buttons: [{ label: 'Cancel', value: false }, { label: okLabel, cls: danger ? 'pri danger' : 'pri', value: true }] }));
    },
    prompt(title, label, value = '') {
      return new Promise(res => {
        let val = null;
        const m = UI.modal({
          title, body: `<label class="field"><span>${esc(label)}</span><input type="text" value="${esc(value)}"></label>`,
          onClose: () => res(val),
          buttons: [{ label: 'Cancel' }, { label: 'OK', cls: 'pri', onClick: w => { val = $('input', w).value; } }]
        });
        const inp = $('input', m.body); inp.addEventListener('keydown', e => { if (e.key === 'Enter') { val = inp.value; m.close(); } });
        setTimeout(() => { inp.focus(); inp.select(); }, 40);
      });
    },
    popover(anchor, groups) {
      document.querySelectorAll('.pop').forEach(p => p.remove());
      const p = document.createElement('div'); p.className = 'pop'; p.setAttribute('role', 'menu');
      for (const g of groups) {
        if (g.title) p.insertAdjacentHTML('beforeend', `<h4>${esc(g.title)}</h4>`);
        for (const it of g.items) {
          const b = document.createElement('button'); b.className = 'mitem';
          b.innerHTML = (it.icon ? icon(it.icon) : '') + `<span>${esc(it.label)}</span>` + (it.kbd ? `<kbd>${esc(it.kbd)}</kbd>` : '');
          b.onclick = () => { p.remove(); it.run(); };
          p.appendChild(b);
        }
      }
      document.body.appendChild(p);
      const r = anchor.getBoundingClientRect(), pw = p.offsetWidth, ph = p.offsetHeight;
      let left = Math.min(r.left, innerWidth - pw - 8), top = r.bottom + 6;
      if (top + ph > innerHeight - 8) top = Math.max(8, r.top - ph - 6);
      p.style.left = Math.max(8, left) + 'px'; p.style.top = top + 'px';
      setTimeout(() => document.addEventListener('pointerdown', function h(e) { if (!p.contains(e.target)) { p.remove(); document.removeEventListener('pointerdown', h); } }), 0);
      return p;
    },
    download(blob, name) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 20000);
    },
    busy(msg) {
      const m = UI.modal({ title: msg || 'Working…', body: '<p class="muted">Please wait. This runs on your device.</p>' });
      $('[data-x]', m.el).style.display = 'none';
      return m;
    }
  };

  /* ---------- documents ---------- */
  let docs = [], active = null;
  const doc = () => docs.find(d => d.id === active);
  const titleFrom = (text, fallback) => {
    const m = /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/m.exec(Render.splitFrontMatter(text).body) || /^title:\s*(.+)$/m.exec(text);
    return (m ? m[1].replace(/[*_`[\]]/g, '').trim().slice(0, 60) : '') || fallback || 'Untitled';
  };
  async function newDoc(content = '', title, extra) {
    const d = Object.assign({ id: uid(), content, title: title || titleFrom(content, 'Untitled'), autoTitle: !title, created: Date.now(), updated: Date.now(), order: (docs.length ? Math.max(...docs.map(x => x.order || 0)) : 0) + 1 }, extra || {});
    docs.push(d);
    await Store.putDoc(d);
    switchTab(d.id);
    return d;
  }
  function switchTab(id) {
    if (active === id) return;
    const prev = active;
    if (prev) { const p = doc(); if (p) p.scroll = $('#previewPane').scrollTop; }
    active = id;
    Store.set('active', id);
    const d = doc();
    Editor.switchTo(id, d.content, prev);
    renderTabs();
    schedule(0, true);
    requestAnimationFrame(() => { $('#previewPane').scrollTop = d.scroll || 0; });
  }
  async function closeTab(id) {
    const d = docs.find(x => x.id === id);
    if (!d) return;
    if (d.content.trim() && !(await UI.confirm('Close document?', `"${d.title}" will be removed from Markly. Export or download it first if you need a copy.`, 'Close', true))) return;
    docs = docs.filter(x => x.id !== id);
    Editor.forget(id);
    await Store.delDoc(id);
    if (!docs.length) { await newDoc(''); return; }
    if (active === id) { active = null; switchTab(docs[docs.length - 1].id); } else renderTabs();
  }
  async function renameTab(id) {
    const d = docs.find(x => x.id === id);
    const t = await UI.prompt('Rename document', 'Name', d.title);
    if (t === null) return;
    d.title = t.trim() || titleFrom(d.content);
    d.autoTitle = !t.trim();
    await Store.putDoc(d); renderTabs();
  }
  function renderTabs() {
    const nav = $('#tabs');
    nav.innerHTML = '';
    for (const d of docs) {
      const t = document.createElement('div');
      t.className = 'tab' + (d.id === active ? ' active' : '');
      t.setAttribute('role', 'tab'); t.dataset.id = d.id; t.title = d.title + (d.fileName ? ` (${d.fileName})` : '') + ' · double-tap to rename';
      t.innerHTML = `<span class="dot"></span><span class="t"></span><button class="x" title="Close" aria-label="Close document">${icon('x')}</button>`;
      $('.t', t).textContent = d.title;
      t.onclick = e => { if (e.target.closest('.x')) return closeTab(d.id); switchTab(d.id); };
      t.ondblclick = () => renameTab(d.id);
      let lp; t.addEventListener('touchstart', () => { lp = setTimeout(() => renameTab(d.id), 650); }, { passive: true });
      t.addEventListener('touchend', () => clearTimeout(lp)); t.addEventListener('touchmove', () => clearTimeout(lp), { passive: true });
      nav.appendChild(t);
    }
    const a = $('.tab.active', nav); if (a) a.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    document.title = (doc() ? doc().title + ' · ' : '') + 'Markly';
  }

  /* ---------- autosave and preview ---------- */
  let saveT = null, renderT = null, lastRendered = null;
  function onEdit(text) {
    const d = doc(); if (!d) return;
    d.content = text; d.updated = Date.now();
    if (d.autoTitle) { const nt = titleFrom(text); if (nt !== d.title) { d.title = nt; renderTabs(); } }
    $('#stSaved').textContent = 'Saving…'; $('#stSaved').classList.add('saving');
    clearTimeout(saveT);
    saveT = setTimeout(async () => { await Store.putDoc(d); $('#stSaved').textContent = 'Saved'; $('#stSaved').classList.remove('saving'); }, 450);
    schedule(text.length > 60000 ? 400 : 140);
  }
  function schedule(ms, force) {
    clearTimeout(renderT);
    renderT = setTimeout(() => renderPreview(force), ms);
  }
  async function renderPreview(force) {
    const d = doc(); if (!d) return;
    stats(d.content);
    if (!force && lastRendered === d.content + '|' + d.id) return;
    lastRendered = d.content + '|' + d.id;
    const pane = $('#previewPane'), top = pane.scrollTop;
    await Render.into($('#preview'), d.content, true);
    if (Math.abs(pane.scrollTop - top) > 2) pane.scrollTop = top;
    buildScrollMap();
  }
  function stats(t) {
    const words = (t.match(/[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu) || []).length;
    $('#stWords').textContent = words.toLocaleString() + ' words';
    $('#stChars').textContent = t.length.toLocaleString() + ' chars';
    $('#stLines').textContent = (t.split('\n').length).toLocaleString() + ' lines';
    $('#stRead').textContent = Math.max(1, Math.round(words / 220)) + ' min read';
  }

  /* ---------- sync scroll ---------- */
  let map = [], lock = 0;
  function buildScrollMap() {
    const pane = $('#previewPane'), base = pane.getBoundingClientRect().top - pane.scrollTop;
    map = $$('#preview [data-line]').map(e => ({ line: +e.dataset.line, top: e.getBoundingClientRect().top - base })).filter(x => !isNaN(x.line)).sort((a, b) => a.line - b.line || a.top - b.top);
    // keep monotonic tops
    const out = []; let last = -1;
    for (const m of map) if (m.top > last) { out.push(m); last = m.top; }
    map = out;
  }
  function editorToPreview() {
    if (!S.syncScroll || effectiveMode() !== 'split' || !map.length) return;
    if (lock === 2) return;
    lock = 1; clearTimeout(editorToPreview.t); editorToPreview.t = setTimeout(() => lock = 0, 80);
    const v = Editor.view();
    if (v.scrollDOM.scrollTop <= 2) { $('#previewPane').scrollTop = 0; return; }
    if (v.scrollDOM.scrollTop + v.scrollDOM.clientHeight >= v.scrollDOM.scrollHeight - 2) { const p = $('#previewPane'); p.scrollTop = p.scrollHeight; return; }
    const line = Editor.topLine();
    let i = 0; while (i < map.length - 1 && map[i + 1].line <= line) i++;
    const a = map[i], b = map[i + 1] || { line: Editor.view().state.doc.lines, top: $('#preview').scrollHeight };
    const f = b.line > a.line ? (line - a.line) / (b.line - a.line) : 0;
    $('#previewPane').scrollTop = a.top + (b.top - a.top) * Math.max(0, Math.min(1, f)) - 8;
  }
  function previewToEditor() {
    if (!S.syncScroll || effectiveMode() !== 'split' || !map.length) return;
    if (lock === 1) return;
    lock = 2; clearTimeout(previewToEditor.t); previewToEditor.t = setTimeout(() => lock = 0, 80);
    const pane = $('#previewPane'), y = pane.scrollTop + 8;
    if (pane.scrollTop <= 2) { Editor.view().scrollDOM.scrollTop = 0; return; }
    if (pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 2) { const s = Editor.view().scrollDOM; s.scrollTop = s.scrollHeight; return; }
    let i = 0; while (i < map.length - 1 && map[i + 1].top <= y) i++;
    const a = map[i], b = map[i + 1] || { line: Editor.view().state.doc.lines, top: $('#preview').scrollHeight };
    const f = b.top > a.top ? (y - a.top) / (b.top - a.top) : 0;
    Editor.scrollToLine(a.line + (b.line - a.line) * Math.max(0, Math.min(1, f)));
  }

  /* ---------- view modes ---------- */
  function effectiveMode() { return isNarrow() ? (S.mobileMode === 'split' ? 'edit' : S.mobileMode) : S.mode; }
  function setMode(m) {
    if (isNarrow()) S.mobileMode = m; else S.mode = m;
    save(); applyMode();
  }
  function applyMode() {
    const m = effectiveMode();
    const ws = $('#workspace');
    ws.className = 'mode-' + m;
    $$('#modeSeg button').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
    document.body.classList.toggle('mode-preview-only', m === 'preview');
    if (m === 'split') { $('#editorPane').style.flex = `0 0 ${S.splitRatio * 100}%`; $('#previewPane').style.flex = '1 1 0'; }
    else { $('#editorPane').style.flex = ''; $('#previewPane').style.flex = ''; }
    requestAnimationFrame(() => { Editor.view().requestMeasure(); buildScrollMap(); Render.refitMarkmaps($('#preview')); });
  }
  function initDivider() {
    const dv = $('#divider'), ws = $('#workspace');
    dv.addEventListener('pointerdown', e => {
      dv.setPointerCapture(e.pointerId);
      const r = ws.getBoundingClientRect();
      const move = ev => { S.splitRatio = Math.min(.8, Math.max(.2, (ev.clientX - r.left) / r.width)); $('#editorPane').style.flex = `0 0 ${S.splitRatio * 100}%`; };
      const up = () => { dv.removeEventListener('pointermove', move); dv.removeEventListener('pointerup', up); save(); buildScrollMap(); Editor.view().requestMeasure(); };
      dv.addEventListener('pointermove', move); dv.addEventListener('pointerup', up);
    });
    dv.addEventListener('dblclick', () => { S.splitRatio = .5; save(); applyMode(); });
  }

  /* ---------- look: themes, fonts, page ---------- */
  const fontStack = (f, kind) => {
    if (!f) return '';
    if (f === 'System UI') return 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
    return `"${f}",${kind === 'mono' ? 'ui-monospace,monospace' : kind === 'serif' ? 'Georgia,serif' : 'system-ui,sans-serif'}`;
  };
  const fontKind = f => D.fonts.mono.includes(f) || /mono|code|consol|courier|menlo/i.test(f) ? 'mono' : D.fonts.serif.includes(f) || /serif|garamond|times|georgia|cambria/i.test(f) ? 'serif' : 'sans';
  function appDark() { return S.appTheme === 'dark' || (S.appTheme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); }
  function applyLook() {
    const dark = appDark();
    document.documentElement.dataset.appTheme = dark ? 'dark' : 'light';
    $('meta[name=theme-color]').content = dark ? '#161c26' : '#0d47be';
    $('#btnTheme').innerHTML = icon(dark ? 'sun' : 'moon');
    const th = D.themes.find(t => t.id === S.previewTheme) || D.themes[0];
    const p = $('#preview');
    p.className = 'md-body theme-' + th.id;
    const st = p.style;
    st.setProperty('--p-size', S.fontSize + 'px');
    st.setProperty('--p-lh', S.lineHeight);
    st.setProperty('--p-width', S.width ? S.width + 'px' : 'none');
    S.previewFont ? st.setProperty('--p-font', fontStack(S.previewFont, fontKind(S.previewFont))) : st.removeProperty('--p-font');
    S.headingFont ? st.setProperty('--p-hfont', fontStack(S.headingFont, fontKind(S.headingFont))) : st.removeProperty('--p-hfont');
    S.codeFont ? st.setProperty('--p-code-font', fontStack(S.codeFont, 'mono')) : st.removeProperty('--p-code-font');
    $('#previewPane').style.background = th.bg;
    document.documentElement.style.setProperty('--ed-font', fontStack(S.editorFont, 'mono') || 'ui-monospace,monospace');
    if (!isNarrow()) document.documentElement.style.setProperty('--ed-size', S.editorSize + 'px'); else document.documentElement.style.setProperty('--ed-size', Math.max(16, S.editorSize) + 'px');
    const ct = S.codeTheme === 'auto' ? (th.dark ? 'github-dark' : 'github') : S.codeTheme;
    $('#hljsTheme').href = 'lib/hljs/' + ct + '.css';
    $('#customCss').textContent = scopeCss(S.customCss);
    $('#pageStyle').textContent = pageCss();
    Render.setLook({ dark: th.dark, font: S.previewFont ? fontStack(S.previewFont, fontKind(S.previewFont)) : '' });
    Render.configure({ codeLines: S.codeLines, breaks: S.breaks, typographer: S.typographer });
    if (Editor.view()) Editor.setOptions({ dark, wrap: S.wrap, lineNumbers: S.lineNumbers });
    $('#stSync').checked = S.syncScroll;
  }
  // Custom CSS is applied to the preview only
  function scopeCss(css) {
    if (!css || !css.trim()) return '';
    return css.replace(/(^|\})\s*([^{}@]+)\{/g, (m, b, sel) => b + ' ' + sel.split(',').map(s => {
      s = s.trim();
      if (!s) return s;
      if (/^(html|body|:root)$/i.test(s)) return '#preview';
      if (s.startsWith('#preview') || s.startsWith('.md-body')) return s;
      return '#preview ' + s;
    }).join(', ') + '{');
  }
  function pageCss() {
    const p = S.page;
    return `@page{size:${p.size} ${p.orient};margin:${p.margin}mm}`;
  }

  /* ---------- toolbar ---------- */
  const TB = [
    ['undo-2', 'Undo (Ctrl+Z)', 'undo'], ['redo-2', 'Redo (Ctrl+Y)', 'redo'], '|',
    ['bold', 'Bold (Ctrl+B)', 'bold'], ['italic', 'Italic (Ctrl+I)', 'italic'], ['strikethrough', 'Strikethrough', 'strike'], ['heading', 'Heading (click again for smaller)', 'heading'], ['highlighter', 'Highlight', 'mark'], '|',
    ['list', 'Bullet list', 'ul'], ['list-ordered', 'Numbered list', 'ol'], ['list-checks', 'Task list', 'task'], ['quote', 'Quote', 'quote'], '|',
    ['code', 'Inline code (Ctrl+E)', 'code'], ['square-code', 'Code block', 'codeblock'], ['link', 'Link (Ctrl+K)', 'link'], ['image', 'Image', 'image'], ['table', 'Table', 'table'], ['minus', 'Divider', 'hr'], '|',
    ['sigma', 'Maths', 'math'], ['workflow', 'Mermaid diagram', 'mermaid'], ['network', 'Mind map', 'markmap'], ['smile', 'Emoji', 'emoji'], ['footprints', 'Footnote', 'footnote'], ['more-horizontal', 'More', 'more'], '|',
    ['search', 'Find and replace (Ctrl+F)', 'find']
  ];
  function buildToolbar() {
    const tb = $('#toolbar');
    for (const t of TB) {
      if (t === '|') { tb.insertAdjacentHTML('beforeend', '<span class="sep"></span>'); continue; }
      const b = document.createElement('button');
      b.className = 'ib ed-only'; b.title = t[1]; b.setAttribute('aria-label', t[1]); b.innerHTML = icon(t[0]);
      b.onmousedown = e => e.preventDefault();
      b.onclick = () => toolbarCmd(t[2], b);
      tb.appendChild(b);
    }
  }
  function toolbarCmd(c, btn) {
    if (effectiveMode() === 'preview') return;
    if (c === 'image') return imageDialog();
    if (c === 'table') return tableDialog();
    if (c === 'emoji') return emojiDialog();
    if (c === 'more') return UI.popover(btn, [{
      items: [
        { label: 'Subscript', icon: 'subscript', run: () => Editor.commands.sub() },
        { label: 'Superscript', icon: 'superscript', run: () => Editor.commands.sup() },
        { label: 'Table of contents', icon: 'list', run: () => Editor.commands.toc() },
        { label: 'Page break', icon: 'scroll-text', run: () => Editor.commands.pagebreak() },
        { label: 'Alert box', icon: 'info', run: () => Editor.insert('\n> [!NOTE]\n> Text\n') },
        { label: 'Collapsible section', icon: 'chevron-down', run: () => Editor.insert('\n<details><summary>Title</summary>\n\nHidden content\n\n</details>\n') },
        { label: 'Date and time', icon: 'type', run: () => Editor.insert(new Date().toLocaleString()) },
        { label: 'Cheat sheet', icon: 'book-open', run: cheatSheet }
      ]
    }]);
    Editor.commands[c] && Editor.commands[c]();
  }

  /* ---------- dialogs: image, table, emoji, cheat sheet, templates ---------- */
  function imageDialog() {
    const m = UI.modal({
      title: 'Insert image',
      body: `<label class="field"><span>Image address (web link)</span><input type="url" id="imUrl" placeholder="https://…"></label>
        <p class="muted">Or pick a picture from this device. It is stored inside the document so it works offline.</p>
        <p><button class="btn" id="imPick">${icon('upload')} Choose picture</button> <span class="muted" id="imName"></span></p>
        <label class="field"><span>Description (alt text)</span><input type="text" id="imAlt" placeholder="What the picture shows"></label>
        <label class="field"><span>Width in pixels (optional)</span><input type="number" id="imW" min="10" placeholder="Original size"></label>`,
      buttons: [{ label: 'Cancel' }, { label: 'Insert', cls: 'pri', onClick: w => { insertImg(w); } }]
    });
    let dataUrl = null;
    $('#imPick', m.body).onclick = () => pickFiles('image/*', false).then(async fs => {
      if (!fs.length) return;
      dataUrl = await IO.imageToDataUrl(fs[0], 1600);
      $('#imName', m.body).textContent = fs[0].name;
      if (!$('#imAlt', m.body).value) $('#imAlt', m.body).value = fs[0].name.replace(/\.[^.]+$/, '');
    });
    function insertImg(w) {
      const src = dataUrl || $('#imUrl', w).value.trim();
      if (!src) return;
      const alt = $('#imAlt', w).value.trim() || 'image', width = $('#imW', w).value;
      Editor.insert(width ? `<img src="${src}" alt="${esc(alt)}" width="${+width}">` : `![${alt}](${src})`);
    }
  }
  function tableDialog() {
    const body = document.createElement('div');
    body.innerHTML = `<div class="row"><label class="field"><span>Columns</span><input type="number" id="tgC" value="3" min="1" max="20"></label><label class="field"><span>Rows</span><input type="number" id="tgR" value="3" min="1" max="100"></label><label class="field"><span>Alignment</span><select id="tgA"><option value="">Left</option><option value="c">Centre</option><option value="r">Right</option></select></label></div>
      <div class="tg-grid" id="tgGrid"></div>
      <label class="field"><span>Or paste cells copied from Excel, Google Sheets or a CSV file</span><textarea id="tgPaste" rows="4" placeholder="Paste here, the first row becomes the header"></textarea></label>`;
    const grid = $('#tgGrid', body);
    grid.style.gridTemplateColumns = 'repeat(8,22px)';
    for (let r = 1; r <= 6; r++) for (let c = 1; c <= 8; c++) { const i = document.createElement('i'); i.dataset.r = r; i.dataset.c = c; grid.appendChild(i); }
    const mark = (R, C) => $$('i', grid).forEach(i => i.classList.toggle('on', +i.dataset.r <= R && +i.dataset.c <= C));
    grid.addEventListener('pointerover', e => { const i = e.target.closest('i'); if (i) mark(+i.dataset.r, +i.dataset.c); });
    grid.addEventListener('click', e => { const i = e.target.closest('i'); if (i) { $('#tgC', body).value = i.dataset.c; $('#tgR', body).value = i.dataset.r; mark(+i.dataset.r, +i.dataset.c); } });
    mark(3, 3);
    UI.modal({
      title: 'Insert table', body, buttons: [{ label: 'Cancel' }, {
        label: 'Insert', cls: 'pri', onClick: () => {
          const pasted = $('#tgPaste', body).value;
          const align = $('#tgA', body).value;
          if (pasted.trim()) { Editor.insert('\n' + IO.delimitedToTable(pasted, align) + '\n'); return; }
          const C = Math.max(1, Math.min(20, +$('#tgC', body).value || 3)), R = Math.max(1, Math.min(100, +$('#tgR', body).value || 3));
          const sep = align === 'c' ? ':---:' : align === 'r' ? '---:' : '---';
          let t = '\n| ' + Array.from({ length: C }, (_, i) => 'Header ' + (i + 1)).join(' | ') + ' |\n| ' + Array(C).fill(sep).join(' | ') + ' |\n';
          for (let r = 0; r < R; r++) t += '| ' + Array(C).fill('Cell').join(' | ') + ' |\n';
          Editor.insert(t);
        }
      }]
    });
  }
  let emojiData = null;
  async function emojiDialog() {
    const body = document.createElement('div');
    body.innerHTML = `<input type="search" id="emQ" placeholder="Search emoji (e.g. heart, rocket, tick)"><div class="emoji-tabs" id="emTabs" style="margin-top:8px"></div><div class="emoji-grid" id="emGrid"><p class="muted">Loading…</p></div><label class="chk" style="margin-top:8px"><input type="checkbox" id="emCode"> Insert as :shortcode:</label>`;
    const m = UI.modal({ title: 'Emoji', body });
    if (!emojiData) emojiData = await fetch('lib/emoji.json').then(r => r.json()).catch(() => []);
    const tabs = $('#emTabs', body), grid = $('#emGrid', body);
    let g = 0;
    const show = (list) => {
      grid.innerHTML = '';
      for (const [e, slug] of list.slice(0, 600)) {
        const b = document.createElement('button'); b.textContent = e; b.title = slug.replace(/_/g, ' ');
        b.onclick = () => { Editor.insert($('#emCode', body).checked ? `:${slug}:` : e); m.close(); };
        grid.appendChild(b);
      }
      if (!list.length) grid.innerHTML = '<p class="muted">No match.</p>';
    };
    emojiData.forEach((grp, i) => {
      const b = document.createElement('button'); b.textContent = grp.e[0] ? grp.e[0][0] : '?'; b.title = grp.n;
      b.onclick = () => { g = i; $$('button', tabs).forEach((x, j) => x.classList.toggle('on', j === i)); $('#emQ', body).value = ''; show(grp.e); };
      tabs.appendChild(b);
    });
    if (emojiData[0]) { tabs.firstChild.classList.add('on'); show(emojiData[0].e); }
    $('#emQ', body).oninput = e => {
      const q = e.target.value.trim().toLowerCase().replace(/\s+/g, '_');
      if (!q) return show(emojiData[g].e);
      show(emojiData.flatMap(x => x.e).filter(([, s]) => s.includes(q)));
    };
  }
  function cheatSheet() {
    const rows = D.cheat.map((c, i) => `<tr data-i="${i}"><td>${esc(c[0])}</td><td>${esc(c[1])}</td></tr>`).join('');
    const m = UI.modal({ title: 'Markdown cheat sheet', wide: true, body: `<p class="muted">Tap a row to insert it.</p><table class="cheat">${rows}</table>` });
    $('.cheat', m.body).onclick = e => { const tr = e.target.closest('tr'); if (!tr) return; Editor.insert(D.cheat[+tr.dataset.i][0] + '\n'); m.close(); if (effectiveMode() === 'preview') setMode('edit'); };
  }
  function templatesDialog() {
    const body = document.createElement('div');
    body.innerHTML = '<p class="muted">Each template opens in a new tab.</p><div class="grid-list"></div>';
    const gl = $('.grid-list', body);
    let m;
    for (const t of D.templates) {
      const c = document.createElement('button'); c.className = 'card';
      c.innerHTML = `${icon('layout-template')}<b>${esc(t.name)}</b><small>${esc(t.desc)}</small>`;
      c.onclick = () => { m.close(); newDoc(t.body(), t.id === 'blank' ? undefined : undefined); };
      gl.appendChild(c);
    }
    m = UI.modal({ title: 'New from template', body, wide: true });
  }

  /* ---------- files ---------- */
  function pickFiles(accept, multiple = true) {
    return new Promise(res => {
      const inp = $('#fileInput');
      inp.accept = accept || ''; inp.multiple = multiple; inp.value = '';
      inp.onchange = () => res([...inp.files]);
      inp.click();
    });
  }
  const OPEN_ACCEPT = '.md,.markdown,.mdown,.mkd,.mdx,.txt,.text,.html,.htm,.xhtml,.docx,.pdf,.xlsx,.xls,.xlsm,.ods,.csv,.tsv,.epub,.pptx,.tex,.latex,.json,.rtf';
  async function openFiles(files, handle) {
    for (const f of files) {
      let busy = null;
      try {
        if (f.size > 400000 || !/\.(md|markdown|txt|mdx|mkd|mdown|text)$/i.test(f.name)) busy = UI.busy('Opening ' + f.name + '…');
        const r = await IO.importFile(f);
        busy && busy.close();
        const d = await newDoc(r.content, null, { fileName: f.name });
        if (handle && files.length === 1) d.handle = handle;
        if (r.note) UI.toast(r.note);
      } catch (e) {
        busy && busy.close();
        console.error(e);
        UI.toast(`Could not open ${f.name}: ${e.message || e}`, true);
      }
    }
  }
  async function openDialog() {
    if (window.showOpenFilePicker && !isNarrow()) {
      try {
        const hs = await showOpenFilePicker({ multiple: true, types: [{ description: 'Documents', accept: { 'text/markdown': ['.md', '.markdown', '.mdx', '.txt'], 'application/octet-stream': OPEN_ACCEPT.split(',').filter(x => !/\.(md|markdown|mdx|txt)$/.test(x)) } }] });
        const files = await Promise.all(hs.map(h => h.getFile()));
        await openFiles(files, hs.length === 1 && /\.(md|markdown|mdx|txt)$/i.test(files[0].name) ? hs[0] : null);
        return;
      } catch (e) { if (e.name === 'AbortError') return; }
    }
    openFiles(await pickFiles(OPEN_ACCEPT));
  }
  async function saveFile(as) {
    const d = doc();
    if (d.handle && !as) {
      try { const w = await d.handle.createWritable(); await w.write(d.content); await w.close(); UI.toast('Saved to ' + d.fileName); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    if (window.showSaveFilePicker && !isNarrow()) {
      try {
        const h = await showSaveFilePicker({ suggestedName: IO.safeName(d.title) + '.md', types: [{ description: 'Markdown', accept: { 'text/markdown': ['.md'] } }] });
        const w = await h.createWritable(); await w.write(d.content); await w.close();
        d.handle = h; d.fileName = h.name; UI.toast('Saved as ' + h.name); return;
      } catch (e) { if (e.name === 'AbortError') return; }
    }
    UI.download(new Blob([d.content], { type: 'text/markdown;charset=utf-8' }), IO.safeName(d.title) + '.md');
  }
  function initDrop() {
    let n = 0;
    window.addEventListener('dragenter', e => { if ([...(e.dataTransfer.types || [])].includes('Files')) { n++; document.body.classList.add('dragging'); } });
    window.addEventListener('dragleave', () => { n = Math.max(0, n - 1); if (!n) document.body.classList.remove('dragging'); });
    window.addEventListener('dragover', e => { if ([...(e.dataTransfer.types || [])].includes('Files')) e.preventDefault(); });
    window.addEventListener('drop', e => {
      n = 0; document.body.classList.remove('dragging');
      const files = [...(e.dataTransfer.files || [])];
      if (!files.length) return;
      e.preventDefault();
      const imgs = files.filter(f => /^image\//.test(f.type));
      if (imgs.length === files.length && e.target.closest && e.target.closest('#editorPane')) {
        Promise.all(imgs.map(f => IO.imageToDataUrl(f, 1600).then(u => `![${f.name.replace(/\.[^.]+$/, '')}](${u})`))).then(a => Editor.insert(a.join('\n') + '\n'));
        return;
      }
      openFiles(files);
    }, true);
  }

  /* ---------- export ---------- */
  function exportMenu(anchor) {
    const run = k => () => doExport(k);
    UI.popover(anchor || $('#btnMenu'), [
      { title: 'Save', items: [{ label: 'Markdown (.md)', icon: 'file-text', run: run('md'), kbd: 'Ctrl+S' }, { label: 'HTML page (.html)', icon: 'code', run: run('html') }, { label: 'Plain text (.txt)', icon: 'type', run: run('txt') }] },
      { title: 'Print and PDF', items: [{ label: 'PDF (best quality, via print)', icon: 'printer', run: run('print'), kbd: 'Ctrl+P' }, { label: 'PDF file (direct download)', icon: 'file-down', run: run('pdf') }, { label: 'Picture (.png)', icon: 'image', run: run('png') }] },
      { title: 'Office and more', items: [{ label: 'Word (.docx)', icon: 'file-output', run: run('docx') }, { label: 'PowerPoint (.pptx)', icon: 'file-output', run: run('pptx') }, { label: 'Excel tables (.xlsx)', icon: 'table', run: run('xlsx') }, { label: 'LaTeX (.tex)', icon: 'sigma', run: run('tex') }, { label: 'LaTeX Beamer slides (.tex)', icon: 'sigma', run: run('beamer') }, { label: 'EPUB e-book (.epub)', icon: 'book-open', run: run('epub') }] },
      { title: 'Copy', items: [{ label: 'Copy formatted text (for email, Word)', icon: 'copy', run: run('copyhtml') }, { label: 'Copy HTML code', icon: 'code', run: run('copyhtmlsrc') }, { label: 'Copy Markdown', icon: 'copy', run: run('copymd') }] }
    ]);
  }
  async function doExport(kind) {
    const d = doc();
    if (kind === 'md') return saveFile();
    if (kind === 'print') return printDoc();
    let busy = null;
    if (['pdf', 'png', 'docx', 'pptx', 'xlsx', 'epub', 'html'].includes(kind)) busy = UI.busy('Preparing ' + kind.toUpperCase() + '…');
    try {
      await renderPreview(true);
      await IO.exportAs(kind, { md: d.content, title: d.title, preview: $('#preview'), settings: S, theme: D.themes.find(t => t.id === S.previewTheme) || D.themes[0], customCss: $('#customCss').textContent });
    } catch (e) {
      console.error(e); UI.toast('Export failed: ' + (e.message || e), true);
    } finally { busy && busy.close(); }
  }
  async function printDoc() {
    await renderPreview(true);
    const prevMode = $('#workspace').className;
    $('#workspace').className = 'mode-preview';
    const old = document.title; document.title = doc().title;
    setTimeout(() => {
      window.print();
      setTimeout(() => { $('#workspace').className = prevMode; document.title = old; applyMode(); }, 500);
    }, 150);
  }

  /* ---------- share link ---------- */
  async function shareLink() {
    const d = doc();
    const packed = MK.LZString.compressToEncodedURIComponent(JSON.stringify({ t: d.title, m: d.content }));
    const url = location.href.split('#')[0].split('?')[0] + '#doc=' + packed;
    const long = url.length > 30000;
    const m = UI.modal({
      title: 'Share link',
      body: `<p class="muted">The whole document is packed inside this link. Nothing is uploaded; whoever opens it sees a copy in their own Markly.</p>
        <label class="field"><span>Link (${url.length.toLocaleString()} characters)</span><textarea rows="4" readonly id="shUrl"></textarea></label>
        ${long ? '<p class="muted" style="color:var(--danger)">This link is very long. Some apps cut long links, so a file export may work better.</p>' : ''}`,
      buttons: [{ label: 'Close' }, ...(navigator.share ? [{ label: 'Share…', onClick: () => navigator.share({ title: d.title, url }).catch(() => { }) }] : []), { label: 'Copy link', cls: 'pri', onClick: async () => { await copyText(url); UI.toast('Link copied'); } }]
    });
    $('#shUrl', m.body).value = url;
  }
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); } catch (e) { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
  }
  UI.copyText = copyText;
  async function readHashDoc() {
    const h = location.hash;
    if (!h.startsWith('#doc=')) return false;
    try {
      const j = JSON.parse(MK.LZString.decompressFromEncodedURIComponent(h.slice(5)));
      history.replaceState(null, '', location.pathname + location.search);
      if (j && typeof j.m === 'string') { await newDoc(j.m, j.t); UI.toast('Opened shared document'); return true; }
    } catch (e) { UI.toast('This share link is damaged', true); }
    return false;
  }

  /* ---------- settings ---------- */
  function fontOptions(cur, kinds, def) {
    let h = `<option value="">${esc(def)}</option>`;
    const groups = { sans: 'Sans serif (bundled)', serif: 'Serif (bundled)', mono: 'Monospace (bundled)', system: 'Fonts on this device' };
    for (const k of kinds) h += `<optgroup label="${groups[k]}">` + D.fonts[k].map(f => `<option ${f === cur ? 'selected' : ''}>${esc(f)}</option>`).join('') + '</optgroup>';
    if (userFonts.length) h += '<optgroup label="Your fonts">' + userFonts.map(f => `<option ${f.name === cur ? 'selected' : ''}>${esc(f.name)}</option>`).join('') + '</optgroup>';
    return h;
  }
  function settingsDialog(section) {
    const body = document.createElement('div'); body.className = 'settings';
    const sizes = ['A4', 'Letter', 'Legal', 'A5', 'A3'];
    body.innerHTML = `
      <h4>App</h4>
      <div class="row"><label class="field"><span>App look</span><select data-k="appTheme"><option value="auto">Follow device</option><option value="light">Light</option><option value="dark">Dark</option></select></label></div>
      <h4 id="secTheme">Preview theme</h4>
      <div class="theme-swatches">${D.themes.map(t => `<div class="swatch ${t.id === S.previewTheme ? 'on' : ''}" data-theme="${t.id}"><i style="background:${t.bg};color:${t.fg}">Aa</i>${esc(t.name)}</div>`).join('')}</div>
      <div class="row" style="margin-top:10px"><label class="field"><span>Code colours</span><select data-k="codeTheme">${D.codeThemes.map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('')}</select></label></div>
      <h4 id="secFonts">Preview text</h4>
      <div class="row"><label class="field"><span>Body font</span><select data-k="previewFont">${fontOptions(S.previewFont, ['sans', 'serif', 'mono', 'system'], 'Theme default')}</select></label>
      <label class="field"><span>Heading font</span><select data-k="headingFont">${fontOptions(S.headingFont, ['sans', 'serif', 'mono', 'system'], 'Same as body')}</select></label></div>
      <div class="row"><label class="field"><span>Code font</span><select data-k="codeFont">${fontOptions(S.codeFont, ['mono', 'system'], 'Theme default')}</select></label>
      <label class="field"><span>Text size: <b data-v="fontSize"></b> px</span><input type="range" min="11" max="26" step="1" data-k="fontSize"></label></div>
      <div class="row"><label class="field"><span>Line spacing: <b data-v="lineHeight"></b></span><input type="range" min="1.1" max="2.4" step="0.05" data-k="lineHeight"></label>
      <label class="field"><span>Page width: <b data-v="width"></b> px (0 = full)</span><input type="range" min="0" max="1400" step="20" data-k="width"></label></div>
      <p><button class="btn sm" id="addFont">${icon('upload')} Add your own font file</button> <span class="muted">TTF, OTF, WOFF or WOFF2, kept on this device.</span></p>
      <div id="fontList"></div>
      <h4>Code blocks</h4>
      <label class="sw"><span>Show line numbers in code blocks</span><input type="checkbox" data-k="codeLines"></label>
      <h4>Editor</h4>
      <div class="row"><label class="field"><span>Editor font</span><select data-k="editorFont">${fontOptions(S.editorFont, ['mono', 'sans', 'serif', 'system'], 'Default')}</select></label>
      <label class="field"><span>Editor text size: <b data-v="editorSize"></b> px</span><input type="range" min="11" max="24" step="1" data-k="editorSize"></label></div>
      <label class="sw"><span>Wrap long lines</span><input type="checkbox" data-k="wrap"></label>
      <label class="sw"><span>Show line numbers</span><input type="checkbox" data-k="lineNumbers"></label>
      <label class="sw"><span>Spell check (device dictionary)</span><input type="checkbox" data-k="spellcheck"></label>
      <label class="sw"><span>Paste formatted text as Markdown</span><input type="checkbox" data-k="pasteRich"></label>
      <label class="sw"><span>Sync scroll between editor and preview</span><input type="checkbox" data-k="syncScroll"></label>
      <h4>Markdown</h4>
      <label class="sw"><span>Treat single line breaks as new lines</span><input type="checkbox" data-k="breaks"></label>
      <label class="sw"><span>Smart quotes and dashes</span><input type="checkbox" data-k="typographer"></label>
      <h4 id="secPage">Page for PDF and print</h4>
      <div class="row"><label class="field"><span>Paper size</span><select data-p="size">${sizes.map(s => `<option>${s}</option>`).join('')}</select></label>
      <label class="field"><span>Orientation</span><select data-p="orient"><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label>
      <label class="field"><span>Margins (mm)</span><input type="number" min="0" max="50" data-p="margin"></label></div>
      <h4 id="secCss">Custom CSS</h4>
      <p class="muted">Styles here apply to the preview and to exports. Example: <code>h1 { color: teal; }</code></p>
      <textarea id="cssBox" rows="6" spellcheck="false"></textarea>
      <h4>Style templates</h4>
      <p class="muted">Save the current theme, fonts, sizes, page and CSS as a named style, then switch with one tap.</p>
      <div id="styleList"></div>
      <p><button class="btn sm" id="saveStyle">${icon('save')} Save current style</button></p>`;
    const m = UI.modal({ title: 'Settings', body, wide: true });
    const sync = () => {
      $$('[data-k]', body).forEach(el => {
        const k = el.dataset.k;
        if (el.type === 'checkbox') el.checked = !!S[k]; else el.value = S[k];
      });
      $$('[data-v]', body).forEach(el => el.textContent = S[el.dataset.v]);
      $$('[data-p]', body).forEach(el => el.value = S.page[el.dataset.p]);
      $$('.swatch', body).forEach(s => s.classList.toggle('on', s.dataset.theme === S.previewTheme));
      $('#cssBox', body).value = S.customCss;
    };
    sync();
    const apply = (rerender) => { save(); applyLook(); if (rerender) schedule(0, true); };
    body.addEventListener('input', e => {
      const el = e.target;
      if (el.dataset.k) {
        const k = el.dataset.k;
        S[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' || el.type === 'number' ? +el.value : el.value;
        const v = $(`[data-v="${k}"]`, body); if (v) v.textContent = S[k];
        if (k === 'spellcheck') Editor.view().contentDOM.spellcheck = S.spellcheck;
        apply(['codeLines', 'breaks', 'typographer', 'previewTheme', 'previewFont'].includes(k) || el.tagName === 'SELECT');
      } else if (el.dataset.p) {
        S.page[el.dataset.p] = el.type === 'number' ? +el.value : el.value; apply();
      } else if (el.id === 'cssBox') {
        S.customCss = el.value; clearTimeout(body._ct); body._ct = setTimeout(() => apply(), 250);
      }
    });
    body.addEventListener('click', e => {
      const sw = e.target.closest('.swatch');
      if (sw) { S.previewTheme = sw.dataset.theme; sync(); apply(true); }
    });
    $('#addFont', body).onclick = () => addFontFile().then(() => { m.close(); settingsDialog('secFonts'); });
    const fl = $('#fontList', body);
    fl.innerHTML = userFonts.map(f => `<div class="row" style="justify-content:space-between;padding:4px 0"><span style="font-family:'${esc(f.name)}'">${esc(f.name)}</span><button class="btn sm danger" data-del="${esc(f.name)}">Remove</button></div>`).join('');
    fl.onclick = async e => { const n = e.target.dataset.del; if (!n) return; await Store.delFont(n); await loadUserFonts(); m.close(); settingsDialog('secFonts'); };
    const renderStyles = () => {
      const sl = $('#styleList', body);
      sl.innerHTML = S.styleTemplates.length ? S.styleTemplates.map((t, i) => `<div class="row" style="justify-content:space-between;padding:4px 0"><b>${esc(t.name)}</b><span><button class="btn sm" data-use="${i}">Use</button> <button class="btn sm danger" data-rm="${i}">Delete</button></span></div>`).join('') : '<p class="muted">No saved styles yet.</p>';
    };
    renderStyles();
    $('#styleList', body).onclick = e => {
      const u = e.target.dataset.use, r = e.target.dataset.rm;
      if (u !== undefined) { Object.assign(S, JSON.parse(JSON.stringify(S.styleTemplates[+u].s))); S.activeStyle = S.styleTemplates[+u].name; sync(); apply(true); UI.toast('Style applied'); }
      if (r !== undefined) { S.styleTemplates.splice(+r, 1); save(); renderStyles(); }
    };
    $('#saveStyle', body).onclick = async () => {
      const name = await UI.prompt('Save style', 'Style name', S.activeStyle || 'My style');
      if (!name) return;
      const keys = ['previewTheme', 'codeTheme', 'previewFont', 'headingFont', 'codeFont', 'fontSize', 'lineHeight', 'width', 'codeLines', 'page', 'customCss'];
      const s = {}; keys.forEach(k => s[k] = JSON.parse(JSON.stringify(S[k])));
      const i = S.styleTemplates.findIndex(t => t.name === name);
      if (i >= 0) S.styleTemplates[i].s = s; else S.styleTemplates.push({ name, s });
      S.activeStyle = name; save(); renderStyles(); UI.toast('Style saved');
    };
    if (section) setTimeout(() => { const t = $('#' + section, body); t && t.scrollIntoView({ block: 'start' }); }, 50);
  }
  let userFonts = [];
  async function loadUserFonts() {
    userFonts = await Store.fonts();
    for (const f of userFonts) {
      try { const ff = new FontFace(f.name, f.data); await ff.load(); document.fonts.add(ff); } catch (e) { console.warn('font', f.name, e); }
    }
  }
  async function addFontFile() {
    const [f] = await pickFiles('.ttf,.otf,.woff,.woff2', false);
    if (!f) return;
    const data = await f.arrayBuffer();
    const name = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
    try { const ff = new FontFace(name, data); await ff.load(); document.fonts.add(ff); }
    catch (e) { UI.toast('This font file could not be read', true); return; }
    await Store.putFont({ name, data, added: Date.now() });
    await loadUserFonts();
    UI.toast('Font added: ' + name);
  }

  /* ---------- about ---------- */
  async function aboutDialog() {
    let lic = [];
    try { lic = await fetch('lib/licenses.json').then(r => r.json()); } catch (e) { }
    const rows = lic.map(l => `<tr><td><b>${esc(l.name)}</b> ${esc(l.version || '')}</td><td>${esc(l.license || '')}</td></tr>`).join('');
    UI.modal({
      title: 'About Markly', wide: true,
      body: `<div class="about-top"><img src="icons/icon-192.png" alt=""><div><h2 style="margin:0">Markly</h2><div class="muted">Version ${D.version} · Offline Markdown editor and viewer</div><div style="margin-top:6px">By <b>BYK</b></div></div></div>
      <p>© ${new Date().getFullYear()} BYK. All Rights Reserved.</p>
      <p class="muted">For permission to reuse or share this app, contact <a href="mailto:bkar.dev@gmail.com">bkar.dev@gmail.com</a>.</p>
      <p class="muted">Everything you write stays on this device. Markly works without internet once it has opened one time.</p>
      <h4 style="margin:18px 0 6px">Open-source parts</h4>
      <p class="muted">Markly includes these libraries and fonts under their own licences. Full texts are in the LICENSES folder.</p>
      <table class="lic">${rows}</table>`
    });
  }
  function shortcutsDialog() {
    const k = [['Ctrl+B', 'Bold'], ['Ctrl+I', 'Italic'], ['Ctrl+K', 'Link'], ['Ctrl+E', 'Inline code'], ['Ctrl+Shift+X', 'Strikethrough'], ['Ctrl+F', 'Find and replace'], ['Ctrl+Z / Ctrl+Y', 'Undo / redo'], ['Ctrl+S', 'Save Markdown'], ['Ctrl+O', 'Open file'], ['Ctrl+P', 'Print or PDF'], ['Alt+N', 'New document'], ['Alt+W', 'Close document'], ['Ctrl+Alt+1 / 2 / 3', 'Edit / Split / Preview'], ['Tab', 'Indent']];
    UI.modal({ title: 'Keyboard shortcuts', body: `<table class="cheat">${k.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}</table>` });
  }

  /* ---------- menu ---------- */
  function buildMenu() {
    const G = [
      ['File', [['file-plus', 'New document', () => newDoc(''), 'Alt+N'], ['layout-template', 'New from template', templatesDialog], ['folder-open', 'Open or import file', openDialog, 'Ctrl+O'], ['save', 'Save Markdown', () => saveFile(), 'Ctrl+S'], ['file-input', 'Paste formatted text as Markdown', pasteAsMarkdown]]],
      ['Export and share', [['download', 'Export…', () => exportMenu($('#btnMenu'))], ['printer', 'Print or save as PDF', printDoc, 'Ctrl+P'], ['share-2', 'Share link', shareLink]]],
      ['View', [['git-compare-arrows', 'Compare documents', () => Compare.open('compare', compareApi)], ['arrow-left-right', 'Show differences (diff)', () => Compare.open('diff', compareApi)], ['palette', 'Themes and fonts', () => settingsDialog('secTheme')], ['maximize-2', 'Full screen', toggleFull]]],
      ['Help', [['book-open', 'Markdown cheat sheet', cheatSheet], ['keyboard', 'Keyboard shortcuts', shortcutsDialog], ['file-text', 'Open welcome guide', () => newDoc(D.welcome)]]],
      ['', [['settings', 'Settings', () => settingsDialog()], ['info', 'About and licences', aboutDialog]]]
    ];
    const list = $('#menuList');
    for (const [title, items] of G) {
      const g = document.createElement('div'); g.className = 'mgroup';
      if (title) g.innerHTML = `<h4>${esc(title)}</h4>`;
      for (const [ic, label, fn, kbd] of items) {
        const b = document.createElement('button'); b.className = 'mitem';
        b.innerHTML = `${icon(ic)}<span>${esc(label)}</span>${kbd && !isNarrow() ? `<kbd>${kbd}</kbd>` : ''}`;
        b.onclick = () => { closeDrawer(); setTimeout(fn, 10); };
        g.appendChild(b);
      }
      list.appendChild(g);
    }
    $('#drawer').addEventListener('click', e => { if (e.target.id === 'drawer') closeDrawer(); });
  }
  const openDrawer = () => { $('#drawer').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false'); };
  const closeDrawer = () => { $('#drawer').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); };
  function toggleFull() { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => { }); }
  async function pasteAsMarkdown() {
    try {
      const items = await navigator.clipboard.read();
      for (const it of items) {
        if (it.types.includes('text/html')) { const html = await (await it.getType('text/html')).text(); Editor.insert(IO.htmlToMd(html)); if (effectiveMode() === 'preview') setMode('edit'); return; }
      }
      const t = await navigator.clipboard.readText(); Editor.insert(t);
    } catch (e) {
      UI.toast('Clipboard is blocked here. Paste into the editor instead; formatted text is converted when that setting is on.', true, 5000);
    }
  }

  /* ---------- compare api ---------- */
  const compareApi = {
    docs: () => docs,
    active: () => active,
    update: async (id, text) => {
      const d = docs.find(x => x.id === id); if (!d) return;
      d.content = text; d.updated = Date.now(); await Store.putDoc(d);
      if (id === active) { Editor.switchTo(id, text, null); schedule(0, true); }
      else Editor.forget(id);
    },
    look: () => ({ className: $('#preview').className, style: $('#preview').getAttribute('style') || '', bg: $('#previewPane').style.background })
  };

  /* ---------- preview interactions ---------- */
  function initPreviewEvents() {
    const pv = $('#preview');
    pv.addEventListener('click', async e => {
      const cb = e.target.closest('input.task-list-item-checkbox');
      if (cb) {
        const li = cb.closest('[data-line]');
        if (!li) return;
        const ln = +li.dataset.line;
        const v = Editor.view(), line = v.state.doc.line(ln + 1);
        const nt = line.text.replace(/\[( |x|X)\]/, m => m === '[ ]' ? '[x]' : '[ ]');
        if (nt !== line.text) v.dispatch({ changes: { from: line.from, to: line.to, insert: nt } });
        return;
      }
      const copy = e.target.closest('.code-copy');
      if (copy) {
        const code = copy.parentElement.querySelector('.code-text');
        await copyText(code ? code.textContent : ''); copy.innerHTML = icon('check'); setTimeout(() => copy.innerHTML = icon('copy'), 1300); return;
      }
      const tool = e.target.closest('.mk-tools button');
      if (tool) {
        const box = tool.closest('.mk-mermaid,.mk-markmap'), svg = box.querySelector('svg');
        const name = IO.safeName(doc().title) + (box.classList.contains('mk-mermaid') ? '-diagram' : '-mindmap');
        if (tool.dataset.act === 'fit') { svg._mm && svg._mm.fit(); return; }
        if (tool.dataset.act === 'svg') { UI.download(new Blob([IO.svgString(svg)], { type: 'image/svg+xml' }), name + '.svg'); return; }
        if (tool.dataset.act === 'png') { try { UI.download(await IO.svgToPng(svg, 2, getComputedStyle(pv).getPropertyValue('--p-bg')), name + '.png'); } catch (er) { UI.toast('PNG failed: ' + er.message, true); } return; }
      }
      const a = e.target.closest('a[href^="#"]');
      if (a) {
        e.preventDefault();
        const id = decodeURIComponent(a.getAttribute('href').slice(1));
        const t = id && (pv.querySelector('#' + CSS.escape(id)) || pv.querySelector(`[name="${CSS.escape(id)}"]`));
        if (t) $('#previewPane').scrollTop += t.getBoundingClientRect().top - $('#previewPane').getBoundingClientRect().top - 10;
      }
    });
    // double click in preview jumps the editor to that line
    pv.addEventListener('dblclick', e => {
      if (effectiveMode() !== 'split') return;
      const el = e.target.closest('[data-line]'); if (!el) return;
      const v = Editor.view(), ln = Math.min(v.state.doc.lines, +el.dataset.line + 1);
      v.dispatch({ selection: { anchor: v.state.doc.line(ln).from }, scrollIntoView: true }); v.focus();
    });
  }

  /* ---------- keyboard ---------- */
  function initKeys() {
    document.addEventListener('keydown', e => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') { e.preventDefault(); saveFile(); }
      else if (mod && !e.altKey && e.key.toLowerCase() === 'o') { e.preventDefault(); openDialog(); }
      else if (mod && !e.altKey && e.key.toLowerCase() === 'p') { e.preventDefault(); printDoc(); }
      else if (e.altKey && !mod && e.key.toLowerCase() === 'n') { e.preventDefault(); newDoc(''); }
      else if (e.altKey && !mod && e.key.toLowerCase() === 'w') { e.preventDefault(); closeTab(active); }
      else if (mod && e.altKey && ['1', '2', '3'].includes(e.key)) { e.preventDefault(); setMode(['edit', 'split', 'preview'][+e.key - 1]); }
    });
  }

  /* ---------- PWA: service worker, file handling, share target ---------- */
  function initPWA() {
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').then(reg => {
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          nw && nw.addEventListener('statechange', () => {
            if (nw.state === 'installed') {
              if (navigator.serviceWorker.controller) UI.toast('Markly was updated. Close and reopen to use the new version.', false, 6000);
              else UI.toast('Markly is ready to work offline', false, 4000);
            }
          });
        });
      }).catch(e => console.warn('SW', e));
      navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'progress') { /* precache progress */ } });
    }
    if ('launchQueue' in window) {
      launchQueue.setConsumer(async p => {
        if (!p.files || !p.files.length) return;
        const files = await Promise.all(p.files.map(h => h.getFile()));
        openFiles(files, p.files.length === 1 ? p.files[0] : null);
      });
    }
  }
  async function readShareInbox() {
    const q = new URLSearchParams(location.search);
    if (!q.has('shared')) return;
    history.replaceState(null, '', location.pathname);
    try {
      const c = await caches.open('markly-inbox');
      const keys = await c.keys();
      const files = [];
      for (const k of keys) {
        const r = await c.match(k);
        if (k.url.endsWith('/inbox/text')) { const j = await r.json(); const t = [j.title, j.text, j.url].filter(Boolean).join('\n\n'); if (t.trim()) await newDoc(t); }
        else { const b = await r.blob(); files.push(new File([b], decodeURIComponent(r.headers.get('x-name') || 'shared.md'), { type: b.type })); }
        await c.delete(k);
      }
      if (files.length) await openFiles(files);
    } catch (e) { console.warn(e); }
  }

  /* ---------- start ---------- */
  async function start() {
    buildToolbar(); buildMenu(); initDivider(); initDrop(); initKeys(); initPreviewEvents();
    applyLook();
    docs = await Store.allDocs();
    const firstRun = !docs.length && !(await Store.get('seenWelcome'));
    Editor.create($('#editor'), '', { dark: appDark(), wrap: S.wrap, lineNumbers: S.lineNumbers, spellcheck: S.spellcheck });
    Editor.on('change', onEdit);
    Editor.on('scroll', () => requestAnimationFrame(editorToPreview));
    Editor.on('pasteHtml', html => S.pasteRich ? IO.htmlToMd(html) : null);
    $('#previewPane').addEventListener('scroll', () => requestAnimationFrame(previewToEditor), { passive: true });
    if (!docs.length) {
      const d = { id: uid(), content: firstRun ? D.welcome : '', title: firstRun ? 'Welcome to Markly' : 'Untitled', autoTitle: true, created: Date.now(), updated: Date.now(), order: 1 };
      docs.push(d); await Store.putDoc(d); Store.set('seenWelcome', true);
    }
    const last = await Store.get('active');
    active = null;
    switchTab(docs.some(d => d.id === last) ? last : docs[0].id);
    applyMode();
    loadUserFonts().then(applyLook);
    await readHashDoc();
    await readShareInbox();
    initPWA();
    // events
    $$('#modeSeg button').forEach(b => b.onclick = () => setMode(b.dataset.mode));
    $('#btnNewTab').onclick = () => newDoc('');
    $('#btnMenu').onclick = openDrawer;
    $('#btnOpen').onclick = openDialog;
    $('#btnExport').onclick = e => exportMenu(e.currentTarget);
    $('#btnShare').onclick = shareLink;
    $('#btnTheme').onclick = () => { S.appTheme = appDark() ? 'light' : 'dark'; save(); applyLook(); };
    $('#stSync').onchange = e => { S.syncScroll = e.target.checked; save(); };
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (S.appTheme === 'auto') applyLook(); });
    let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { applyMode(); buildScrollMap(); }, 150); });
    window.addEventListener('hashchange', readHashDoc);
    window.addEventListener('beforeunload', () => { const d = doc(); if (d) Store.putDoc(d); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { const d = doc(); if (d) Store.putDoc(d); } });
    window.Markly = { newDoc, switchTab, docs: () => docs, doc, settings: () => S, render: renderPreview, setMode, exportAs: doExport, openFiles, applyLook, settingsDialog, compare: compareApi, ready: true };
  }
  start().catch(e => { console.error(e); UI.toast('Markly could not start: ' + e.message, true, 8000); });
})();
