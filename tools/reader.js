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
        kpView: globalPrefs.kpView || 'focus'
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

  /* ==================== Readable Text Helper ==================== */
  const readableText = element => {
    if (!element) return '';
    const clone = element.cloneNode(true);
    clone.querySelectorAll('.kp-actions').forEach(n => n.remove());
    clone.querySelectorAll('.math[data-tex]').forEach(node => node.replaceWith(' ' + (node.dataset.tex || '').trim() + ' '));
    return clone.textContent.replace(/\s+/g, ' ').trim();
  };

  /* ==================== Knowledge Point Slash / Hide / Weak Engine ==================== */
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
    const full = readableText(el);
    const strongTxt = readableText(first);
    if (!strongTxt) return false;
    const hasTag = /【[🔥⚡📌💤]/.test(full);
    const isNumbered = /^\d+\.\s*/.test(strongTxt);
    if (!hasTag && !isNumbered) return false;
    const clone = el.cloneNode(true);
    clone.firstElementChild?.remove();
    const rest = clone.textContent.replace(/【[^】]*】/g, '').trim();
    return rest.length <= 4;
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
  const ICON_EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/></svg>';

  const urlParams = new URLSearchParams(location.search);
  const articleChildren = article ? [...article.children] : [];
  const kps = [];
  const kpById = new Map();
  const kpByDomId = new Map();
  const childRanks = articleChildren.map(nodeRank);
  const seenKeyCounts = new Map();
  const tempExpanded = new Set();

  // Identify structural ancestors and markable knowledge points
  for (let i = 0; i < articleChildren.length; i++) {
    const rank = childRanks[i];
    if (!rank) continue;
    const el = articleChildren[i];
    const rawText = readableText(el);
    const title = cleanKpTitle(rawText);
    if (!title || SKIP_EXACT.has(title) || SKIP_RE.test(title)) continue;

    // Range extends until next node with rank > 0 && rank <= current rank
    let endIdx = articleChildren.length;
    for (let j = i + 1; j < articleChildren.length; j++) {
      if (childRanks[j] > 0 && childRanks[j] <= rank) {
        endIdx = j;
        break;
      }
    }
    // Trim trailing <hr> immediately before next peer/parent heading
    while (endIdx > i + 1 && articleChildren[endIdx - 1].tagName === 'HR') {
      endIdx--;
    }

    const baseHash = `${rank}:${fnv1a(title.toLowerCase())}`;
    const occ = (seenKeyCounts.get(baseHash) || 0) + 1;
    seenKeyCounts.set(baseHash, occ);
    const id = occ === 1 ? `kp-${baseHash}` : `kp-${baseHash}-${occ}`;
    const domId = el.id || `kp-anchor-${i}`;
    if (!el.id) el.id = domId;

    // Find enclosing ancestor heading elements (including structural headings for context)
    const ancestorNodes = [];
    let minRank = rank;
    for (let j = i - 1; j >= 0; j--) {
      const r = childRanks[j];
      if (r > 0 && r < minRank) {
        ancestorNodes.push(articleChildren[j]);
        minRank = r;
        if (r === 1) break;
      }
    }

    if (rank === 5) el.classList.add('kp-point-p');
    el.classList.add('kp-head');
    el.dataset.kpId = id;

    // Move existing child nodes into span.kp-heading-text cleanly (preserves MathJax SVGs)
    const textWrap = document.createElement('span');
    textWrap.className = 'kp-heading-text';
    while (el.firstChild) textWrap.append(el.firstChild);
    el.append(textWrap);

    const actions = document.createElement('span');
    actions.className = 'kp-actions';

    const btnPeek = document.createElement('button');
    btnPeek.type = 'button';
    btnPeek.className = 'kp-btn kp-btn-peek';
    btnPeek.hidden = true;
    btnPeek.innerHTML = `${ICON_EYE}<span>展开</span>`;

    const btnWeak = document.createElement('button');
    btnWeak.type = 'button';
    btnWeak.className = 'kp-btn kp-btn-weak';
    btnWeak.setAttribute('aria-pressed', 'false');
    btnWeak.title = '标记为不熟练，汇总到薄弱考点';
    btnWeak.innerHTML = `${ICON_FLAG}<span>不熟练</span>`;

    const btnSlash = document.createElement('button');
    btnSlash.type = 'button';
    btnSlash.className = 'kp-btn kp-btn-slash';
    btnSlash.setAttribute('aria-pressed', 'false');
    btnSlash.title = '熟练已掌握，斩除隐藏以聚焦重点';
    btnSlash.innerHTML = `${ICON_SLASH}<span>斩</span>`;

    actions.append(btnPeek, btnWeak, btnSlash);
    el.append(actions);

    const kp = {
      id,
      domId,
      rank,
      title: title.slice(0, 76),
      el,
      startIdx: i,
      endIdx,
      ancestorNodes,
      parentKp: null,
      btnPeek,
      btnWeak,
      btnSlash
    };
    kps.push(kp);
    kpById.set(id, kp);
    kpByDomId.set(domId, kp);
  }

  // Link parentKp relationships
  for (let i = 0; i < kps.length; i++) {
    for (let j = i - 1; j >= 0; j--) {
      if (kps[j].rank < kps[i].rank && kps[j].endIdx > kps[i].startIdx) {
        kps[i].parentKp = kps[j];
        break;
      }
    }
  }

  // Refresh stored titles & domIds for existing marks in case headings shifted slightly
  let migrated = false;
  for (const kp of kps) {
    const rec = state.kp[kp.id];
    if (rec && (rec.h !== kp.domId || rec.t !== kp.title)) {
      rec.h = kp.domId;
      rec.t = kp.title;
      migrated = true;
    }
  }
  if (migrated) persist();

  let kpView = urlParams.get('filter') === 'weak'
    ? 'weak'
    : (globalPrefs.kpView === 'all' ? 'all' : 'focus');

  // Build Focus Bar above #article & mini switchers in TOC sidebar/dialog
  let focusBar = null;
  let emptyBanner = null;
  let topbarKpBtn = null;
  const kpViewButtons = [];

  if (kps.length > 0 && article) {
    focusBar = document.createElement('section');
    focusBar.className = 'kp-focus-bar';
    focusBar.setAttribute('aria-label', '考点掌握筛选');
    focusBar.innerHTML = `
      <div class="kp-seg" role="group" aria-label="切换考点视图">
        <button type="button" data-kp-view="focus" aria-pressed="false">专注未斩</button>
        <button type="button" data-kp-view="all" aria-pressed="false">全部考点</button>
        <button type="button" data-kp-view="weak" aria-pressed="false">只看不熟练</button>
      </div>
      <div class="kp-bar-meta">
        <span id="kp-stat-text"></span>
        <button type="button" class="kp-reset-btn" id="kp-restore-all" hidden>恢复已斩</button>
      </div>
      <div class="kp-progress-track" aria-hidden="true"><div class="kp-progress-fill" id="kp-progress-fill"></div></div>
    `;
    article.parentElement.insertBefore(focusBar, article);

    emptyBanner = document.createElement('div');
    emptyBanner.className = 'kp-empty-banner';
    emptyBanner.hidden = true;
    article.parentElement.insertBefore(emptyBanner, article);

    // Mini view switch inside desktop sidebar & mobile TOC dialog
    const makeMiniSwitch = () => {
      const sw = document.createElement('div');
      sw.className = 'sidebar-kp-switch';
      sw.setAttribute('role', 'group');
      sw.setAttribute('aria-label', '快捷切换视图');
      sw.innerHTML = `
        <button type="button" data-kp-view="focus" aria-pressed="false">未斩</button>
        <button type="button" data-kp-view="all" aria-pressed="false">全部</button>
        <button type="button" data-kp-view="weak" aria-pressed="false">不熟练</button>
      `;
      return sw;
    };
    const sideHeading = $('.sidebar-heading');
    if (sideHeading) sideHeading.after(makeMiniSwitch());
    const tocDlgHeading = $('#toc-dialog .dialog-heading');
    if (tocDlgHeading) tocDlgHeading.after(makeMiniSwitch());

    // Compact live indicator in sticky topbar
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
      btn.addEventListener('click', () => {
        setKpView(btn.dataset.kpView, true);
      });
    });

    $('#kp-restore-all').addEventListener('click', () => {
      const prevSlashed = {};
      let count = 0;
      for (const kp of kps) {
        if (state.kp[kp.id]?.s === 'mastered') {
          prevSlashed[kp.id] = { ...state.kp[kp.id] };
          delete state.kp[kp.id];
          count++;
        }
      }
      if (!count) return;
      tempExpanded.clear();
      persist();
      reconcileKp();
      toast(`已恢复本章 ${count} 处已斩考点`, () => {
        Object.assign(state.kp, prevSlashed);
        persist();
        reconcileKp();
      });
    });
  }

  function getKpStatus(kp) {
    const rec = state.kp[kp.id];
    return rec && (rec.s === 'mastered' || rec.s === 'weak') ? rec.s : '';
  }

  function isCoveredByMasteredAncestor(kp) {
    let cur = kp.parentKp;
    while (cur) {
      if (getKpStatus(cur) === 'mastered' && !tempExpanded.has(cur.id)) return true;
      cur = cur.parentKp;
    }
    return false;
  }

  function setKpView(nextView, savePref) {
    kpView = ['focus', 'all', 'weak'].includes(nextView) ? nextView : 'focus';
    if (savePref && (kpView === 'focus' || kpView === 'all')) {
      globalPrefs.kpView = kpView;
      persistPrefs();
    }
    reconcileKp();
    updateProgress();
  }

  function toggleKpState(kp, targetState) {
    const prev = state.kp[kp.id] ? { ...state.kp[kp.id] } : null;
    const curStatus = prev?.s || '';
    if (curStatus === targetState) {
      delete state.kp[kp.id];
      tempExpanded.delete(kp.id);
    } else {
      state.kp[kp.id] = { s: targetState, t: kp.title, h: kp.domId, u: Date.now() };
      tempExpanded.delete(kp.id);
    }
    persist();
    reconcileKp();
    updateProgress();

    const nextStatus = getKpStatus(kp);
    const shortName = kp.title.length > 22 ? kp.title.slice(0, 22) + '…' : kp.title;
    const undoFn = () => {
      if (prev) state.kp[kp.id] = prev;
      else delete state.kp[kp.id];
      tempExpanded.delete(kp.id);
      persist();
      reconcileKp();
      updateProgress();
    };
    if (nextStatus === 'mastered') {
      const msg = curStatus === 'weak'
        ? `已攻克并斩除「${shortName}」`
        : kpView === 'focus'
          ? `已斩并隐藏「${shortName}」`
          : `已斩并折叠「${shortName}」`;
      toast(msg, undoFn);
    } else if (nextStatus === 'weak') {
      toast(`已标为不熟练「${shortName}」，同步至薄弱清单`, undoFn);
    } else {
      toast(curStatus === 'mastered' ? `已恢复显示「${shortName}」` : `已取消不熟练「${shortName}」`, undoFn);
    }
  }

  for (const kp of kps) {
    kp.btnWeak.addEventListener('click', e => {
      e.stopPropagation();
      toggleKpState(kp, 'weak');
    });
    kp.btnSlash.addEventListener('click', e => {
      e.stopPropagation();
      toggleKpState(kp, 'mastered');
    });
    kp.btnPeek.addEventListener('click', e => {
      e.stopPropagation();
      if (tempExpanded.has(kp.id)) tempExpanded.delete(kp.id);
      else tempExpanded.add(kp.id);
      reconcileKp();
      updateProgress();
    });
  }

  function reconcileKp() {
    if (!kps.length) return;

    // 1. Reset classes on all direct children of #article
    const n = articleChildren.length;
    const hiddenMask = new Uint8Array(n);
    const weakBodyMask = new Uint8Array(n);

    for (let i = 0; i < n; i++) {
      articleChildren[i].classList.remove('kp-hidden', 'kp-body-weak', 'kp-context-ancestor');
    }

    let directSlashed = 0;
    let directWeak = 0;
    let coveredCount = 0;

    for (const kp of kps) {
      const st = getKpStatus(kp);
      const isMastered = st === 'mastered';
      const isWeak = st === 'weak';
      const isExpanded = tempExpanded.has(kp.id);

      if (isMastered) directSlashed++;
      if (isWeak) directWeak++;
      if (isMastered || isCoveredByMasteredAncestor(kp)) coveredCount++;

      // Sync button visual states
      kp.el.classList.remove('kp-collapsed-bar', 'kp-temp-expanded');
      if (st) kp.el.dataset.kpState = st;
      else delete kp.el.dataset.kpState;

      kp.btnWeak.setAttribute('aria-pressed', String(isWeak));
      kp.btnSlash.setAttribute('aria-pressed', String(isMastered));
      kp.btnSlash.querySelector('span').textContent = isMastered ? '恢复' : '斩';
      kp.btnSlash.title = isMastered ? '取消已斩，恢复正常显示' : '熟练已掌握，斩除隐藏以聚焦重点';

      if (isMastered) {
        kp.btnPeek.hidden = false;
        kp.btnPeek.querySelector('span').textContent = isExpanded ? '收起' : '展开';
        kp.btnWeak.hidden = !isExpanded;
        if (isExpanded) kp.el.classList.add('kp-temp-expanded');
        else kp.el.classList.add('kp-collapsed-bar');
      } else {
        kp.btnPeek.hidden = true;
        kp.btnWeak.hidden = false;
      }

      if (isWeak) {
        for (let idx = kp.startIdx + 1; idx < kp.endIdx; idx++) {
          weakBodyMask[idx] = 1;
        }
      }
    }

    if (kpView === 'weak') {
      hiddenMask.fill(1);
      const shownAncestors = new Set();
      const weakKps = kps.filter(kp => getKpStatus(kp) === 'weak');
      for (const kp of weakKps) {
        hiddenMask[kp.startIdx] = 0;
        for (let idx = kp.startIdx + 1; idx < kp.endIdx; idx++) {
          hiddenMask[idx] = 0;
        }
        for (const anc of kp.ancestorNodes) {
          const ancIdx = articleChildren.indexOf(anc);
          if (ancIdx >= 0 && hiddenMask[ancIdx] === 1) {
            hiddenMask[ancIdx] = 0;
            shownAncestors.add(anc);
          }
        }
      }
      // Hide any explicitly mastered sub-points inside a weak parent
      for (const kp of kps) {
        if (getKpStatus(kp) === 'mastered' && !tempExpanded.has(kp.id)) {
          hiddenMask[kp.startIdx] = 1;
          for (let idx = kp.startIdx + 1; idx < kp.endIdx; idx++) hiddenMask[idx] = 1;
        }
      }
      for (const anc of shownAncestors) {
        const ancKp = anc.dataset.kpId ? kpById.get(anc.dataset.kpId) : null;
        if (!ancKp || getKpStatus(ancKp) !== 'weak') {
          anc.classList.add('kp-context-ancestor');
        }
      }
    } else {
      // 'focus' or 'all'
      for (const kp of kps) {
        if (getKpStatus(kp) === 'mastered' && !tempExpanded.has(kp.id)) {
          if (kpView === 'focus') hiddenMask[kp.startIdx] = 1;
          for (let idx = kp.startIdx + 1; idx < kp.endIdx; idx++) {
            hiddenMask[idx] = 1;
          }
        }
      }
      // Clean orphan <hr> immediately preceding a hidden heading or trailing consecutively
      let prevVisibleWasHr = true;
      for (let i = 0; i < n; i++) {
        if (hiddenMask[i]) continue;
        if (articleChildren[i].tagName === 'HR') {
          if (prevVisibleWasHr) hiddenMask[i] = 1;
          else prevVisibleWasHr = true;
        } else {
          prevVisibleWasHr = false;
        }
      }
    }

    for (let i = 0; i < n; i++) {
      if (hiddenMask[i]) articleChildren[i].classList.add('kp-hidden');
      else if (weakBodyMask[i]) articleChildren[i].classList.add('kp-body-weak');
    }

    // 2. Sync Focus Bar & Topbar Stats
    kpViewButtons.forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.kpView === kpView));
      if (btn.dataset.kpView === 'weak') {
        const isMini = btn.closest('.sidebar-kp-switch');
        btn.textContent = directWeak > 0
          ? (isMini ? `弱 ${directWeak}` : `只看不熟练 (${directWeak})`)
          : (isMini ? '不熟练' : '只看不熟练');
      }
    });

    const pct = Math.round((coveredCount / kps.length) * 100);
    const statEl = $('#kp-stat-text');
    if (statEl) {
      const remaining = Math.max(0, kps.length - coveredCount);
      statEl.innerHTML = `<span class="kp-stat-mastered">已斩 ${directSlashed}</span> · <span class="kp-stat-weak">不熟练 ${directWeak}</span> · 剩余 ${remaining}/${kps.length}`;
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
      const kp = kpByDomId.get(id);
      if (!kp) return;
      const st = getKpStatus(kp);
      a.classList.toggle('toc-is-weak', st === 'weak');
      a.classList.toggle('toc-is-slashed', st === 'mastered' || isCoveredByMasteredAncestor(kp));
    });

    // 4. Empty states
    if (emptyBanner) {
      if (kpView === 'weak' && directWeak === 0) {
        emptyBanner.hidden = false;
        emptyBanner.innerHTML = `<h3>本章暂无「不熟练」标记</h3><p>阅读考点时点击右侧「不熟练」按钮，即可将掌握薄弱的考点归集到这里并同步到首页薄弱清单。</p><button type="button" id="kp-back-focus">返回专注视图</button>`;
        $('#kp-back-focus')?.addEventListener('click', () => setKpView('focus', false));
      } else if (kpView === 'focus' && coveredCount >= kps.length && kps.length > 0) {
        emptyBanner.hidden = false;
        emptyBanner.innerHTML = `<h3>本章全部考点已斩完</h3><p>你已经标记掌握了本章全部 ${kps.length} 个考点。随时可以切回全部视图复看或恢复。</p><button type="button" id="kp-show-all">查看全部已斩</button>`;
        $('#kp-show-all')?.addEventListener('click', () => setKpView('all', false));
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
    // Find direct child of #article containing element
    let direct = element;
    while (direct && direct.parentElement !== article) {
      direct = direct.parentElement;
    }
    if (!direct) return;
    const idx = articleChildren.indexOf(direct);
    if (idx === -1) return;

    let changed = false;
    for (const kp of kps) {
      if (idx >= kp.startIdx && idx < kp.endIdx && getKpStatus(kp) === 'mastered' && !tempExpanded.has(kp.id)) {
        tempExpanded.add(kp.id);
        changed = true;
      }
    }
    if (direct.classList.contains('kp-hidden')) {
      if (kpView === 'weak') {
        kpView = 'all';
        changed = true;
      } else if (kpView === 'focus') {
        changed = true;
      }
    }
    if (changed) reconcileKp();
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
    if (!event.target.closest('a,button,summary,input,label,.image-button')) showDock();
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
      requestAnimationFrame(() => { hashTarget.scrollIntoView({ behavior: 'instant', block: 'start' }); updateProgress(); });
    }
  }
  updateProgress();

  if (mmFrom) {
    const resumeBtn = $('#resume');
    if (resumeBtn) resumeBtn.hidden = true;
    if (hashTarget) {
      hashTarget.classList.add('mindmap-arrival');
      setTimeout(() => hashTarget.classList.remove('mindmap-arrival'), 3800);
    }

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
