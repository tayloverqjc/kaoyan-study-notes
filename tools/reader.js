(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const key = 'os-reader-v1-ch' + document.body.dataset.chapter;
  const prefsKey = 'personal-notes-reader-prefs';
  let state = {};
  let globalPrefs = {};
  let storageAvailable = true;
  try { state = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch { storageAvailable = false; }
  try { globalPrefs = JSON.parse(localStorage.getItem(prefsKey) || '{}') || {}; } catch {}
  if (typeof state !== 'object' || Array.isArray(state)) state = {};
  if (typeof globalPrefs !== 'object' || Array.isArray(globalPrefs)) globalPrefs = {};
  if (!state.kp || typeof state.kp !== 'object' || Array.isArray(state.kp)) state.kp = {};

  const persist = () => {
    try { localStorage.setItem(key, JSON.stringify(state)); } catch { storageAvailable = false; }
  };
  const persistPrefs = () => {
    try {
      localStorage.setItem(prefsKey, JSON.stringify({
        font: state.font,
        line: state.line,
        theme: state.theme,
        dayTheme: state.dayTheme,
        wallpaper: state.wallpaper,
        kpView: globalPrefs.kpView || 'dim'
      }));
    } catch {}
    persist();
  };

  state.lastVisit = Date.now();
  persist();

  let toastUndoFn = null;
  const toast = (message, onUndo) => {
    const el = $('#toast');
    if (!el) return;
    el.replaceChildren();
    el.append(document.createTextNode(message));
    if (typeof onUndo === 'function') {
      toastUndoFn = onUndo;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-undo';
      btn.textContent = '撤销';
      btn.addEventListener('click', () => {
        const fn = toastUndoFn;
        toastUndoFn = null;
        el.hidden = true;
        if (fn) fn();
      });
      el.append(btn);
    } else {
      toastUndoFn = null;
    }
    el.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { el.hidden = true; toastUndoFn = null; }, onUndo ? 4000 : 2400);
  };

  const rawFont = Number.isFinite(globalPrefs.font) ? globalPrefs.font : state.font;
  const rawLine = globalPrefs.line ?? state.line;
  const rawTheme = globalPrefs.theme ?? state.theme;
  const rawDayTheme = globalPrefs.dayTheme ?? state.dayTheme;
  const rawWallpaper = globalPrefs.wallpaper ?? state.wallpaper;
  state.font = Number.isFinite(rawFont) ? Math.max(15, Math.min(24, rawFont)) : 17;
  state.line = ['1.7', '1.9', '2.1'].includes(String(rawLine)) ? String(rawLine) : '1.9';
  const allThemes = ['paper', 'focus', 'mono', 'glass', 'momo', 'light', 'dark'];
  const dayThemes = ['paper', 'focus', 'mono', 'glass', 'momo', 'light'];
  const wallpapers = ['lake', 'forest', 'coast'];
  const themeColors = {
    paper: '#f6f7f9',
    focus: '#f4f1ea',
    mono: '#ffffff',
    glass: '#0d141e',
    momo: '#f0f6f5',
    light: '#ffffff',
    dark: '#0e1520'
  };
  state.theme = allThemes.includes(rawTheme) ? rawTheme : 'paper';
  state.wallpaper = wallpapers.includes(rawWallpaper) ? rawWallpaper : 'lake';
  if (dayThemes.includes(rawDayTheme)) state.dayTheme = rawDayTheme;

  const applyPrefs = () => {
    document.documentElement.style.setProperty('--body-size', `${state.font}px`);
    document.documentElement.style.setProperty('--body-line', state.line);
    document.documentElement.dataset.theme = state.theme;
    document.documentElement.dataset.wallpaper = state.wallpaper;
    $('#font-value').textContent = state.font;
    $('#font-minus').disabled = state.font <= 15;
    $('#font-plus').disabled = state.font >= 24;
    $('#line-height').value = state.line;
    $('#theme-label').textContent = state.theme === 'dark' ? '日读' : '夜读';
    $('#theme-toggle').setAttribute('aria-pressed', String(state.theme === 'dark'));
    $$('[data-theme-choice]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.themeChoice === state.theme)));
    $$('[data-wallpaper-choice]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.wallpaperChoice === state.wallpaper)));
    const mc = $('meta[name="theme-color"]');
    if (mc) mc.content = themeColors[state.theme] || '#f6f7f9';
  };
  applyPrefs();

  $('#font-minus').addEventListener('click', () => { state.font = Math.max(15, state.font - 1); applyPrefs(); persistPrefs(); });
  $('#font-plus').addEventListener('click', () => { state.font = Math.min(24, state.font + 1); applyPrefs(); persistPrefs(); });
  $('#line-height').addEventListener('change', event => { state.line = event.target.value; applyPrefs(); persistPrefs(); });
  $$('[data-theme-choice]').forEach(button => button.addEventListener('click', () => {
    state.theme = button.dataset.themeChoice;
    if (state.theme !== 'dark') state.dayTheme = state.theme;
    applyPrefs();
    persistPrefs();
  }));
  const wpNames = { lake: '雪山暮色', coast: '橘海落日', forest: '松林晨雾' };
  $$('[data-wallpaper-choice]').forEach(button => button.addEventListener('click', () => {
    state.wallpaper = button.dataset.wallpaperChoice;
    applyPrefs();
    persistPrefs();
    toast('已切换壁纸：' + (wpNames[state.wallpaper] || state.wallpaper));
  }));
  $('#theme-toggle').addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? (state.dayTheme || 'paper') : (state.dayTheme = state.theme, 'dark');
    applyPrefs();
    persistPrefs();
  });
  if (!storageAvailable) $('.storage-note').textContent = '当前浏览器限制本地存储，本次阅读仍可调整偏好。';

  /* ==================== Fast SVG-Skipping Text Helper ==================== */
  const fastText = root => {
    if (!root) return '';
    let out = '';
    const walk = node => {
      if (node.nodeType === 3) { out += node.nodeValue; return; }
      if (node.nodeType !== 1) return;
      const tag = node.tagName;
      if (tag === 'SVG' || tag === 'SCRIPT' || tag === 'STYLE') return;
      if (node.classList.contains('kp-actions') || node.classList.contains('kp-float-bar')) return;
      if (node.classList.contains('math') && node.dataset.tex) {
        out += ' ' + node.dataset.tex.trim() + ' ';
        return;
      }
      for (let c = node.firstChild; c; c = c.nextSibling) walk(c);
    };
    walk(root);
    return out.replace(/\s+/g, ' ').trim();
  };
  const readableText = fastText;

  /* ==================== Two-Layer Fine-Grained Mastery Engine ==================== */
  const article = $('#article');
  const SKIP_EXACT = new Set([
    '考纲定位', '章节知识脉络', '本章先建立一张总图', '这一节要解决什么问题',
    '一分钟回顾', '核心一句话', '题型融合', '题型定位速查表', '常考题型与解题方法',
    '核心定义', '核心知识', '知识点（可判断化）', '概念辨析'
  ]);
  const SKIP_RE = /^(?:第一部分|第二部分|第三部分|考纲锚点|【第\s*\d+[\s～—\-]*\d*\s*讲[：:]|第\s*\d+\s*讲\s+.+二轮强化复盘|行动指令标签与真题标注图例|冲刺标注与图例速查|正文荧光重点)/;

  const cleanKpTitle = txt => txt.replace(/【[^】]*】/g, '').replace(/\s+/g, ' ').trim();
  const fnv1a = str => {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  };
  const isBoldPointP = el => {
    if (el.tagName !== 'P') return false;
    const first = el.firstElementChild;
    if (!first || first.tagName !== 'STRONG') return false;
    const full = fastText(el);
    const strongTxt = fastText(first);
    if (!strongTxt) return false;
    const hasTag = /【[🔥⚡📌💤]/.test(full);
    const isNumbered = /^\d+\.\s*/.test(strongTxt);
    if (!hasTag && !isNumbered) return false;
    let rest = '';
    for (let n = first.nextSibling; n; n = n.nextSibling) rest += fastText(n);
    return rest.replace(/【[^】]*】/g, '').trim().length <= 4;
  };
  const nodeRank = el => {
    const t = el.tagName;
    if (t === 'H1') return 1;
    if (t === 'H2') return 2;
    if (t === 'H3') return 3;
    if (t === 'H4') return 4;
    if (isBoldPointP(el)) return 5;
    return 0;
  };

  const ICON_FLAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3v18M5 4h11l-2.5 4.5L16 13H5"/></svg>';
  const ICON_SLASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7"/></svg>';

  const urlParams = new URLSearchParams(location.search);
  const articleChildren = article ? [...article.children] : [];
  const childRanks = articleChildren.map(nodeRank);

  const sections = [];
  const atoms = [];
  const itemById = new Map();
  const sectionByDomId = new Map();
  const atomByEl = new Map();
  const seenKeyCounts = new Map();
  const parentLiGroups = [];
  const tableGroups = [];
  const calloutTableChildren = new Map();

  const allocKey = base => {
    const occ = (seenKeyCounts.get(base) || 0) + 1;
    seenKeyCounts.set(base, occ);
    return occ === 1 ? base : `${base}-${occ}`;
  };

  const findAncestors = topIdx => {
    const anc = [];
    let minRank = 99;
    for (let j = topIdx - 1; j >= 0; j--) {
      const r = childRanks[j];
      if (r > 0 && r < minRank) {
        anc.push(articleChildren[j]);
        minRank = r;
        if (r === 1) break;
      }
    }
    return anc;
  };

  const makeInlineButtons = (item, onToggle) => {
    const actions = document.createElement('span');
    actions.className = 'kp-actions';
    const btnWeak = document.createElement('button');
    btnWeak.type = 'button';
    btnWeak.className = 'kp-btn kp-btn-weak';
    btnWeak.setAttribute('aria-pressed', 'false');
    btnWeak.title = '标记为不熟练，汇总至首页薄弱清单';
    btnWeak.innerHTML = `${ICON_FLAG}<span>不熟练</span>`;

    const btnSlash = document.createElement('button');
    btnSlash.type = 'button';
    btnSlash.className = 'kp-btn kp-btn-slash';
    btnSlash.setAttribute('aria-pressed', 'false');
    btnSlash.title = '熟练已掌握，淡化字迹以聚焦重点';
    btnSlash.innerHTML = `${ICON_SLASH}<span>斩</span>`;

    btnWeak.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); onToggle(item, 'weak'); });
    btnSlash.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); onToggle(item, 'mastered'); });
    actions.append(btnWeak, btnSlash);
    return { actions, btnWeak, btnSlash };
  };

  // 1. Collect Section Headings (h1..h4, p.kp-point-p)
  for (let i = 0; i < articleChildren.length; i++) {
    const rank = childRanks[i];
    if (!rank) continue;
    const el = articleChildren[i];
    const title = cleanKpTitle(fastText(el));
    if (!title || SKIP_EXACT.has(title) || SKIP_RE.test(title)) continue;

    let endIdx = articleChildren.length;
    for (let j = i + 1; j < articleChildren.length; j++) {
      if (childRanks[j] > 0 && childRanks[j] <= rank) { endIdx = j; break; }
    }
    while (endIdx > i + 1 && articleChildren[endIdx - 1].tagName === 'HR') endIdx--;

    const id = allocKey(`kp-${rank}:${fnv1a(title.toLowerCase())}`);
    const domId = el.id || `kp-sec-${i}`;
    if (!el.id) el.id = domId;

    if (rank === 5) el.classList.add('kp-point-p');
    el.classList.add('kp-head');
    el.dataset.kpId = id;

    const textWrap = document.createElement('span');
    textWrap.className = 'kp-heading-text';
    while (el.firstChild) textWrap.append(el.firstChild);
    el.append(textWrap);

    const sec = {
      kind: 'section',
      id,
      domId,
      rank,
      title: title.slice(0, 76),
      el,
      startIdx: i,
      endIdx,
      ancestorNodes: findAncestors(i),
      parentSection: null,
      btnWeak: null,
      btnSlash: null
    };
    const ctrls = makeInlineButtons(sec, (it, st) => toggleItemState(it, st));
    sec.btnWeak = ctrls.btnWeak;
    sec.btnSlash = ctrls.btnSlash;
    el.append(ctrls.actions);

    sections.push(sec);
    itemById.set(id, sec);
    sectionByDomId.set(domId, sec);
  }

  for (let i = 0; i < sections.length; i++) {
    for (let j = i - 1; j >= 0; j--) {
      if (sections[j].rank < sections[i].rank && sections[j].endIdx > sections[i].startIdx) {
        sections[i].parentSection = sections[j];
        break;
      }
    }
  }

  // 2. Collect Fine-Grained Atomic Knowledge Items (callout, leaf li, li-lead, standalone p, ALL tbody tr)
  let atomSeq = 0;
  const registerAtom = (kind, el, topIdx, rawSnippet, parentLis, parentTableBlock, parentCallout) => {
    const clean = cleanKpTitle(rawSnippet);
    if (!clean || clean.length < 4) return null;
    const enclosingSections = sections.filter(s => topIdx > s.startIdx && topIdx < s.endIdx);
    const nearestSec = enclosingSections.at(-1) || null;
    const secPrefix = nearestSec ? nearestSec.title.slice(0, 22) : '';
    const snippet = clean.slice(0, 56);
    const id = allocKey(`ka-${kind}:${fnv1a((secPrefix + '|' + clean.slice(0, 44)).toLowerCase())}`);
    const domId = el.id || `kp-atom-${++atomSeq}`;
    if (!el.id) el.id = domId;
    const displayTitle = secPrefix && !snippet.startsWith(secPrefix.slice(0, 8))
      ? `${secPrefix} · ${snippet}`.slice(0, 78)
      : clean.slice(0, 78);

    el.classList.add('kp-atom');
    el.dataset.kpId = id;
    const atom = {
      kind,
      id,
      domId,
      title: displayTitle,
      shortText: snippet,
      el,
      topIdx,
      parentLis: Array.isArray(parentLis) ? parentLis : [],
      parentTableBlock: parentTableBlock || null,
      parentCallout: parentCallout || null,
      enclosingSections,
      ancestorNodes: findAncestors(topIdx),
      btnWeak: null,
      btnSlash: null
    };
    atoms.push(atom);
    itemById.set(id, atom);
    atomByEl.set(el, atom);
    return atom;
  };

  const registerTableBlock = (blockEl, topIdx, parentLis, parentCallout) => {
    const rows = [...blockEl.querySelectorAll(':scope > .table-scroll > table > tbody > tr')];
    const rowAtoms = [];
    rows.forEach(tr => {
      const cells = [...tr.children].slice(0, 2).map(td => fastText(td)).filter(Boolean);
      const txt = cells.join(' · ') || fastText(tr);
      if (txt.length >= 4) {
        const a = registerAtom('tr', tr, topIdx, txt, parentLis, blockEl, parentCallout);
        if (a) rowAtoms.push(a);
      }
    });
    if (rowAtoms.length) {
      tableGroups.push({ block: blockEl, topIdx, parentLis: parentLis || [], parentCallout: parentCallout || null, rowAtoms });
    }
    return rowAtoms;
  };

  const registerCallout = (calloutEl, topIdx, parentLis) => {
    const summary = calloutEl.querySelector(':scope > summary');
    const titleEl = summary?.querySelector('.callout-title');
    const txt = fastText(titleEl || summary);
    const atom = registerAtom('callout', calloutEl, topIdx, txt, parentLis, null, null);
    if (atom && summary) {
      const ctrls = makeInlineButtons(atom, (it, st) => toggleItemState(it, st));
      atom.btnWeak = ctrls.btnWeak;
      atom.btnSlash = ctrls.btnSlash;
      const chev = summary.querySelector('.chevron');
      if (chev) summary.insertBefore(ctrls.actions, chev);
      else summary.append(ctrls.actions);
    }
    const innerTables = [...calloutEl.querySelectorAll('.table-block')];
    const nestedRows = [];
    innerTables.forEach(tb => {
      nestedRows.push(...registerTableBlock(tb, topIdx, parentLis, atom));
    });
    if (atom && nestedRows.length) calloutTableChildren.set(atom, nestedRows);
    return atom ? [atom, ...nestedRows] : nestedRows;
  };

  const isCompoundLiChild = c => (
    c.tagName === 'UL' ||
    c.tagName === 'OL' ||
    c.classList.contains('table-block') ||
    (c.tagName === 'DETAILS' && c.classList.contains('callout'))
  );

  for (let i = 0; i < articleChildren.length; i++) {
    if (childRanks[i] > 0) continue;
    const el = articleChildren[i];
    const tag = el.tagName;

    if (tag === 'DETAILS' && el.classList.contains('callout')) {
      registerCallout(el, i, []);
      continue;
    }

    if (tag === 'P') {
      const txt = fastText(el);
      const nextTag = articleChildren[i + 1]?.tagName;
      const isShortIntro = txt.length <= 28 && /[：:]$/.test(txt) && (nextTag === 'UL' || nextTag === 'OL' || articleChildren[i + 1]?.classList.contains('table-block'));
      if (txt.length >= 10 && !isShortIntro) {
        registerAtom('p', el, i, txt, [], null, null);
      }
      continue;
    }

    if (tag === 'UL' || tag === 'OL') {
      if (el.classList.contains('contains-task-list')) continue;
      const walkList = (listEl, outerParentLis) => {
        for (const li of listEl.children) {
          if (li.tagName !== 'LI' || li.classList.contains('task-list-item')) continue;
          const compoundKids = [...li.children].filter(isCompoundLiChild);
          if (compoundKids.length === 0) {
            const txt = fastText(li);
            if (txt.length >= 4) registerAtom('li', li, i, txt, outerParentLis, null, null);
            continue;
          }

          // Compound <li> containing nested lists, tables, and/or callouts: split cleanly so every row & sub-bullet is independent!
          const nextParentLis = [...outerParentLis, li];
          const groupAtoms = [];
          const hasTableChild = compoundKids.some(c => c.classList.contains('table-block'));

          // Collect leading nodes before first compound child
          const leadNodes = [];
          for (const n of [...li.childNodes]) {
            if (n.nodeType === 1 && isCompoundLiChild(n)) break;
            leadNodes.push(n);
          }
          if (leadNodes.length) {
            const probe = document.createElement('div');
            leadNodes.forEach(n => probe.append(n));
            const leadTxt = fastText(probe);
            const isTableTitleLead = hasTableChild && /[：:]$/.test(leadTxt);
            if (leadTxt.length >= 18 && !isTableTitleLead) {
              probe.className = 'kp-li-lead';
              li.insertBefore(probe, li.firstChild);
              const leadAtom = registerAtom('li-lead', probe, i, leadTxt, nextParentLis, null, null);
              if (leadAtom) groupAtoms.push(leadAtom);
            } else if (leadTxt.length > 0) {
              const lbl = document.createElement('span');
              lbl.className = 'kp-li-label';
              while (probe.firstChild) lbl.append(probe.firstChild);
              li.insertBefore(lbl, li.firstChild);
            }
          }

          const beforeCount = atoms.length;
          for (const child of [...li.children]) {
            if (child.tagName === 'UL' || child.tagName === 'OL') {
              walkList(child, nextParentLis);
            } else if (child.classList.contains('table-block')) {
              registerTableBlock(child, i, nextParentLis, null);
            } else if (child.tagName === 'DETAILS' && child.classList.contains('callout')) {
              registerCallout(child, i, nextParentLis);
            } else if (child.tagName === 'P' && !child.classList.contains('kp-li-lead')) {
              const pTxt = fastText(child);
              if (pTxt.length >= 10 && !/[：:]$/.test(pTxt)) {
                registerAtom('p', child, i, pTxt, nextParentLis, null, null);
              }
            }
          }
          for (let k = beforeCount; k < atoms.length; k++) groupAtoms.push(atoms[k]);
          parentLiGroups.push({ li, topIdx: i, childAtoms: groupAtoms });
        }
      };
      walkList(el, []);
      continue;
    }

    if (el.classList.contains('table-block')) {
      registerTableBlock(el, i, [], null);
    }
  }

  // Refresh stored titles/domIds for existing persisted marks
  let migrated = false;
  for (const [id, item] of itemById.entries()) {
    const rec = state.kp[id];
    if (rec && (rec.h !== item.domId || rec.t !== item.title)) {
      rec.h = item.domId;
      rec.t = item.title;
      migrated = true;
    }
  }
  if (migrated) persist();

  const normalizeView = v => (v === 'hide' || v === 'weak' || v === 'dim') ? v : 'dim';
  let kpView = urlParams.get('filter') === 'weak' ? 'weak' : normalizeView(globalPrefs.kpView);
  let rapidMode = false;

  /* ==================== Shared Floating Micro-Toolbar for Fine-Grained Items ==================== */
  const floatBar = document.createElement('div');
  floatBar.className = 'kp-float-bar';
  floatBar.setAttribute('role', 'toolbar');
  floatBar.setAttribute('aria-label', '考点操作');
  floatBar.hidden = true;
  floatBar.innerHTML = `
    <button type="button" class="kp-btn kp-btn-weak" data-float-act="weak" aria-pressed="false">${ICON_FLAG}<span>不熟练</span></button>
    <span class="kp-float-sep" aria-hidden="true"></span>
    <button type="button" class="kp-btn kp-btn-slash" data-float-act="mastered" aria-pressed="false">${ICON_SLASH}<span>斩</span></button>
  `;
  document.body.append(floatBar);

  let hoveredAtom = null;
  let floatHideTimer = 0;
  let floatShownAt = 0;

  const getDirectStatus = item => {
    const rec = state.kp[item.id];
    return rec && (rec.s === 'mastered' || rec.s === 'weak') ? rec.s : '';
  };

  const hideFloatBar = () => {
    clearTimeout(floatHideTimer);
    if (hoveredAtom) hoveredAtom.el.classList.remove('kp-atom-hover');
    hoveredAtom = null;
    floatBar.hidden = true;
  };

  const syncFloatBarButtons = atom => {
    const st = getDirectStatus(atom);
    const effDim = atom.el.classList.contains('kp-dimmed');
    const bW = floatBar.querySelector('[data-float-act="weak"]');
    const bS = floatBar.querySelector('[data-float-act="mastered"]');
    bW.setAttribute('aria-pressed', String(st === 'weak'));
    bS.setAttribute('aria-pressed', String(st === 'mastered'));
    bS.querySelector('span').textContent = (st === 'mastered' || effDim) ? '恢复' : '斩';
  };

  const showFloatBar = atom => {
    if (!atom || atom.kind === 'callout' || atom.el.classList.contains('kp-hidden')) return;
    clearTimeout(floatHideTimer);
    const switching = hoveredAtom !== atom || floatBar.hidden;
    if (hoveredAtom && hoveredAtom !== atom) hoveredAtom.el.classList.remove('kp-atom-hover');
    hoveredAtom = atom;
    atom.el.classList.add('kp-atom-hover');
    syncFloatBarButtons(atom);
    floatBar.hidden = false;
    if (switching) floatShownAt = Date.now();

    const rect = atom.el.getBoundingClientRect();
    const scrollWrap = atom.kind === 'tr' ? atom.el.closest('.table-scroll') : null;
    const rightBound = scrollWrap ? Math.min(rect.right, scrollWrap.getBoundingClientRect().right) : rect.right;
    const bw = floatBar.offsetWidth || 136;
    const bh = floatBar.offsetHeight || 36;
    const vw = window.innerWidth;
    let top = rect.top - bh - 4;
    if (top < 64) top = Math.max(64, rect.top + 3);
    let left = Math.min(vw - bw - 10, rightBound - bw - 2);
    if (left < 10) left = 10;
    floatBar.style.top = `${Math.round(top)}px`;
    floatBar.style.left = `${Math.round(left)}px`;
  };

  floatBar.addEventListener('pointerenter', () => clearTimeout(floatHideTimer));
  floatBar.addEventListener('pointerleave', () => {
    floatHideTimer = setTimeout(hideFloatBar, 160);
  });
  floatBar.addEventListener('click', e => {
    const btn = e.target.closest('[data-float-act]');
    if (!btn || !hoveredAtom) return;
    e.stopPropagation();
    const act = btn.dataset.floatAct;
    const targetAtom = hoveredAtom;
    toggleItemState(targetAtom, act);
    if (kpView === 'hide' || kpView === 'weak') hideFloatBar();
    else syncFloatBarButtons(targetAtom);
  });

  if (article) {
    article.addEventListener('pointerover', e => {
      if (e.pointerType === 'touch' || rapidMode || window.innerWidth <= 900) return;
      const el = e.target.closest('.kp-atom:not(.callout)');
      if (!el) return;
      const atom = atomByEl.get(el);
      if (atom) showFloatBar(atom);
    });
    article.addEventListener('pointerout', e => {
      if (e.pointerType === 'touch' || window.innerWidth <= 900) return;
      const related = e.relatedTarget;
      if (related && (related.closest?.('.kp-float-bar') || related.closest?.('.kp-atom:not(.callout)') === hoveredAtom?.el)) return;
      clearTimeout(floatHideTimer);
      floatHideTimer = setTimeout(hideFloatBar, 180);
    });
    article.addEventListener('click', e => {
      if (e.target.closest('a,button,summary,input,label,.image-button,.kp-actions')) return;
      const el = e.target.closest('.kp-atom:not(.callout)');
      if (!el) {
        if (!floatBar.hidden) hideFloatBar();
        return;
      }
      const atom = atomByEl.get(el);
      if (!atom) return;
      if (rapidMode) {
        toggleItemState(atom, 'mastered');
        return;
      }
      if (window.matchMedia('(hover: none)').matches || window.innerWidth <= 900) {
        if (hoveredAtom === atom && !floatBar.hidden && Date.now() - floatShownAt > 320) hideFloatBar();
        else showFloatBar(atom);
      }
    });
  }
  document.addEventListener('click', e => {
    if (!floatBar.hidden && !e.target.closest('.kp-float-bar,.kp-atom')) hideFloatBar();
  });
  window.addEventListener('scroll', () => { if (!floatBar.hidden) hideFloatBar(); }, { passive: true });

  /* ==================== Focus Bar & Mini TOC Switch ==================== */
  let focusBar = null;
  let emptyBanner = null;
  let topbarKpBtn = null;
  const kpViewButtons = [];
  const totalUnits = sections.length + atoms.length;

  if (totalUnits > 0 && article) {
    focusBar = document.createElement('section');
    focusBar.className = 'kp-focus-bar';
    focusBar.setAttribute('aria-label', '考点掌握筛选');
    focusBar.innerHTML = `
      <div class="kp-seg" role="group" aria-label="切换考点视图">
        <button type="button" data-kp-view="dim" aria-pressed="false">淡化已斩</button>
        <button type="button" data-kp-view="hide" aria-pressed="false">隐藏已斩</button>
        <button type="button" data-kp-view="weak" aria-pressed="false">只看不熟练</button>
      </div>
      <div class="kp-bar-meta">
        <span id="kp-stat-text"></span>
        <button type="button" class="kp-rapid-btn" id="kp-rapid-toggle" aria-pressed="false" title="开启后直接轻点任意要点、例题或表格行即可快速斩除淡化">点按快斩</button>
        <button type="button" class="kp-reset-btn" id="kp-restore-all" hidden>恢复已斩</button>
      </div>
      <div class="kp-progress-track" aria-hidden="true"><div class="kp-progress-fill" id="kp-progress-fill"></div></div>
    `;
    article.parentElement.insertBefore(focusBar, article);

    emptyBanner = document.createElement('div');
    emptyBanner.className = 'kp-empty-banner';
    emptyBanner.hidden = true;
    article.parentElement.insertBefore(emptyBanner, article);

    const makeMiniSwitch = () => {
      const sw = document.createElement('div');
      sw.className = 'sidebar-kp-switch';
      sw.setAttribute('role', 'group');
      sw.setAttribute('aria-label', '快捷切换视图');
      sw.innerHTML = `
        <button type="button" data-kp-view="dim" aria-pressed="false">淡化</button>
        <button type="button" data-kp-view="hide" aria-pressed="false">隐藏</button>
        <button type="button" data-kp-view="weak" aria-pressed="false">不熟练</button>
      `;
      return sw;
    };
    const sideHeading = $('.sidebar-heading');
    if (sideHeading) sideHeading.after(makeMiniSwitch());
    const tocDlgHeading = $('#toc-dialog .dialog-heading');
    if (tocDlgHeading) tocDlgHeading.after(makeMiniSwitch());

    const progressLabel = $('.progress-label');
    if (progressLabel) {
      topbarKpBtn = document.createElement('button');
      topbarKpBtn.type = 'button';
      topbarKpBtn.className = 'topbar-kp-stat';
      topbarKpBtn.title = '跳转到本章考点专注栏';
      topbarKpBtn.hidden = true;
      topbarKpBtn.addEventListener('click', () => {
        focusBar.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
      progressLabel.parentElement.insertBefore(topbarKpBtn, progressLabel);
    }

    kpViewButtons.push(...$$('[data-kp-view]'));
    kpViewButtons.forEach(btn => {
      btn.addEventListener('click', () => setKpView(btn.dataset.kpView, true));
    });

    $('#kp-rapid-toggle').addEventListener('click', () => {
      rapidMode = !rapidMode;
      document.documentElement.classList.toggle('kp-rapid-mode', rapidMode);
      $('#kp-rapid-toggle').setAttribute('aria-pressed', String(rapidMode));
      hideFloatBar();
      toast(rapidMode ? '已开启「点按快斩」：直接点击任意条目或表格行即可淡化/恢复' : '已退出点按快斩模式');
    });

    $('#kp-restore-all').addEventListener('click', () => {
      const prevSlashed = {};
      let count = 0;
      for (const [id, rec] of Object.entries(state.kp)) {
        if (rec?.s === 'mastered') {
          prevSlashed[id] = { ...rec };
          delete state.kp[id];
          count++;
        }
      }
      if (!count) return;
      persist();
      reconcileKp();
      toast(`已恢复本章 ${count} 处已斩标记`, () => {
        Object.assign(state.kp, prevSlashed);
        persist();
        reconcileKp();
      });
    });
  }

  function setKpView(nextView, savePref) {
    kpView = normalizeView(nextView);
    if (savePref && (kpView === 'dim' || kpView === 'hide')) {
      globalPrefs.kpView = kpView;
      persistPrefs();
    }
    hideFloatBar();
    reconcileKp();
    updateProgress();
  }

  function toggleItemState(item, targetState) {
    const prev = state.kp[item.id] ? { ...state.kp[item.id] } : null;
    const curStatus = prev?.s || '';

    // If user clicks "恢复" on an atom that is only dimmed via a slashed parent callout or section, restore that parent cleanly
    if (targetState === 'mastered' && curStatus !== 'mastered' && item.kind !== 'section' && item.el.classList.contains('kp-dimmed')) {
      if (item.parentCallout && getDirectStatus(item.parentCallout) === 'mastered') {
        const prevC = { ...state.kp[item.parentCallout.id] };
        delete state.kp[item.parentCallout.id];
        persist();
        reconcileKp();
        toast(`已恢复所在卡片「${item.parentCallout.shortText.slice(0, 18)}」`, () => {
          state.kp[item.parentCallout.id] = prevC;
          persist();
          reconcileKp();
        });
        return;
      }
      const mSec = [...item.enclosingSections].reverse().find(s => getDirectStatus(s) === 'mastered');
      if (mSec) {
        const prevSec = { ...state.kp[mSec.id] };
        delete state.kp[mSec.id];
        persist();
        reconcileKp();
        toast(`已恢复所在小节「${mSec.title.slice(0, 18)}」`, () => {
          state.kp[mSec.id] = prevSec;
          persist();
          reconcileKp();
        });
        return;
      }
    }

    if (curStatus === targetState) {
      delete state.kp[item.id];
    } else {
      state.kp[item.id] = { s: targetState, t: item.title, h: item.domId, u: Date.now() };
      if (targetState === 'mastered' && item.kind === 'callout' && kpView === 'dim') {
        item.el.open = false;
      }
    }
    persist();
    reconcileKp();
    updateProgress();

    const nextStatus = getDirectStatus(item);
    const shortName = (item.shortText || item.title).slice(0, 22) + ((item.shortText || item.title).length > 22 ? '…' : '');
    const undoFn = () => {
      if (prev) state.kp[item.id] = prev;
      else delete state.kp[item.id];
      persist();
      reconcileKp();
      updateProgress();
    };
    if (nextStatus === 'mastered') {
      const msg = curStatus === 'weak'
        ? `已攻克并淡化「${shortName}」`
        : kpView === 'hide'
          ? `已斩并隐藏「${shortName}」`
          : `已斩并淡化「${shortName}」`;
      toast(msg, undoFn);
    } else if (nextStatus === 'weak') {
      toast(`已标为不熟练「${shortName}」`, undoFn);
    } else {
      toast(curStatus === 'mastered' ? `已恢复清晰显示「${shortName}」` : `已取消不熟练「${shortName}」`, undoFn);
    }
  }

  function isSectionCoveredByMasteredParent(sec) {
    let cur = sec.parentSection;
    while (cur) {
      if (getDirectStatus(cur) === 'mastered') return true;
      cur = cur.parentSection;
    }
    return false;
  }

  function reconcileKp() {
    if (!totalUnits) return;

    // 1. Clean all transient state classes
    for (const el of articleChildren) {
      el.classList.remove('kp-hidden', 'kp-dimmed', 'kp-body-weak', 'kp-context-ancestor');
    }
    for (const a of atoms) {
      a.el.classList.remove('kp-hidden', 'kp-dimmed');
      const st = getDirectStatus(a);
      if (st) a.el.dataset.kpState = st;
      else delete a.el.dataset.kpState;
      if (a.btnWeak && a.btnSlash) {
        a.btnWeak.setAttribute('aria-pressed', String(st === 'weak'));
        a.btnSlash.setAttribute('aria-pressed', String(st === 'mastered'));
        a.btnSlash.querySelector('span').textContent = st === 'mastered' ? '恢复' : '斩';
      }
    }
    for (const g of parentLiGroups) {
      g.li.classList.remove('kp-hidden', 'kp-li-group-dim');
    }
    for (const tg of tableGroups) {
      tg.block.classList.remove('kp-hidden');
    }

    let directSlashed = 0;
    let directWeak = 0;
    let effectiveMasteredAtoms = 0;

    // Sync section buttons & counts
    for (const sec of sections) {
      const st = getDirectStatus(sec);
      if (st === 'mastered') directSlashed++;
      if (st === 'weak') directWeak++;
      if (st) sec.el.dataset.kpState = st;
      else delete sec.el.dataset.kpState;
      sec.btnWeak.setAttribute('aria-pressed', String(st === 'weak'));
      sec.btnSlash.setAttribute('aria-pressed', String(st === 'mastered'));
      sec.btnSlash.querySelector('span').textContent = st === 'mastered' ? '恢复' : '斩';
    }

    // Determine effective status of every atom (child explicit 'weak' ALWAYS overrides slashed parent!)
    const atomEff = new Map();
    for (const a of atoms) {
      const st = getDirectStatus(a);
      if (st === 'mastered') directSlashed++;
      if (st === 'weak') directWeak++;

      let eff = st;
      if (!eff && a.parentCallout) {
        const cSt = getDirectStatus(a.parentCallout);
        if (cSt) eff = cSt;
      }
      if (!eff) {
        // Inherit from nearest marked enclosing section
        for (let k = a.enclosingSections.length - 1; k >= 0; k--) {
          const sSt = getDirectStatus(a.enclosingSections[k]);
          if (sSt) { eff = sSt; break; }
        }
      }
      atomEff.set(a, eff);
      if (eff === 'mastered') effectiveMasteredAtoms++;
    }

    // Track which sections contain any weak descendant so slashed parent never hides a weak child
    const sectionHasWeakDescendant = new Set();
    for (const a of atoms) {
      if (getDirectStatus(a) === 'weak') {
        a.enclosingSections.forEach(s => sectionHasWeakDescendant.add(s));
      }
    }
    for (const s of sections) {
      if (getDirectStatus(s) === 'weak') {
        let p = s.parentSection;
        while (p) { sectionHasWeakDescendant.add(p); p = p.parentSection; }
      }
    }

    if (kpView === 'dim') {
      // Elegant ghost-ink dimming (zero hiding, zero layout jump!)
      for (const sec of sections) {
        const st = getDirectStatus(sec);
        const effM = st === 'mastered' || (st !== 'weak' && isSectionCoveredByMasteredParent(sec));
        if (effM) sec.el.classList.add('kp-dimmed');
        if (st === 'weak') {
          for (let idx = sec.startIdx + 1; idx < sec.endIdx; idx++) {
            const node = articleChildren[idx];
            if (!node.classList.contains('kp-head')) node.classList.add('kp-body-weak');
          }
        }
      }
      // Dim individual mastered atoms (skipping any explicitly weak atom or callout containing a weak table row!)
      const topHasAnyAtom = new Set();
      for (const a of atoms) {
        topHasAnyAtom.add(a.topIdx);
        const eff = atomEff.get(a);
        if (eff === 'mastered') {
          if (a.kind === 'callout') {
            const nestedRows = calloutTableChildren.get(a);
            if (nestedRows && nestedRows.some(r => getDirectStatus(r) === 'weak')) continue;
          }
          a.el.classList.add('kp-dimmed');
        }
      }
      // Dim residual non-atom blocks (e.g., figures, pre, intro p) under a mastered section
      for (const sec of sections) {
        if (getDirectStatus(sec) !== 'mastered') continue;
        for (let idx = sec.startIdx + 1; idx < sec.endIdx; idx++) {
          if (childRanks[idx] > 0 || topHasAnyAtom.has(idx)) continue;
          articleChildren[idx].classList.add('kp-dimmed');
        }
      }
      // Gently soften parent <li> labels when all their child atoms are dimmed
      for (const g of parentLiGroups) {
        if (g.childAtoms.length && g.childAtoms.every(a => atomEff.get(a) === 'mastered')) {
          g.li.classList.add('kp-li-group-dim');
        }
      }
    } else if (kpView === 'hide') {
      // Compact sprint mode: hide mastered items while preserving any explicit weak child!
      const topHasAnyAtom = new Set();
      const topHasVisibleAtom = new Set();
      for (const a of atoms) {
        topHasAnyAtom.add(a.topIdx);
        const isWeakCalloutHost = a.kind === 'callout' && (calloutTableChildren.get(a) || []).some(r => getDirectStatus(r) === 'weak');
        if (atomEff.get(a) === 'mastered' && !isWeakCalloutHost) a.el.classList.add('kp-hidden');
        else topHasVisibleAtom.add(a.topIdx);
      }
      for (const tg of tableGroups) {
        if (tg.rowAtoms.every(r => r.el.classList.contains('kp-hidden'))) {
          tg.block.classList.add('kp-hidden');
        }
      }
      for (const g of parentLiGroups) {
        if (g.childAtoms.length && g.childAtoms.every(a => a.el.classList.contains('kp-hidden'))) {
          g.li.classList.add('kp-hidden');
        }
      }
      for (const idx of topHasAnyAtom) {
        if (!topHasVisibleAtom.has(idx)) articleChildren[idx].classList.add('kp-hidden');
      }
      for (const sec of sections) {
        const st = getDirectStatus(sec);
        const effM = st === 'mastered' || (st !== 'weak' && isSectionCoveredByMasteredParent(sec));
        if (effM) {
          if (sectionHasWeakDescendant.has(sec)) {
            sec.el.classList.add('kp-context-ancestor');
          } else {
            sec.el.classList.add('kp-hidden');
          }
          for (let idx = sec.startIdx + 1; idx < sec.endIdx; idx++) {
            if (childRanks[idx] > 0 || topHasAnyAtom.has(idx)) continue;
            articleChildren[idx].classList.add('kp-hidden');
          }
        }
        if (st === 'weak') {
          for (let idx = sec.startIdx + 1; idx < sec.endIdx; idx++) {
            const node = articleChildren[idx];
            if (!node.classList.contains('kp-head') && !node.classList.contains('kp-hidden')) {
              node.classList.add('kp-body-weak');
            }
          }
        }
      }
      // Clean consecutive/leading <hr>
      let prevHr = true;
      for (const node of articleChildren) {
        if (node.classList.contains('kp-hidden')) continue;
        if (node.tagName === 'HR') {
          if (prevHr) node.classList.add('kp-hidden');
          else prevHr = true;
        } else prevHr = false;
      }
    } else if (kpView === 'weak') {
      // Distilled exam-eve cram sheet: ONLY weak items + their table headers + slim section breadcrumbs
      for (const el of articleChildren) el.classList.add('kp-hidden');
      for (const a of atoms) a.el.classList.add('kp-hidden');
      for (const g of parentLiGroups) g.li.classList.add('kp-hidden');
      for (const tg of tableGroups) tg.block.classList.add('kp-hidden');

      const revealedAncestors = new Set();
      const revealAncestors = list => {
        for (const anc of list) {
          anc.classList.remove('kp-hidden');
          revealedAncestors.add(anc);
        }
      };
      const revealAtomContainers = a => {
        articleChildren[a.topIdx].classList.remove('kp-hidden');
        a.el.classList.remove('kp-hidden');
        for (const pli of a.parentLis) pli.classList.remove('kp-hidden');
        if (a.parentTableBlock) a.parentTableBlock.classList.remove('kp-hidden');
        if (a.parentCallout) {
          a.parentCallout.el.classList.remove('kp-hidden');
          a.parentCallout.el.open = true;
        }
      };

      // Reveal weak sections and their non-mastered contents
      for (const sec of sections) {
        if (getDirectStatus(sec) !== 'weak') continue;
        sec.el.classList.remove('kp-hidden');
        revealAncestors(sec.ancestorNodes);
        for (let idx = sec.startIdx + 1; idx < sec.endIdx; idx++) {
          articleChildren[idx].classList.remove('kp-hidden');
        }
        for (const a of atoms) {
          if (a.topIdx > sec.startIdx && a.topIdx < sec.endIdx && atomEff.get(a) !== 'mastered') {
            revealAtomContainers(a);
          }
        }
      }

      // Reveal individually marked weak atoms (even inside non-weak or slashed sections/lists/tables!)
      for (const a of atoms) {
        if (getDirectStatus(a) !== 'weak') continue;
        revealAtomContainers(a);
        revealAncestors(a.ancestorNodes);
      }

      // Style context-only ancestor headings subtly
      for (const anc of revealedAncestors) {
        const ancSec = anc.dataset.kpId ? itemById.get(anc.dataset.kpId) : null;
        if (!ancSec || getDirectStatus(ancSec) !== 'weak') {
          anc.classList.add('kp-context-ancestor');
        }
      }
    }

    // 2. Sync Focus Bar, Topbar & Progress
    kpViewButtons.forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.kpView === kpView));
      if (btn.dataset.kpView === 'weak') {
        const isMini = btn.closest('.sidebar-kp-switch');
        btn.textContent = directWeak > 0
          ? (isMini ? `弱 ${directWeak}` : `只看不熟练 (${directWeak})`)
          : (isMini ? '不熟练' : '只看不熟练');
      }
    });

    const pct = atoms.length ? Math.round((effectiveMasteredAtoms / atoms.length) * 100) : 0;
    const statEl = $('#kp-stat-text');
    if (statEl) {
      statEl.innerHTML = `<span class="kp-stat-mastered">已斩 ${directSlashed}</span> · <span class="kp-stat-weak">不熟练 ${directWeak}</span> · 进度 ${pct}%`;
    }
    const fill = $('#kp-progress-fill');
    if (fill) fill.style.width = `${pct}%`;
    const restoreBtn = $('#kp-restore-all');
    if (restoreBtn) restoreBtn.hidden = directSlashed === 0;

    if (topbarKpBtn) {
      if (directSlashed > 0 || directWeak > 0) {
        topbarKpBtn.hidden = false;
        const parts = [];
        if (directWeak > 0) parts.push(`<span class="t-weak">弱 ${directWeak}</span>`);
        if (directSlashed > 0) parts.push(`<span class="t-slash">斩 ${directSlashed}</span>`);
        topbarKpBtn.innerHTML = parts.join('<span>·</span>');
      } else {
        topbarKpBtn.hidden = true;
      }
    }

    // 3. Sync TOC links
    $$('.toc a').forEach(a => {
      const id = (a.getAttribute('href') || '').slice(1);
      const sec = sectionByDomId.get(id);
      if (!sec) return;
      const st = getDirectStatus(sec);
      a.classList.toggle('toc-is-weak', st === 'weak' || sectionHasWeakDescendant.has(sec));
      a.classList.toggle('toc-is-slashed', st === 'mastered' || isSectionCoveredByMasteredParent(sec));
    });

    // 4. Empty states
    if (emptyBanner) {
      if (kpView === 'weak' && directWeak === 0) {
        emptyBanner.hidden = false;
        emptyBanner.innerHTML = `<h3>本章暂无「不熟练」标记</h3><p>悬停（手机端轻点）任意考点标题、要点条目、例题卡片或表格行，点击「不熟练」即可汇集到这里。</p><button type="button" id="kp-back-dim">返回淡化视图</button>`;
        $('#kp-back-dim')?.addEventListener('click', () => setKpView('dim', false));
      } else if (kpView === 'hide' && atoms.length > 0 && effectiveMasteredAtoms >= atoms.length && directWeak === 0) {
        emptyBanner.hidden = false;
        emptyBanner.innerHTML = `<h3>本章全部细粒度考点已斩完</h3><p>当前已隐藏所有已斩条目。随时可切回「淡化已斩」视图完整复看或恢复。</p><button type="button" id="kp-show-dim">切回淡化视图</button>`;
        $('#kp-show-dim')?.addEventListener('click', () => setKpView('dim', false));
      } else {
        emptyBanner.hidden = true;
      }
    }
  }

  function revealForTarget(element) {
    if (!element) return;
    let parent = element.parentElement;
    while (parent) {
      if (parent.tagName === 'DETAILS') parent.open = true;
      parent = parent.parentElement;
    }
    if (element.classList.contains('kp-hidden') || element.closest?.('.kp-hidden')) {
      kpView = 'dim';
      reconcileKp();
    }
  }

  reconcileKp();

  /* ==================== Dialogs & Navigation ==================== */
  let dialogTrigger = null;
  const openDialog = (id, trigger) => {
    dialogTrigger = trigger || document.activeElement;
    const dialog = document.getElementById(id);
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    document.body.style.overflow = 'hidden';
    if (id === 'search-dialog') setTimeout(() => { $('#search-input').focus(); ensureSearchIndex(); }, 30);
    if (id === 'toc-dialog') setTimeout(() => dialog.querySelector('.active')?.scrollIntoView({ block: 'center' }), 30);
  };
  const closeDialog = dialog => {
    if (typeof dialog.close === 'function') dialog.close(); else dialog.removeAttribute('open');
    document.body.style.overflow = '';
  };
  $$('[data-open]').forEach(button => button.addEventListener('click', () => openDialog(button.dataset.open, button)));
  $$('dialog').forEach(dialog => {
    dialog.querySelectorAll('.close-dialog').forEach(button => button.addEventListener('click', () => closeDialog(dialog)));
    dialog.addEventListener('click', event => {
      const rect = dialog.getBoundingClientRect();
      if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) closeDialog(dialog);
    });
    dialog.addEventListener('close', () => { document.body.style.overflow = ''; dialogTrigger?.focus({ preventScroll: true }); });
  });

  $$('.toc a,.chapter-end a,.brand,.skip-link').forEach(link => link.addEventListener('click', event => {
    const hash = link.getAttribute('href');
    if (!hash?.startsWith('#')) return;
    const target = document.getElementById(hash.slice(1));
    if (!target) return;
    event.preventDefault();
    const dialog = link.closest('dialog');
    if (dialog) closeDialog(dialog);
    revealForTarget(target);
    target.scrollIntoView({ behavior: 'instant', block: 'start' });
    try { history.replaceState(null, '', hash); } catch {}
    updateProgress();
  }));
  $('#back-top').addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'instant' }));

  /* ==================== Reading Progress & Resume ==================== */
  const headings = $$('#article h1,#article h2,#article h3');
  const anchors = $$('.toc a');
  let currentHeading = null;
  let scrollFrame = 0;
  let saveTimer = 0;
  const oldPosition = state.position && document.getElementById(state.position.id) ? { ...state.position } : null;
  if (oldPosition && oldPosition.ratio > .005) {
    $('#resume-label').textContent = (readableText(document.getElementById(oldPosition.heading || oldPosition.id)) || '上次阅读的位置').slice(0, 65);
    $('#resume').hidden = false;
    $('#resume').addEventListener('click', () => {
      const target = document.getElementById(oldPosition.id);
      revealForTarget(target);
      $('#resume').hidden = true;
      window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY + (Number.isFinite(oldPosition.offset) ? oldPosition.offset : -75), behavior: 'instant' });
      updateProgress();
    });
  }

  function readingPosition(ratio) {
    let nearest = currentHeading;
    for (const element of $$('#article [id]')) {
      if (element.getClientRects().length && element.getBoundingClientRect().top <= 110) nearest = element;
    }
    return { id: nearest?.id || currentHeading?.id, heading: currentHeading?.id, offset: nearest ? -nearest.getBoundingClientRect().top : 0, ratio };
  }

  function updateProgress() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? Math.max(0, Math.min(1, window.scrollY / max)) : 0;
    $('#read-percent').textContent = Math.round(ratio * 100);
    $('#progress-fill').style.width = `${ratio * 100}%`;
    let active = null;
    for (const heading of headings) {
      if (!heading.getClientRects().length) continue;
      if (!active || heading.getBoundingClientRect().top <= 110) active = heading;
      else break;
    }
    if (!active) active = headings[0];
    if (active && active !== currentHeading) {
      currentHeading = active;
      anchors.forEach(anchor => {
        const isActive = anchor.hash === `#${active.id}`;
        anchor.classList.toggle('active', isActive);
        if (isActive) anchor.setAttribute('aria-current', 'location');
        else anchor.removeAttribute('aria-current');
      });
    }
    const chapterLabel = document.body.dataset.chapterLabel || `第${document.body.dataset.chapter}章`;
    $('#current-section').textContent = window.scrollY < 240
      ? `${chapterLabel} · ${document.querySelector('.hero h1').textContent}`
      : readableText(active);
    clearTimeout(saveTimer);
    if (window.scrollY > 240 && active) {
      saveTimer = setTimeout(() => {
        state.position = readingPosition(ratio);
        state.lastVisit = Date.now();
        persist();
      }, 350);
    }
  }

  const dock = $('.reader-dock');
  let lastY = window.scrollY;
  let lastGestureAt = 0;
  const markGesture = () => { lastGestureAt = Date.now(); };
  window.addEventListener('touchmove', markGesture, { passive: true });
  window.addEventListener('wheel', markGesture, { passive: true });
  const showDock = () => dock?.classList.remove('dock-hidden');
  window.addEventListener('scroll', () => {
    const y = window.scrollY;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (dock && Date.now() - lastGestureAt < 450 && !$$('dialog[open]').length) {
      const dy = y - lastY;
      if (y < 160 || max - y < 140 || dy < -10) showDock();
      else if (y > 200 && dy > 16) dock.classList.add('dock-hidden');
    } else if (y < 160 || max - y < 140) showDock();
    lastY = y;
    if (!scrollFrame) scrollFrame = requestAnimationFrame(() => { updateProgress(); scrollFrame = 0; });
  }, { passive: true });

  $('#article').addEventListener('click', event => {
    if (!event.target.closest('a,button,summary,input,label,.image-button,.kp-atom')) showDock();
  });
  window.addEventListener('resize', updateProgress);
  $('#article').addEventListener('toggle', updateProgress, true);
  window.addEventListener('pagehide', () => {
    if (currentHeading && window.scrollY > 240) {
      state.position = readingPosition(window.scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight));
      state.lastVisit = Date.now();
      persist();
    }
  });

  /* ==================== Mindmap Return Bar & Hash Arrival ==================== */
  const mmFromRaw = (urlParams.get('from') || '').trim();
  const mmNodeRaw = (urlParams.get('node') || '').trim();
  const mmFrom = /^[a-z0-9_-]+\.html$/i.test(mmFromRaw) ? mmFromRaw : '';
  const mmNode = /^[a-z0-9_-]+$/i.test(mmNodeRaw) ? mmNodeRaw : '';
  const mmLabel = (urlParams.get('label') || '').trim().slice(0, 22);
  if (mmFrom) document.documentElement.dataset.mmReturn = '1';

  let hashTarget = null;
  if (location.hash.length > 1) {
    hashTarget = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (hashTarget) {
      revealForTarget(hashTarget);
      requestAnimationFrame(() => {
        hashTarget.scrollIntoView({ behavior: 'instant', block: 'center' });
        hashTarget.classList.add('mindmap-arrival');
        setTimeout(() => hashTarget.classList.remove('mindmap-arrival'), 3200);
        updateProgress();
      });
    }
  }
  updateProgress();

  if (mmFrom) {
    const resumeBtn = $('#resume');
    if (resumeBtn) resumeBtn.hidden = true;
    const mmKeyMatch = mmFrom.match(/^([a-z]+)-ch(\d+)-mindmap\.html$/i);
    const mmStorageKey = mmKeyMatch ? `notes-${mmKeyMatch[1].toLowerCase()}-ch${mmKeyMatch[2]}-mindmap-v1` : '';
    const readMmState = () => {
      if (!mmStorageKey) return { mastered: new Set(), stuck: new Set() };
      try {
        const raw = JSON.parse(localStorage.getItem(mmStorageKey) || 'null');
        return {
          mastered: new Set(Array.isArray(raw?.mastered) ? raw.mastered : []),
          stuck: new Set(Array.isArray(raw?.stuck) ? raw.stuck : [])
        };
      } catch {
        return { mastered: new Set(), stuck: new Set() };
      }
    };
    const writeMmState = mm => {
      if (!mmStorageKey) return;
      try {
        localStorage.setItem(mmStorageKey, JSON.stringify({
          mastered: [...mm.mastered],
          stuck: [...mm.stuck]
        }));
      } catch {}
    };

    const bar = document.createElement('nav');
    bar.className = 'mindmap-return-bar';
    bar.setAttribute('aria-label', '返回思维导图');

    const backLink = document.createElement('a');
    backLink.className = 'mm-back';
    backLink.href = mmNode ? `${mmFrom}?focus=${encodeURIComponent(mmNode)}` : mmFrom;
    backLink.textContent = mmLabel ? `← 返回导图 · ${mmLabel}` : '← 返回思维导图';
    bar.append(backLink);

    if (mmNode && mmStorageKey) {
      const btnM = document.createElement('button');
      btnM.type = 'button';
      btnM.className = 'mm-mark is-mastered';
      btnM.textContent = '✓ 已懂';

      const btnS = document.createElement('button');
      btnS.type = 'button';
      btnS.className = 'mm-mark is-stuck';
      btnS.textContent = '⚑ 卡壳';

      const syncMarks = () => {
        const mm = readMmState();
        btnM.setAttribute('aria-pressed', String(mm.mastered.has(mmNode)));
        btnS.setAttribute('aria-pressed', String(mm.stuck.has(mmNode)));
      };
      syncMarks();

      btnM.addEventListener('click', () => {
        const mm = readMmState();
        if (mm.mastered.has(mmNode)) {
          mm.mastered.delete(mmNode);
          toast('已取消「已懂」标记');
        } else {
          mm.mastered.add(mmNode);
          mm.stuck.delete(mmNode);
          toast('已标记为「已懂」，返回导图自动同步');
        }
        writeMmState(mm);
        syncMarks();
      });

      btnS.addEventListener('click', () => {
        const mm = readMmState();
        if (mm.stuck.has(mmNode)) {
          mm.stuck.delete(mmNode);
          toast('已取消「卡壳」标记');
        } else {
          mm.stuck.add(mmNode);
          mm.mastered.delete(mmNode);
          toast('已标为「仍卡壳」，返回导图优先复看');
        }
        writeMmState(mm);
        syncMarks();
      });

      bar.append(btnM, btnS);
    }

    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'mm-dismiss';
    dismissBtn.setAttribute('aria-label', '收起返回导图栏');
    dismissBtn.textContent = '×';
    dismissBtn.addEventListener('click', () => bar.remove());
    bar.append(dismissBtn);

    document.body.append(bar);
  }

  /* ==================== Self-Test Checkboxes ==================== */
  const checks = state.checks && typeof state.checks === 'object' ? state.checks : {};
  $$('[data-check]').forEach(input => {
    input.checked = !!checks[input.dataset.check];
    input.closest('li').classList.toggle('checked', input.checked);
    input.addEventListener('change', () => {
      checks[input.dataset.check] = input.checked;
      state.checks = checks;
      input.closest('li').classList.toggle('checked', input.checked);
      persist();
    });
  });

  /* ==================== In-Chapter Search ==================== */
  let searchIndex = null;
  function ensureSearchIndex() {
    if (searchIndex) return searchIndex;
    let sectionLabel = '本章导读';
    searchIndex = [];
    $$('#article h1,#article h2,#article h3,#article h4,#article summary,#article p,#article td,#article li').forEach(element => {
      if (/^H[12]$/.test(element.tagName)) sectionLabel = readableText(element);
      if (element.tagName === 'LI' && element.querySelector('p,li')) return;
      const text = readableText(element);
      if (!text || element.closest('figure')) return;
      searchIndex.push({ element, text, lower: text.toLowerCase(), section: sectionLabel });
    });
    return searchIndex;
  }

  let searchTimer;
  function search() {
    const query = $('#search-input').value.trim();
    const results = $('#search-results');
    results.replaceChildren();
    if (!query) { $('#search-status').textContent = '搜索正文、表格与折叠内容'; return; }
    const lower = query.toLowerCase();
    const hits = ensureSearchIndex().filter(item => item.lower.includes(lower));
    $('#search-status').textContent = hits.length ? `找到 ${hits.length} 处${hits.length > 40 ? '，显示前 40 处' : ''}` : '没有找到，试试更短的关键词';
    hits.slice(0, 40).forEach(item => {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'search-result';
      const section = document.createElement('small'); section.textContent = item.section; button.append(section);
      const start = Math.max(0, item.lower.indexOf(lower) - 28);
      const snippet = item.text.slice(start, start + 125);
      const at = snippet.toLowerCase().indexOf(lower);
      button.append(document.createTextNode((start ? '…' : '') + snippet.slice(0, at)));
      const mark = document.createElement('mark'); mark.textContent = snippet.slice(at, at + query.length); button.append(mark);
      button.append(document.createTextNode(snippet.slice(at + query.length) + (start + 125 < item.text.length ? '…' : '')));
      button.addEventListener('click', () => {
        closeDialog($('#search-dialog'));
        revealForTarget(item.element);
        item.element.scrollIntoView({ block: 'center', behavior: 'instant' });
        $$('.search-target').forEach(element => element.classList.remove('search-target'));
        item.element.classList.add('search-target');
        setTimeout(() => item.element.classList.remove('search-target'), 3500);
        updateProgress();
      });
      results.append(button);
    });
  }
  $('#search-input').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(search, 130); });
  $('#search-input').addEventListener('keydown', event => { if (event.key === 'Enter') { clearTimeout(searchTimer); search(); $('#search-results button')?.focus(); } });

  /* ==================== Image Lightbox Zoom ==================== */
  let fitWidth = 0;
  let scale = 1;
  const zoomImage = $('#zoom-image');
  const imageViewport = $('#image-viewport');
  function fitImage() {
    scale = 1;
    zoomImage.style.maxWidth = '100%'; zoomImage.style.maxHeight = '100%'; zoomImage.style.width = 'auto';
    fitWidth = Math.min(imageViewport.clientWidth, imageViewport.clientHeight * zoomImage.naturalWidth / zoomImage.naturalHeight, zoomImage.naturalWidth);
    imageViewport.scrollTop = 0; imageViewport.scrollLeft = 0;
    $('#image-minus').disabled = true;
  }
  function zoom(next) {
    const previous = scale;
    scale = Math.max(1, Math.min(4, next));
    if (scale === 1) { fitImage(); return; }
    zoomImage.style.maxWidth = 'none'; zoomImage.style.maxHeight = 'none'; zoomImage.style.width = `${fitWidth * scale}px`;
    imageViewport.scrollLeft = (imageViewport.scrollLeft + imageViewport.clientWidth / 2) * scale / previous - imageViewport.clientWidth / 2;
    $('#image-minus').disabled = false;
    $('#image-plus').disabled = scale >= 4;
  }
  $$('.image-button').forEach(button => button.addEventListener('click', () => {
    const image = button.querySelector('img');
    $('#image-title').textContent = image.alt || '本章插图';
    zoomImage.alt = image.alt;
    zoomImage.onload = fitImage;
    zoomImage.src = image.src;
    openDialog('image-dialog', button);
    $('#image-plus').disabled = false;
    requestAnimationFrame(fitImage);
  }));
  $('#image-plus').addEventListener('click', () => zoom(scale * 1.6));
  $('#image-minus').addEventListener('click', () => zoom(scale / 1.6));
  $('#image-fit').addEventListener('click', () => { fitImage(); $('#image-plus').disabled = false; });

  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (!$$('dialog[open]').length) openDialog('search-dialog');
    }
  });
})();
