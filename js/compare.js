/* Markly compare view and line differences. (c) BYK. All Rights Reserved. */
window.Compare = (function () {
  const $ = (s, r) => r.querySelector(s);
  const esc = s => Render.esc(s);
  const icon = n => `<svg><use href="#i-${n}"/></svg>`;

  function open(mode, api) {
    const docs = api.docs();
    if (docs.length < 2 && mode === 'diff') { UI.toast('Open or create a second document to compare'); }
    const aId = api.active(), bId = (docs.find(d => d.id !== aId) || docs[0]).id;
    const root = document.createElement('div');
    root.className = 'cmp';
    const opts = sel => docs.map(d => `<option value="${d.id}" ${d.id === sel ? 'selected' : ''}>${esc(d.title)}</option>`).join('');
    root.innerHTML = `
      <div class="cmp-bar">
        <div class="seg" id="cmpMode"><button data-m="compare">${icon('columns-2')}<span>Side by side</span></button><button data-m="diff">${icon('arrow-left-right')}<span>Differences</span></button></div>
        <label class="chk" id="cmpSyncL"><input type="checkbox" id="cmpSync" checked> Sync scroll</label>
        <label class="chk hidden" id="cmpWsL"><input type="checkbox" id="cmpWs"> Ignore spaces</label>
        <button class="btn sm" id="cmpSwap">${icon('refresh-cw')} Swap</button>
      </div>
      <div class="cmp-cols" id="cmpCols">
        ${['a', 'b'].map(k => `<div class="cmp-col" data-k="${k}">
          <div class="cmp-colbar"><select data-sel="${k}">${opts(k === 'a' ? aId : bId)}</select>
          <div class="seg" data-view="${k}"><button data-v="edit" title="Edit">${icon('pencil')}</button><button data-v="preview" class="on" title="Preview">${icon('eye')}</button></div></div>
          <div class="cmp-body" data-body="${k}"></div></div>`).join('')}
      </div>
      <div id="cmpDiff" class="hidden" style="flex:1;overflow:auto;min-height:0">
        <div class="cmp-colbar"><select data-sel="da">${opts(aId)}</select><span class="muted">→</span><select data-sel="db">${opts(bId)}</select></div>
        <div class="diff-sum" id="diffSum"></div><div class="diff" id="diffOut"></div>
      </div>`;
    const m = UI.modal({ title: 'Compare documents', body: root, full: true });
    m.body.style.padding = '0';
    const state = { a: { id: aId, view: 'preview' }, b: { id: bId, view: 'preview' }, mode };
    const look = api.look();
    const getDoc = id => api.docs().find(d => d.id === id);

    function renderCol(k) {
      const s = state[k], body = $(`[data-body="${k}"]`, root), d = getDoc(s.id);
      root.querySelectorAll(`[data-view="${k}"] button`).forEach(b => b.classList.toggle('on', b.dataset.v === s.view));
      if (!d) { body.innerHTML = ''; return; }
      if (s.view === 'edit') {
        body.innerHTML = '<textarea spellcheck="false"></textarea>';
        const ta = $('textarea', body); ta.value = d.content;
        let t; ta.oninput = () => { clearTimeout(t); t = setTimeout(() => { api.update(d.id, ta.value); syncOther(k); }, 300); };
        ta.onscroll = () => sync(k, ta);
      } else {
        body.innerHTML = `<article class="${look.className}" style="${esc(look.style)};padding:18px 20px 30vh;max-width:none"></article>`;
        body.style.background = look.bg;
        Render.into($('article', body), d.content, false);
      }
    }
    function syncOther(k) { const o = k === 'a' ? 'b' : 'a'; if (state[o].id === state[k].id && state[o].view === 'preview') renderCol(o); }
    let lock = null;
    function scroller(k) { const b = $(`[data-body="${k}"]`, root); return state[k].view === 'edit' ? $('textarea', b) : b; }
    function sync(k) {
      if (!$('#cmpSync', root).checked || (lock && lock !== k)) return;
      lock = k; clearTimeout(sync.t); sync.t = setTimeout(() => lock = null, 90);
      const src = scroller(k), dst = scroller(k === 'a' ? 'b' : 'a');
      if (!src || !dst) return;
      const r = src.scrollTop / Math.max(1, src.scrollHeight - src.clientHeight);
      dst.scrollTop = r * (dst.scrollHeight - dst.clientHeight);
    }
    ['a', 'b'].forEach(k => $(`[data-body="${k}"]`, root).addEventListener('scroll', () => { if (state[k].view === 'preview') sync(k); }, { passive: true }));

    function renderDiff() {
      const A = getDoc($('[data-sel="da"]', root).value), B = getDoc($('[data-sel="db"]', root).value);
      const out = $('#diffOut', root), sum = $('#diffSum', root);
      if (!A || !B) return;
      const parts = MK.Diff.diffLines(A.content, B.content, { ignoreWhitespace: $('#cmpWs', root).checked });
      let la = 1, lb = 1, add = 0, del = 0, html = '';
      const MAXSAME = 3;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const lines = p.value.replace(/\n$/, '').split('\n');
        if (p.added) { add += lines.length; lines.forEach(l => html += `<div class="add"><span class="n">${lb++}</span><span class="s">+</span><span class="c">${esc(l) || ' '}</span></div>`); }
        else if (p.removed) { del += lines.length; lines.forEach(l => html += `<div class="del"><span class="n">${la++}</span><span class="s">−</span><span class="c">${esc(l) || ' '}</span></div>`); }
        else {
          const show = (l, j) => `<div><span class="n">${lb}</span><span class="s"> </span><span class="c">${esc(l) || ' '}</span></div>`;
          if (lines.length > MAXSAME * 2 + 1) {
            lines.slice(0, i ? MAXSAME : 0).forEach(l => { html += show(l); la++; lb++; });
            const hidden = lines.length - (i ? MAXSAME : 0) - (i < parts.length - 1 ? MAXSAME : 0);
            html += `<div class="muted" style="padding:4px 0 4px 70px">… ${hidden} unchanged lines …</div>`;
            la += hidden; lb += hidden;
            if (i < parts.length - 1) lines.slice(-MAXSAME).forEach(l => { html += show(l); la++; lb++; });
          } else lines.forEach(l => { html += show(l); la++; lb++; });
        }
      }
      sum.innerHTML = A.id === B.id ? 'Pick two different documents.' : (add || del ? `<b class="a">+${add}</b> lines added, <b class="d">−${del}</b> lines removed` : 'The two documents are the same.');
      out.innerHTML = html;
    }
    function setMode(md) {
      state.mode = md;
      root.querySelectorAll('#cmpMode button').forEach(b => b.classList.toggle('on', b.dataset.m === md));
      $('#cmpCols', root).classList.toggle('hidden', md !== 'compare');
      $('#cmpDiff', root).classList.toggle('hidden', md !== 'diff');
      $('#cmpSyncL', root).classList.toggle('hidden', md !== 'compare');
      $('#cmpWsL', root).classList.toggle('hidden', md !== 'diff');
      $('h3', m.el).textContent = md === 'diff' ? 'Differences' : 'Compare documents';
      if (md === 'diff') renderDiff(); else { renderCol('a'); renderCol('b'); }
    }
    root.addEventListener('change', e => {
      const sel = e.target.dataset.sel;
      if (sel === 'a' || sel === 'b') { state[sel].id = e.target.value; renderCol(sel); }
      if (sel === 'da' || sel === 'db' || e.target.id === 'cmpWs') renderDiff();
    });
    root.addEventListener('click', e => {
      const mb = e.target.closest('#cmpMode button'); if (mb) return setMode(mb.dataset.m);
      const vb = e.target.closest('[data-view] button'); if (vb) { const k = vb.parentElement.dataset.view; state[k].view = vb.dataset.v; renderCol(k); return; }
      if (e.target.closest('#cmpSwap')) {
        if (state.mode === 'diff') { const a = $('[data-sel="da"]', root), b = $('[data-sel="db"]', root); [a.value, b.value] = [b.value, a.value]; renderDiff(); }
        else { [state.a, state.b] = [state.b, state.a]; $('[data-sel="a"]', root).value = state.a.id; $('[data-sel="b"]', root).value = state.b.id; renderCol('a'); renderCol('b'); }
      }
    });
    setMode(mode);
  }
  return { open };
})();
