// TodoPatch diagnostics: saves the page's structure (with every letter of visible text masked) and a log of recent clicks and scrolls, so the patch can be written against the real page. Nothing leaves the browser except the file the owner saves.
(() => {
  // Letters are masked by script, so direction and length survive but the words do not: Persian letters become «ف», Latin letters «a», digits «0».
  const mask = (s) => s.replace(/[؀-ۿﭐ-﷿ﹰ-﻿]/g, 'ف').replace(/[A-Za-zÀ-ɏ]/g, 'a').replace(/[0-9۰-۹٠-٩]/g, '0');
  const LOG_MAX = 400;
  const log = [];
  const t0 = performance.now();
  const sig = (el) => {
    if (!el || el.nodeType !== 1) return String(el);
    let s = el.tagName.toLowerCase();
    if (el.id) s += '#' + el.id;
    if (el.classList.length) s += '.' + [...el.classList].slice(0, 4).join('.');
    const lab = el.getAttribute('aria-label');
    if (lab) s += '[aria-label="' + mask(lab).slice(0, 50) + '"]';
    return s;
  };
  const path = (el) => {
    const out = [];
    for (let e = el, i = 0; e && e.nodeType === 1 && i < 6; e = e.parentElement, i++) out.push(sig(e));
    return out.join(' < ');
  };
  const push = (o) => { o.t = Math.round(performance.now() - t0); log.push(o); if (log.length > LOG_MAX) log.shift(); };

  // Clicks, and every scroll position change, are recorded so the jump after starring a task can be traced to the element and the moment it happens.
  document.addEventListener('click', (e) => push({ ev: 'click', target: path(e.target) }), true);
  document.addEventListener('scroll', (e) => {
    const el = e.target === document ? document.scrollingElement : e.target;
    if (el && el.nodeType === 1) push({ ev: 'scroll', el: sig(el), top: Math.round(el.scrollTop) });
  }, true);
  const origScrollIntoView = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (...a) { push({ ev: 'scrollIntoView', el: path(this), args: JSON.stringify(a) }); return origScrollIntoView.apply(this, a); };
  const origFocus = HTMLElement.prototype.focus;
  HTMLElement.prototype.focus = function (...a) { push({ ev: 'focus', el: path(this), args: JSON.stringify(a) }); return origFocus.apply(this, a); };

  const KEEP_ATTR = /^(id|role|type|tabindex|contenteditable|dir|lang|draggable|placeholder|title|href|aria-.+|data-.+)$/;
  // Only these attributes are written as they are; they describe the page's structure and never hold task text. Every other value, aria-label and title included, is masked like visible text.
  const STRUCTURAL = /^(id|role|type|tabindex|contenteditable|dir|lang|draggable|aria-(checked|selected|expanded|haspopup|hidden|live|setsize|posinset)|data-(is-focusable|is-scrollable|tabster|focuszone-id|automation-id))$/;
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'LINK', 'META']);

  const dump = () => {
    const lines = [];
    const visit = (el, depth) => {
      if (SKIP.has(el.tagName)) return;
      const cs = getComputedStyle(el);
      if (cs.display === 'none') return;
      let line = '  '.repeat(depth) + '<' + el.tagName.toLowerCase();
      if (el.classList.length) line += ' class="' + [...el.classList].join(' ') + '"';
      for (const a of el.attributes) {
        if (!KEEP_ATTR.test(a.name)) continue;
        let v = STRUCTURAL.test(a.name) ? a.value : mask(a.value);
        line += ' ' + a.name + '="' + v.slice(0, 80) + '"';
      }
      line += '>';
      const extra = [];
      if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 4) extra.push('SCROLLER top=' + Math.round(el.scrollTop) + ' h=' + el.scrollHeight + '/' + el.clientHeight);
      if (cs.direction === 'rtl') extra.push('direction:rtl');
      if (cs.unicodeBidi !== 'normal' && cs.unicodeBidi !== 'isolate') extra.push('bidi:' + cs.unicodeBidi);
      if (cs.textAlign !== 'start') extra.push('align:' + cs.textAlign);
      if (el.matches('input,textarea')) extra.push('value="' + mask(el.value || '').slice(0, 60) + '"');
      if (extra.length) line += '  {' + extra.join(' ') + '}';
      const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data.trim()).filter(Boolean).join(' ');
      if (text) line += '  "' + mask(text).slice(0, 80) + '"';
      lines.push(line);
      if (el.tagName === 'svg') return;
      // Long runs of look-alike siblings (task rows) are cut to the first four, with a count of the rest.
      const kids = [...el.children];
      let run = 0, prev = '';
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i];
        const key = k.tagName + '|' + k.className;
        run = key === prev ? run + 1 : 1; prev = key;
        if (run <= 4) visit(k, depth + 1);
        else if (run === 5) {
          let n = 0; for (let j = i; j < kids.length && kids[j].tagName + '|' + kids[j].className === key; j++) n++;
          lines.push('  '.repeat(depth + 1) + '… ' + n + ' more <' + k.tagName.toLowerCase() + ' class="' + k.className + '">');
        }
      }
    };
    visit(document.body, 0);
    const mem = performance.memory ? { usedMB: Math.round(performance.memory.usedJSHeapSize / 1048576), totalMB: Math.round(performance.memory.totalJSHeapSize / 1048576) } : null;
    const head = [
      '# TodoPatch diagnostics',
      'diag version: 0.2.0 (text and attributes masked)',
      'url: ' + location.origin + location.pathname.replace(/\/id\/.*/, '/id/…'),
      'saved: ' + new Date().toISOString(),
      'ui language: ' + document.documentElement.lang + ', dir: ' + (document.documentElement.dir || '(none)'),
      'viewport: ' + innerWidth + 'x' + innerHeight,
      'memory: ' + JSON.stringify(mem),
      'uptime(s): ' + Math.round((performance.now() - t0) / 1000),
      '',
      '## Event log (last ' + log.length + ')',
      ...log.map((o) => JSON.stringify(o)),
      '',
      '## DOM',
    ];
    return head.concat(lines).join('\n');
  };

  const save = () => {
    const blob = new Blob([dump()], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'todopatch-diag-' + new Date().toISOString().slice(11, 19).replace(/:/g, '') + '.txt';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  // A small button in the corner, and Alt+Shift+D, save the file.
  const addButton = () => {
    if (!document.body || document.getElementById('todopatch-diag')) return;
    const b = document.createElement('button');
    b.id = 'todopatch-diag';
    b.textContent = 'TodoPatch ⤓';
    b.title = 'ذخیرهٔ ساختار صفحه برای TodoPatch (Alt+Shift+D)';
    b.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:2147483647;font:12px sans-serif;padding:4px 8px;border-radius:6px;border:1px solid #888;background:#fffbe6;color:#333;cursor:pointer;opacity:.85';
    b.addEventListener('click', (e) => { e.stopPropagation(); save(); }, true);
    document.body.appendChild(b);
  };
  document.addEventListener('keydown', (e) => { if (e.altKey && e.shiftKey && e.code === 'KeyD') { e.preventDefault(); save(); } }, true);
  // The corner button is off by default; Alt+Shift+D is enough. Set SHOW_BUTTON to true to bring it back.
  const SHOW_BUTTON = false;
  if (SHOW_BUTTON) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addButton); else addButton(); }
})();
