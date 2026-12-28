/* Markly editor: CodeMirror setup and formatting commands. (c) BYK. All Rights Reserved. */
window.Editor = (function () {
  const C = window.MK.cm;
  const { EditorView, EditorState, EditorSelection, Compartment } = C;
  const wrapC = new Compartment(), lnC = new Compartment(), themeC = new Compartment(), hlC = new Compartment();
  let view = null, onChange = () => { }, onScroll = () => { }, onPasteHtml = null;

  const lightHL = C.HighlightStyle.define([
    { tag: C.tags.heading1, fontWeight: '700', fontSize: '1.3em', color: '#0b3d91' },
    { tag: C.tags.heading2, fontWeight: '700', fontSize: '1.18em', color: '#0b3d91' },
    { tag: [C.tags.heading3, C.tags.heading4, C.tags.heading5, C.tags.heading6], fontWeight: '700', color: '#0b3d91' },
    { tag: C.tags.strong, fontWeight: '700' },
    { tag: C.tags.emphasis, fontStyle: 'italic' },
    { tag: C.tags.strikethrough, textDecoration: 'line-through' },
    { tag: [C.tags.link, C.tags.url], color: '#0969da' },
    { tag: C.tags.monospace, color: '#b3245b' },
    { tag: C.tags.quote, color: '#5b6478', fontStyle: 'italic' },
    { tag: [C.tags.processingInstruction, C.tags.meta, C.tags.contentSeparator], color: '#8a94a8' },
    { tag: [C.tags.keyword, C.tags.tagName], color: '#8250df' },
    { tag: [C.tags.string, C.tags.attributeValue], color: '#0a7d48' },
    { tag: C.tags.comment, color: '#8a94a8', fontStyle: 'italic' }
  ]);
  const darkHL = C.HighlightStyle.define([
    { tag: C.tags.heading1, fontWeight: '700', fontSize: '1.3em', color: '#8ab4ff' },
    { tag: C.tags.heading2, fontWeight: '700', fontSize: '1.18em', color: '#8ab4ff' },
    { tag: [C.tags.heading3, C.tags.heading4, C.tags.heading5, C.tags.heading6], fontWeight: '700', color: '#8ab4ff' },
    { tag: C.tags.strong, fontWeight: '700', color: '#f0f4fa' },
    { tag: C.tags.emphasis, fontStyle: 'italic' },
    { tag: C.tags.strikethrough, textDecoration: 'line-through' },
    { tag: [C.tags.link, C.tags.url], color: '#6cb6ff' },
    { tag: C.tags.monospace, color: '#ff9bc0' },
    { tag: C.tags.quote, color: '#a3adc2', fontStyle: 'italic' },
    { tag: [C.tags.processingInstruction, C.tags.meta, C.tags.contentSeparator], color: '#7a869e' },
    { tag: [C.tags.keyword, C.tags.tagName], color: '#c39bff' },
    { tag: [C.tags.string, C.tags.attributeValue], color: '#7ee0a8' },
    { tag: C.tags.comment, color: '#7a869e', fontStyle: 'italic' }
  ]);
  const baseTheme = dark => EditorView.theme({
    '&': { color: dark ? '#e3e8f2' : '#1c2333' },
    '.cm-cursor': { borderLeftColor: dark ? '#8ab4ff' : '#1565d8', borderLeftWidth: '2px' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: dark ? '#2b4a7d !important' : '#c8dafc !important' }
  }, { dark });

  let cur = {};
  const keys = [
    { key: 'Mod-b', run: () => (wrap('**', '**', 'bold text'), true) },
    { key: 'Mod-i', run: () => (wrap('*', '*', 'italic text'), true) },
    { key: 'Mod-k', run: () => (link(), true) },
    { key: 'Mod-Shift-x', run: () => (wrap('~~', '~~', 'text'), true) },
    { key: 'Mod-e', run: () => (wrap('`', '`', 'code'), true) }
  ];
  function exts() {
    const o = cur;
    return [
      lnC.of(o.lineNumbers ? [C.lineNumbers(), C.highlightActiveLineGutter()] : []),
      C.history(), C.drawSelection(), C.dropCursor(), C.indentOnInput(), C.bracketMatching(), C.closeBrackets(),
      C.highlightActiveLine(), C.highlightSelectionMatches(), C.search({ top: true }),
      C.markdown({ base: C.markdownLanguage }),
      hlC.of(C.syntaxHighlighting(o.dark ? darkHL : lightHL)),
      themeC.of(baseTheme(o.dark)),
      wrapC.of(o.wrap ? EditorView.lineWrapping : []),
      C.placeholder('Start writing Markdown…'),
      C.keymap.of([...keys, ...C.closeBracketsKeymap, ...C.defaultKeymap, ...C.searchKeymap, ...C.historyKeymap, C.indentWithTab]),
      EditorView.updateListener.of(u => { if (u.docChanged) onChange(view.state.doc.toString(), u); }),
      EditorView.domEventHandlers({
        scroll: () => onScroll(),
        paste: (e) => {
          if (!onPasteHtml) return false;
          const html = e.clipboardData && e.clipboardData.getData('text/html');
          if (!html || !/<(p|h\d|ul|ol|table|b|strong|em|i|a|div|li|br)[\s>]/i.test(html)) return false;
          const md = onPasteHtml(html);
          if (md == null) return false;
          e.preventDefault();
          const r = view.state.selection.main, line = view.state.doc.lineAt(r.from);
          insert((/\n\n/.test(md.trim()) && r.from > line.from ? '\n\n' : '') + md);
          return true;
        }
      }),
      EditorView.contentAttributes.of({ spellcheck: o.spellcheck ? 'true' : 'false', autocapitalize: 'sentences', autocorrect: 'on' })
    ];
  }
  function create(parent, doc, o) {
    cur = Object.assign({}, o);
    view = new EditorView({ parent, state: EditorState.create({ doc, extensions: exts() }) });
    return view;
  }

  /* ---------- helpers ---------- */
  const st = () => view.state;
  function setDoc(text, keepScroll) {
    const top = view.scrollDOM.scrollTop;
    view.dispatch({ changes: { from: 0, to: st().doc.length, insert: text }, selection: { anchor: 0 } });
    if (keepScroll) view.scrollDOM.scrollTop = top; else view.scrollDOM.scrollTop = 0;
  }
  function getText() { return st().doc.toString(); }
  function insert(text, selectInner) {
    const r = st().selection.main;
    view.dispatch({ changes: { from: r.from, to: r.to, insert: text }, selection: selectInner ? EditorSelection.range(r.from + selectInner[0], r.from + selectInner[1]) : EditorSelection.cursor(r.from + text.length), scrollIntoView: true });
    view.focus();
  }
  function wrap(before, after, ph) {
    const s = st();
    view.dispatch(s.changeByRange(r => {
      const txt = s.sliceDoc(r.from, r.to);
      // toggle off if already wrapped
      if (txt && s.sliceDoc(r.from - before.length, r.from) === before && s.sliceDoc(r.to, r.to + after.length) === after) {
        return { changes: [{ from: r.from - before.length, to: r.from }, { from: r.to, to: r.to + after.length }], range: EditorSelection.range(r.from - before.length, r.to - before.length) };
      }
      if (txt.startsWith(before) && txt.endsWith(after) && txt.length >= before.length + after.length) {
        const inner = txt.slice(before.length, txt.length - after.length);
        return { changes: { from: r.from, to: r.to, insert: inner }, range: EditorSelection.range(r.from, r.from + inner.length) };
      }
      const body = txt || ph || '';
      return { changes: { from: r.from, to: r.to, insert: before + body + after }, range: EditorSelection.range(r.from + before.length, r.from + before.length + body.length) };
    }));
    view.focus();
  }
  function linesOf(fn) {
    const s = st(), r = s.selection.main;
    const a = s.doc.lineAt(r.from), b = s.doc.lineAt(r.to);
    const changes = [];
    let i = 0;
    for (let n = a.number; n <= b.number; n++, i++) {
      const line = s.doc.line(n);
      const out = fn(line.text, i);
      if (out !== line.text) changes.push({ from: line.from, to: line.to, insert: out });
    }
    view.dispatch({ changes });
    view.focus();
  }
  function prefix(p, re) {
    let allHave = true;
    const s = st(), r = s.selection.main;
    for (let n = s.doc.lineAt(r.from).number; n <= s.doc.lineAt(r.to).number; n++) if (!re.test(s.doc.line(n).text)) allHave = false;
    linesOf((t, i) => allHave ? t.replace(re, '') : (typeof p === 'function' ? p(i) : p) + t.replace(/^(\s*)([-*+]\s\[[ xX]\]\s|[-*+]\s|\d+[.)]\s|>\s?)/, '$1'));
  }
  function heading() {
    linesOf(t => {
      const m = /^(#{1,6})\s/.exec(t);
      if (!m) return '# ' + t;
      if (m[1].length >= 6) return t.slice(m[0].length);
      return '#' + t;
    });
  }
  function block(text) {
    const s = st(), r = s.selection.main, line = s.doc.lineAt(r.from);
    const needNl = line.text.trim() && r.from !== line.from ? '\n\n' : (line.text.trim() && r.from === line.from ? '' : '');
    const lead = r.from > 0 && s.sliceDoc(r.from - 1, r.from) !== '\n' ? '\n\n' : (r.from > 1 && s.sliceDoc(r.from - 2, r.from) !== '\n\n' && r.from !== line.from ? '\n' : '');
    insert((lead || needNl) + text + '\n');
  }
  function codeBlock() {
    const s = st(), r = s.selection.main, sel = s.sliceDoc(r.from, r.to);
    const t = '```\n' + (sel || '') + '\n```';
    const lead = r.from > 0 && s.sliceDoc(r.from - 1, r.from) !== '\n' ? '\n' : '';
    const from = r.from;
    view.dispatch({ changes: { from: r.from, to: r.to, insert: lead + t + '\n' }, selection: EditorSelection.cursor(from + lead + 3) });
    view.focus();
  }
  function link(url) {
    const s = st(), r = s.selection.main, sel = s.sliceDoc(r.from, r.to);
    if (/^https?:\/\//.test(sel)) { insert(`[link text](${sel})`, [1, 10]); return; }
    const text = sel || 'link text';
    const u = url || 'https://';
    const t = `[${text}](${u})`;
    insert(t, sel ? [text.length + 3, text.length + 3 + u.length] : [1, 1 + text.length]);
  }
  const commands = {
    bold: () => wrap('**', '**', 'bold text'),
    italic: () => wrap('*', '*', 'italic text'),
    strike: () => wrap('~~', '~~', 'text'),
    mark: () => wrap('==', '==', 'highlight'),
    sub: () => wrap('~', '~', 'sub'),
    sup: () => wrap('^', '^', 'sup'),
    code: () => wrap('`', '`', 'code'),
    heading,
    quote: () => prefix('> ', /^>\s?/),
    ul: () => prefix('- ', /^[-*+]\s(?!\[)/),
    ol: () => prefix(i => (i + 1) + '. ', /^\d+[.)]\s/),
    task: () => prefix('- [ ] ', /^[-*+]\s\[[ xX]\]\s/),
    codeblock: codeBlock,
    link: () => link(),
    hr: () => block('\n---\n'),
    math: () => { const r = st().selection.main; r.empty ? block('$$\nE = mc^2\n$$') : wrap('$', '$', 'x'); },
    mermaid: () => block('```mermaid\nflowchart LR\n  A[Start] --> B{Decide}\n  B -->|Yes| C[Do it]\n  B -->|No| D[Skip]\n```'),
    markmap: () => block('```markmap\n# Topic\n## Idea one\n### Detail\n## Idea two\n```'),
    footnote: () => {
      const text = getText(); let n = 1; while (text.includes(`[^${n}]`)) n++;
      insert(`[^${n}]`);
      const end = st().doc.length;
      view.dispatch({ changes: { from: end, insert: (getText().endsWith('\n') ? '\n' : '\n\n') + `[^${n}]: Footnote text.\n` } });
    },
    toc: () => block('[TOC]'),
    pagebreak: () => block('\\pagebreak'),
    undo: () => C.undo(view),
    redo: () => C.redo(view),
    find: () => C.openSearchPanel(view)
  };

  // Scroll helpers for sync
  function topLine() {
    const b = view.lineBlockAtHeight(view.scrollDOM.scrollTop - view.documentTop + view.scrollDOM.getBoundingClientRect().top);
    const line = st().doc.lineAt(b.from).number - 1;
    const frac = b.height ? Math.max(0, Math.min(1, (view.scrollDOM.scrollTop - (b.top + (view.documentTop - view.scrollDOM.getBoundingClientRect().top))) / b.height)) : 0;
    return line + frac;
  }
  function scrollToLine(lineFloat) {
    const n = Math.max(1, Math.min(st().doc.lines, Math.floor(lineFloat) + 1));
    const info = view.lineBlockAt(st().doc.line(n).from);
    const frac = lineFloat - Math.floor(lineFloat);
    const offset = view.documentTop - view.scrollDOM.getBoundingClientRect().top + view.scrollDOM.scrollTop;
    view.scrollDOM.scrollTop = info.top + info.height * frac + (offset - view.scrollDOM.scrollTop);
  }

  return {
    create, commands, insert, wrap, getText, setDoc, link,
    view: () => view,
    on(ev, fn) { if (ev === 'change') onChange = fn; if (ev === 'scroll') onScroll = fn; if (ev === 'pasteHtml') onPasteHtml = fn; },
    setOptions(o) {
      Object.assign(cur, o);
      const eff = [];
      const all = Object.keys(o).length === 0;
      if (all) o = cur;
      if ('wrap' in o) eff.push(wrapC.reconfigure(o.wrap ? EditorView.lineWrapping : []));
      if ('lineNumbers' in o) eff.push(lnC.reconfigure(o.lineNumbers ? [C.lineNumbers(), C.highlightActiveLineGutter()] : []));
      if ('dark' in o) { eff.push(themeC.reconfigure(baseTheme(o.dark))); eff.push(hlC.reconfigure(C.syntaxHighlighting(o.dark ? darkHL : lightHL))); }
      view.dispatch({ effects: eff });
    },
    // Replace content for a tab switch; keep a separate undo history per tab
    states: new Map(),
    switchTo(id, text, prevId) {
      if (prevId) this.states.set(prevId, { state: view.state, scroll: view.scrollDOM.scrollTop });
      const saved = this.states.get(id);
      if (saved && saved.state.doc.toString() === text) {
        view.setState(saved.state);
        this.setOptions({});
        requestAnimationFrame(() => { view.scrollDOM.scrollTop = saved.scroll; });
      } else {
        // build state with the same extensions as the current one
        view.setState(EditorState.create({ doc: text, extensions: exts() }));
        requestAnimationFrame(() => { view.scrollDOM.scrollTop = 0; });
      }
    },
    forget(id) { this.states.delete(id); },
    topLine, scrollToLine, focus: () => view.focus()
  };
})();
