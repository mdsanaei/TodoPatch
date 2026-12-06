// TodoPatch: personal fixes for Microsoft To Do on the web. Every feature can be switched off on its own in FEATURES, and every page selector lives in SEL, so when Microsoft changes the page the repair is in one place.
(() => {
  const FEATURES = {
    rtl: true,          // right-to-left titles, steps, list names and inputs
    starNoJump: true,   // starring a task does not move the page
    autoReload: true,   // reload the tab quietly while hidden when it has grown heavy
    copySteps: true,    // a button that copies every step of the open task
    layoutSearch: true, // «sghl» typed in search offers «سلام»
    exportList: true,   // a button that copies the open list as Markdown
    listPicker: true,   // choose the list a new task goes to, beside the «Add a task» box
    listFilter: true,   // a forgiving filter box for the open list (Ctrl+Shift+F)
  };

  const SEL = {
    taskRow: '.taskItem',
    taskTitleWrapper: '.taskItem-titleWrapper',
    taskTitle: '.taskItem-title',
    taskCheck: '.checkBox',
    star: '.importanceButton',
    detailTitle: '.detailHeader-title .editableContent-display',
    listTitle: 'h2.listTitle > span',
    listTitleBar: '.tasksToolbar-titleContainer',
    toolbarActions: '.tasksToolbar-actions',
    sidebarTitle: '.listItem-title',
    steps: '#details .steps',
    stepRow: '.step',
    stepAdd: '.baseAdd.addStep',
    searchBox: '#toDoSearchBox, .searchToolbar',
    tasksArea: '#main .tasks',
    textInputs: 'input[type="text"], input:not([type]), textarea',
    sidebarItem: 'li.listItem-container',
    sidebarSelected: '.lists li[aria-selected="true"]',
    sidebarClickable: '.listItem, .todayToolbar-inner',
    addTaskBox: '#main .baseAdd.addTask',
    addTaskInput: '#main .baseAdd-input.taskCreation',
    toolbarButtonRef: '.tasksToolbar-actions .toolbarButton',
  };
  // Smart lists in the sidebar cannot hold a task directly, so they are left out of the list picker.
  const SMART_LISTS = new Set(['important', 'planned', 'assigned_to_me', 'flagged']);

  const RELOAD = { heapMB: 700, maxHours: 8, hiddenMinutes: 3 };

  const loadedAt = Date.now();
  const toast = (msg) => {
    const t = document.createElement('div');
    t.className = 'tp-toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 1800);
  };
  const copy = async (text, msg) => {
    try { await navigator.clipboard.writeText(text); toast(msg); }
    catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); ta.remove(); toast(msg);
    }
  };

  // ---------- Direction ----------
  // A text is right-to-left when at least 30% of its words are right-to-left words, so «Claude را نصب کن» reads right-to-left while «Buy milk» stays left-to-right.
  const R = '֐-ٟٮ-ۯۺ-ࣿיִ-﷿ﹰ-ﻼ';
  const RTL_WORD = new RegExp('[' + R + ']+', 'g');
  const LTR_WORD = /[A-Za-zÀ-ɏ]+/g;
  const dirOf = (text) => {
    const r = (text.match(RTL_WORD) || []).length;
    const l = (text.match(LTR_WORD) || []).length;
    if (!r && !l) return null;
    return r * 10 >= (r + l) * 3 ? 'rtl' : 'ltr';
  };
  const setDir = (el, text) => {
    const d = dirOf(text);
    if (!d) { if (el.hasAttribute('data-tp-dir')) { el.removeAttribute('dir'); el.removeAttribute('data-tp-dir'); } return; }
    if (el.getAttribute('dir') !== d) el.setAttribute('dir', d);
    if (!el.hasAttribute('data-tp-dir')) el.setAttribute('data-tp-dir', '');
  };
  const fixDirections = () => {
    document.querySelectorAll(SEL.taskTitleWrapper).forEach((w) => {
      const t = w.querySelector(SEL.taskTitle);
      if (t) setDir(w, t.textContent);
    });
    document.querySelectorAll([SEL.detailTitle, SEL.listTitle, SEL.sidebarTitle].join(',')).forEach((el) => setDir(el, el.textContent));
    const steps = document.querySelector(SEL.steps);
    // The direction goes on the step's whole title box, not just the text, so a Persian step is also aligned to the right.
    if (steps) stepRows(steps).forEach((row) => { const t = stepTitleEl(row); if (t) setDir(row.querySelector('[class*="titleWrapper"]') || t, t.textContent); });
  };
  // Inputs follow what is being typed into them.
  const fixInput = (el) => {
    if (!el || !el.matches || !el.matches(SEL.textInputs)) return;
    const d = dirOf(el.value || '');
    if (d) el.setAttribute('dir', d); else el.removeAttribute('dir');
  };

  // ---------- Steps ----------
  const stepRows = (steps) => {
    let rows = [...steps.querySelectorAll(SEL.stepRow)];
    if (!rows.length) {
      // Fallback: each step has its own checkbox; the step is the checkbox's parent row.
      rows = [...steps.querySelectorAll(SEL.taskCheck)].map((c) => c.parentElement).filter((r) => r && !r.closest(SEL.stepAdd));
    }
    return rows;
  };
  const stepTitleEl = (row) => row.querySelector('[class*="title"]:not([class*="titleWrapper"])') || row.querySelector('[class*="title"]') || row;
  const ensureStepsButton = () => {
    const steps = document.querySelector(SEL.steps);
    if (!steps) return;
    const rows = stepRows(steps);
    let bar = steps.querySelector(':scope > .tp-steps-bar');
    if (rows.length < 1) { if (bar) bar.remove(); return; }
    if (bar) return;
    bar = document.createElement('div');
    bar.className = 'tp-steps-bar';
    const b = document.createElement('button');
    b.className = 'tp-button';
    b.type = 'button';
    b.textContent = 'کپی همهٔ گام‌ها';
    b.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      const lines = stepRows(steps).map((r) => stepTitleEl(r).textContent.trim()).filter(Boolean);
      copy(lines.join('\n'), lines.length + ' گام کپی شد');
    });
    bar.appendChild(b);
    steps.prepend(bar);
  };

  // ---------- Export the open list ----------
  const scrollerOf = (el) => {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      if (e.scrollHeight > e.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) return e;
    }
    return null;
  };
  const collectTasks = (into) => {
    document.querySelectorAll('#main ' + SEL.taskRow).forEach((row) => {
      const t = row.querySelector(SEL.taskTitle);
      if (!t) return;
      const title = t.textContent.trim();
      const check = row.querySelector(SEL.taskCheck);
      const done = check && check.getAttribute('aria-checked') === 'true';
      const star = row.querySelector(SEL.star);
      const important = star && star.getAttribute('aria-checked') === 'true';
      const key = title + '|' + done;
      if (!into.has(key)) into.set(key, { title, done, important });
    });
  };
  const exportList = async () => {
    const found = new Map();
    const area = document.querySelector(SEL.tasksArea);
    const sc = area && scrollerOf(area.querySelector(SEL.taskRow) || area);
    collectTasks(found);
    if (sc) {
      // The list draws its rows as they come into view, so it is walked to the bottom once and put back where it was.
      const start = sc.scrollTop;
      let stable = 0, last = -1;
      for (let i = 0; i < 80 && stable < 3; i++) {
        sc.scrollTop += sc.clientHeight * 0.9;
        await new Promise((r) => setTimeout(r, 120));
        collectTasks(found);
        if (found.size === last) stable++; else { stable = 0; last = found.size; }
      }
      sc.scrollTop = start;
    }
    const name = (document.querySelector(SEL.listTitle) || {}).textContent || 'To Do';
    const open = [...found.values()].filter((t) => !t.done);
    const done = [...found.values()].filter((t) => t.done);
    const line = (t) => '- [' + (t.done ? 'x' : ' ') + '] ' + t.title + (t.important ? ' ⭐' : '');
    let md = '# ' + name.trim() + '\n\n' + open.map(line).join('\n') + '\n';
    if (done.length) md += '\n## انجام‌شده\n\n' + done.map(line).join('\n') + '\n';
    copy(md, found.size + ' تسک به‌صورت Markdown کپی شد');
  };
  // TodoPatch's controls take their text colour from the page's own toolbar buttons, so they stay readable in light and dark themes.
  const pageTextColor = () => {
    const ref = document.querySelector(SEL.toolbarButtonRef);
    return ref ? getComputedStyle(ref).color : '';
  };
  // Each control sits in the toolbar on the right, before Sort and Group, in an item of its own so the page's layout of the title area is left alone.
  const toolbarItem = (cls) => {
    const actions = document.querySelector(SEL.toolbarActions);
    const holder = actions || document.querySelector(SEL.listTitleBar);
    if (!holder) return null;
    const item = document.createElement('div');
    item.className = (actions ? 'tasksToolbar-actionsItem ' : '') + 'tp-toolbar-item ' + cls;
    holder.prepend(item);
    return item;
  };
  const ensureExportButton = () => {
    const old = document.querySelector('.tp-export');
    if (old) { if (!old.style.color) old.style.color = pageTextColor(); return; }
    const item = toolbarItem('tp-export-item');
    if (!item) return;
    const b = document.createElement('button');
    b.className = 'tp-button tp-export';
    b.type = 'button';
    b.textContent = '⤓ کپی فهرست';
    b.title = 'کپی همهٔ تسک‌های این فهرست به‌صورت Markdown در کلیپ‌بورد';
    b.style.color = pageTextColor();
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); exportList(); });
    item.appendChild(b);
  };

  // ---------- Star without jumping ----------
  // When a star is pressed, the scroll position of every scrolling box around it is noted, and for a moment afterwards any jump the page makes is undone. Scrolling by the owner (wheel, touch, keys) ends the guard at once.
  let guard = null;
  const snapshot = (from) => {
    const list = [];
    for (let e = from.parentElement; e; e = e.parentElement) {
      if (e.scrollHeight > e.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) list.push([e, e.scrollTop]);
    }
    const se = document.scrollingElement;
    if (se) list.push([se, se.scrollTop]);
    guard = { list, until: performance.now() + 1500 };
    // Besides reacting to scroll events, the positions are also checked on a short timer, in case the page moves the list without a scroll event reaching us.
    const g = guard;
    const tick = setInterval(() => {
      if (guard !== g || performance.now() > g.until) { clearInterval(tick); return; }
      for (const [s, top] of g.list) if (s.isConnected && Math.abs(s.scrollTop - top) > 2) s.scrollTop = top;
    }, 40);
  };
  const onScroll = (e) => {
    if (!guard) return;
    if (performance.now() > guard.until) { guard = null; return; }
    const el = e.target === document ? document.scrollingElement : e.target;
    for (const [s, top] of guard.list) if (s === el && Math.abs(s.scrollTop - top) > 2) s.scrollTop = top;
  };
  const endGuard = () => { guard = null; };

  // ---------- Search typed with the wrong keyboard layout ----------
  const FA = {
    q: 'ض', w: 'ص', e: 'ث', r: 'ق', t: 'ف', y: 'غ', u: 'ع', i: 'ه', o: 'خ', p: 'ح', '[': 'ج', ']': 'چ',
    a: 'ش', s: 'س', d: 'ی', f: 'ب', g: 'ل', h: 'ا', j: 'ت', k: 'ن', l: 'م', ';': 'ک', "'": 'گ',
    z: 'ظ', x: 'ط', c: 'ز', v: 'ر', b: 'ذ', n: 'د', m: 'پ', ',': 'و', '\\': 'پ',
    H: 'آ', C: 'ژ',
  };
  const toPersian = (s) => [...s].map((ch) => FA[ch] !== undefined ? FA[ch] : (FA[ch.toLowerCase()] !== undefined && !/[HC]/.test(ch) ? FA[ch.toLowerCase()] : ch)).join('');
  let chip = null, chipInput = null;
  const hideChip = () => { if (chip) chip.remove(); chip = null; chipInput = null; };
  const setInputValue = (input, value) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const applyChip = () => {
    if (!chipInput) return;
    const input = chipInput, v = toPersian(input.value);
    hideChip();
    setInputValue(input, v);
    input.focus();
  };
  const onSearchInput = (input) => {
    const v = input.value;
    if (!/[A-Za-z]/.test(v) || new RegExp('[' + R + ']').test(v)) { hideChip(); return; }
    const fa = toPersian(v);
    if (!new RegExp('[' + R + ']').test(fa)) { hideChip(); return; }
    if (!chip) {
      chip = document.createElement('div');
      chip.className = 'tp-chip';
      chip.addEventListener('mousedown', (e) => { e.preventDefault(); applyChip(); });
      document.body.appendChild(chip);
    }
    chipInput = input;
    chip.innerHTML = '';
    chip.append('جستجو با: «' + fa + '»');
    const hint = document.createElement('small');
    hint.textContent = 'Shift+Enter';
    chip.appendChild(hint);
    const r = input.getBoundingClientRect();
    chip.style.top = Math.round(r.bottom + 6) + 'px';
    chip.style.left = Math.round(r.left) + 'px';
  };

  // ---------- Reload when heavy ----------
  let hiddenSince = document.hidden ? Date.now() : null;
  const busy = () => {
    const a = document.activeElement;
    if (a && a.matches && a.matches(SEL.textInputs) && a.value) return true;
    if (a && a.isContentEditable && a.textContent.trim() && !a.closest('.ql-editor')) return true;
    return [...document.querySelectorAll('.baseAdd-input')].some((i) => i.value);
  };
  const maybeReload = () => {
    if (!document.hidden || !hiddenSince) return;
    if (Date.now() - hiddenSince < RELOAD.hiddenMinutes * 60000) return;
    const mem = performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0;
    const hours = (Date.now() - loadedAt) / 3600000;
    if (mem < RELOAD.heapMB && hours < RELOAD.maxHours) return;
    if (busy()) return;
    try { localStorage.setItem('todopatch-lastReload', JSON.stringify({ at: new Date().toISOString(), mem: Math.round(mem), hours: Math.round(hours * 10) / 10 })); } catch (e) { /* storage may be blocked */ }
    location.reload();
  };

  // ---------- Choose the list while adding a task ----------
  // Beside «Add a task» sits a list picker. When a list other than the open one is chosen and Enter is pressed, the patch opens that list, adds the task there with the page's own box, and comes back. Only the page's own controls are used, so the task is created exactly as if it had been typed in that list.
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitFor = async (test, ms) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { const v = test(); if (v) return v; await sleep(60); }
    return null;
  };
  const sidebarLists = () => [...document.querySelectorAll(SEL.sidebarItem)].map((li) => {
    const inner = li.querySelector('.listItem');
    const t = li.querySelector(SEL.sidebarTitle);
    return { li, id: inner ? inner.id : '', name: t ? t.textContent.trim() : '' };
  }).filter((l) => l.name && !SMART_LISTS.has(l.id));
  const currentListName = () => ((document.querySelector(SEL.listTitle) || {}).textContent || '').trim();
  const clickSidebar = (li) => (li.querySelector(SEL.sidebarClickable) || li).click();
  const pressEnter = (el) => {
    for (const type of ['keydown', 'keypress', 'keyup']) {
      el.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    }
  };
  let adding = false;
  const fillPicker = (sel) => {
    const keep = sel.value;
    const here = currentListName();
    sel.innerHTML = '';
    const first = document.createElement('option');
    first.value = ''; first.textContent = 'همین فهرست';
    sel.appendChild(first);
    sidebarLists().forEach((l) => {
      if (l.name === here) return;
      const o = document.createElement('option');
      o.value = l.name; o.textContent = l.name;
      sel.appendChild(o);
    });
    sel.value = [...sel.options].some((o) => o.value === keep) ? keep : '';
  };
  const ensurePicker = () => {
    const box = document.querySelector(SEL.addTaskBox);
    if (!box || box.querySelector('.tp-picker')) return;
    const sel = document.createElement('select');
    sel.className = 'tp-picker';
    sel.title = 'تسک تازه به کدام فهرست برود';
    sel.style.color = pageTextColor();
    fillPicker(sel);
    sel.addEventListener('mousedown', () => fillPicker(sel));
    sel.addEventListener('focus', () => fillPicker(sel));
    sel.addEventListener('change', () => { sel.classList.toggle('tp-picker-set', !!sel.value); const i = document.querySelector(SEL.addTaskInput); if (i) i.focus(); });
    box.appendChild(sel);
  };
  const addToList = async (input, name) => {
    const text = input.value;
    const target = sidebarLists().find((l) => l.name === name);
    if (!target) { toast('فهرست «' + name + '» در نوار کناری پیدا نشد؛ اگر داخل گروه بسته‌ای است، گروه را باز کنید'); return; }
    adding = true;
    const back = document.querySelector(SEL.sidebarSelected);
    setInputValue(input, '');
    try {
      clickSidebar(target.li);
      const opened = await waitFor(() => currentListName() === name, 4000);
      const box = opened && await waitFor(() => document.querySelector(SEL.addTaskInput), 2000);
      if (!box) throw new Error('list did not open');
      box.focus();
      setInputValue(box, text);
      pressEnter(box);
      const done = await waitFor(() => !box.isConnected || box.value === '', 2500);
      if (!done) throw new Error('task was not added');
      if (back && back.isConnected && back !== target.li) {
        clickSidebar(back);
        await waitFor(() => document.querySelector(SEL.addTaskInput), 2000);
      }
      const again = document.querySelector(SEL.addTaskInput);
      if (again) again.focus();
      toast('به «' + name + '» اضافه شد');
    } catch (e) {
      console.warn('TodoPatch picker', e);
      if (back && back.isConnected) clickSidebar(back);
      const i = await waitFor(() => document.querySelector(SEL.addTaskInput), 2000);
      if (i && !i.value) setInputValue(i, text);
      toast('افزودن به «' + name + '» نشد؛ متن در کادر ماند');
    } finally {
      adding = false;
    }
  };
  const onAddEnter = (e) => {
    if (adding || e.key !== 'Enter' || e.shiftKey || e.isComposing) return false;
    const input = e.target;
    if (!input.matches || !input.matches(SEL.addTaskInput) || !input.value.trim()) return false;
    const sel = document.querySelector(SEL.addTaskBox + ' .tp-picker');
    if (!sel || !sel.value || sel.value === currentListName()) return false;
    e.preventDefault(); e.stopImmediatePropagation();
    swallowEnterUntil = Date.now() + 400;
    addToList(input, sel.value);
    return true;
  };
  // The page might also act on the keypress or keyup of that same Enter; those are swallowed too, so the task is not added to the open list as well.
  let swallowEnterUntil = 0;
  const swallowEnter = (e) => {
    if (e.key === 'Enter' && Date.now() < swallowEnterUntil && e.target.matches && e.target.matches(SEL.addTaskInput)) { e.preventDefault(); e.stopImmediatePropagation(); }
  };

  // ---------- Forgiving filter for the open list ----------
  // Persian spellings are folded together (ي/ی، ك/ک، ة/ه، أ/ا، half-spaces, diacritics, Persian digits), Latin typed with the Persian layout in mind also counts, and a word matches when the typed letters appear in it in order or with one slip (two for long words).
  const FOLD = [[/[يى]/g, 'ی'], [/ك/g, 'ک'], [/[ۀة]/g, 'ه'], [/[أإآ]/g, 'ا'], [/ؤ/g, 'و'], [/ئ/g, 'ی'], [/[ً-ٰٟـ‌‍‎‏]/g, '']];
  const fold = (s) => {
    let t = s.toLowerCase();
    for (const [re, to] of FOLD) t = t.replace(re, to);
    return t.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06F0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  };
  const subseq = (q, w) => { let i = 0; for (const ch of w) if (ch === q[i]) i++; return i === q.length; };
  // Edits counted: a letter added, dropped, changed, or two neighbours swapped («cluade» → «claude» is one slip).
  const editDistance = (a, b) => {
    const m = a.length, n = b.length;
    const d = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[m][n];
  };
  const tokenMatches = (tok, title, words) => {
    if (title.includes(tok)) return true;
    if (tok.length >= 3 && words.some((w) => w.length >= tok.length && subseq(tok, w))) return true;
    if (tok.length >= 4) {
      const max = tok.length >= 7 ? 2 : 1;
      return words.some((w) => {
        for (let len = tok.length - max; len <= tok.length + max; len++) {
          if (len > 0 && len <= w.length && editDistance(tok, w.slice(0, len)) <= max) return true;
        }
        return false;
      });
    }
    return false;
  };
  const queryMatches = (query, rawTitle) => {
    const title = fold(rawTitle);
    const words = title.split(/[\s\/\-–—،,.:;()«»"']+/).filter(Boolean);
    const tries = [fold(query)];
    if (/[a-z]/i.test(query) && !new RegExp('[' + R + ']').test(query)) tries.push(fold(toPersian(query)));
    return tries.some((q) => q.split(/\s+/).filter(Boolean).every((tok) => tokenMatches(tok, title, words)));
  };
  let filterText = '';
  const rowBox = (row) => row.closest('[role="none"]') || row;
  const applyFilter = () => {
    const rows = document.querySelectorAll('#main ' + SEL.taskRow);
    let shown = 0;
    rows.forEach((row) => {
      const t = row.querySelector(SEL.taskTitle);
      const hide = !!filterText && !(t && queryMatches(filterText, t.textContent));
      const box = rowBox(row);
      if (hide) box.setAttribute('data-tp-hidden', ''); else { box.removeAttribute('data-tp-hidden'); shown++; }
    });
    const count = document.querySelector('.tp-filter-count');
    const label = filterText ? shown + ' از ' + rows.length : '';
    // Written only when it changes: every write is a page change that would run this again.
    if (count && count.textContent !== label) count.textContent = label;
  };
  const ensureFilter = () => {
    if (document.querySelector('.tp-filter')) return;
    const item = toolbarItem('tp-filter-item');
    if (!item) return;
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'tp-filter';
    inp.placeholder = 'فیلتر این فهرست…';
    inp.title = 'فیلتر تسک‌های همین فهرست (Ctrl+Shift+F) — Esc برای پاک کردن';
    inp.value = filterText;
    inp.style.color = pageTextColor();
    const count = document.createElement('span');
    count.className = 'tp-filter-count';
    count.style.color = pageTextColor();
    inp.addEventListener('input', () => { filterText = inp.value.trim(); applyFilter(); });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { inp.value = ''; filterText = ''; applyFilter(); inp.blur(); }
      e.stopPropagation();
    });
    item.append(inp, count);
  };
  // A new list starts unfiltered.
  let lastList = '';
  const resetFilterOnListChange = () => {
    const name = currentListName();
    if (name === lastList) return;
    lastList = name;
    if (filterText) { filterText = ''; const i = document.querySelector('.tp-filter'); if (i) i.value = ''; }
  };

  // ---------- Wiring ----------
  let pending = false;
  const refresh = () => {
    pending = false;
    try { if (FEATURES.rtl) fixDirections(); } catch (e) { console.warn('TodoPatch rtl', e); }
    try { if (FEATURES.copySteps) ensureStepsButton(); } catch (e) { console.warn('TodoPatch steps', e); }
    try { if (FEATURES.exportList) ensureExportButton(); } catch (e) { console.warn('TodoPatch export', e); }
    try { if (FEATURES.listPicker) ensurePicker(); } catch (e) { console.warn('TodoPatch picker', e); }
    try { if (FEATURES.listFilter) { resetFilterOnListChange(); ensureFilter(); applyFilter(); } } catch (e) { console.warn('TodoPatch filter', e); }
  };
  const schedule = () => { if (!pending) { pending = true; requestAnimationFrame(refresh); } };

  const start = () => {
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, characterData: true });
    schedule();

    document.addEventListener('input', (e) => {
      if (FEATURES.rtl) fixInput(e.target);
      if (FEATURES.layoutSearch && e.target.closest && e.target.closest(SEL.searchBox) && e.target.matches('input')) onSearchInput(e.target);
    }, true);
    document.addEventListener('focusin', (e) => { if (FEATURES.rtl) fixInput(e.target); }, true);
    if (FEATURES.listPicker) { document.addEventListener('keypress', swallowEnter, true); document.addEventListener('keyup', swallowEnter, true); }
    document.addEventListener('focusout', (e) => { if (chip && e.target === chipInput) setTimeout(hideChip, 150); }, true);
    document.addEventListener('keydown', (e) => {
      if (FEATURES.listPicker && onAddEnter(e)) return;
      if (FEATURES.listFilter && e.ctrlKey && e.shiftKey && e.code === 'KeyF') {
        const f = document.querySelector('.tp-filter');
        if (f) { e.preventDefault(); f.focus(); f.select(); return; }
      }
      if (chip && e.target === chipInput) {
        if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); e.stopPropagation(); applyChip(); return; }
        if (e.key === 'Escape') hideChip();
      }
      if (guard && !(e.target.closest && e.target.closest(SEL.star))) endGuard();
    }, true);

    if (FEATURES.starNoJump) {
      document.addEventListener('pointerdown', (e) => { const s = e.target.closest && e.target.closest(SEL.star); if (s) snapshot(s); else endGuard(); }, true);
      document.addEventListener('scroll', onScroll, true);
      document.addEventListener('wheel', endGuard, { capture: true, passive: true });
      document.addEventListener('touchstart', endGuard, { capture: true, passive: true });
    }

    if (FEATURES.autoReload) {
      document.addEventListener('visibilitychange', () => { hiddenSince = document.hidden ? Date.now() : null; });
      setInterval(maybeReload, 60000);
    }
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
