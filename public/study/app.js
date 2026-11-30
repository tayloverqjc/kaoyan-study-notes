'use strict';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

const PREFS_KEY = 'personal-notes-reader-prefs';
const SIDEBAR_KEY = 'personal-notes-sidebar-collapsed';
const ALL_THEMES = ['paper', 'focus', 'mono', 'glass', 'momo', 'light', 'dark'];
const DAY_THEMES = ['paper', 'focus', 'mono', 'glass', 'momo', 'light'];
const WALLPAPERS = ['lake', 'coast', 'forest'];
const WP_NAMES = { lake: '雪山暮色', coast: '橘海落日', forest: '松林晨雾' };
const THEME_COLORS = {
  paper: '#f6f7f9',
  focus: '#f4f1ea',
  mono: '#ffffff',
  glass: '#0d141e',
  momo: '#f0f6f5',
  light: '#ffffff',
  dark: '#0e1520'
};

const SUBJECT_SHORT = {
  os: '操作系统',
  network: '计算机网络',
  architecture: '组成原理',
  ds: '数据结构',
  math: '高等数学',
  linear: '线性代数'
};

const TRACK_408 = ['os', 'network', 'architecture', 'ds'];
const TRACK_MATH = ['math', 'linear'];

const MINDMAP_LIMITS = { os: 5, network: 6, architecture: 7 };
const MINDMAP_KEYWORDS = {
  os: {
    1: '思维导图 并发 共享 中断 异常 系统调用 特权指令 微内核',
    2: '思维导图 PCB 状态转换 调度算法 周转时间 PV 信号量 死锁 银行家',
    3: '思维导图 分页 多级页表 TLB 虚拟内存 LRU CLOCK 抖动 工作集',
    4: '思维导图 FCB inode 索引节点 硬链接 软链接 混合索引 位示图 VFS',
    5: '思维导图 DMA 通道 缓冲区 SPOOLing 磁盘调度 SCAN SSD'
  },
  network: {
    1: '思维导图 电路 报文 分组 流水线 OSI TCP/IP',
    2: '思维导图 奈氏 香农 曼彻斯特 QAM 集线器',
    3: '思维导图 海明码 CRC GBN SR CSMA CD CA VLAN 交换机',
    4: '思维导图 IPv4 子网 CIDR NAT ARP DHCP ICMP IPv6 RIP OSPF BGP',
    5: '思维导图 UDP 伪首部 TCP 握手 挥手 TIME_WAIT 慢开始 快重传',
    6: '思维导图 DNS 递归 迭代 FTP SMTP POP3 HTTP Cookie'
  },
  architecture: {
    1: '思维导图 冯诺依曼 存储程序 CPI MIPS 主频 吞吐量',
    2: '思维导图 补码 移码 IEEE754 浮点数 溢出 标志位 大小端 ALU',
    3: '思维导图 SRAM DRAM 刷新 多体交叉 Cache 组相联 写回 写直达 TLB 虚存',
    4: '思维导图 扩展操作码 寻址方式 变址 相对寻址 CISC RISC x86 汇编 栈帧',
    5: '思维导图 数据通路 微程序 控制器 流水线 结构冒险 数据冒险 控制冒险 多核',
    6: '思维导图 总线宽度 总线带宽 突发传送 同步 异步 半同步 分离式',
    7: '思维导图 统一编址 独立编址 程序查询 中断 屏蔽字 多重中断 DMA 周期挪用'
  }
};

let catalog = [];
let chapterMap = new Map();
let noteIndex = null;
let noteIndexLoading = false;
let currentFilter = 'all';
let currentQuery = '';
let weakSubjectFilter = 'all';
let slashedSubjectFilter = 'all';
let pendingImport = null;
let undoAction = null;

function dateStamp() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function showToast(text, onUndo) {
  const el = $('#toast');
  el.replaceChildren();
  el.append(document.createTextNode(text));
  if (typeof onUndo === 'function') {
    undoAction = onUndo;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-undo';
    btn.textContent = '撤销';
    btn.addEventListener('click', () => {
      const fn = undoAction;
      undoAction = null;
      el.hidden = true;
      if (fn) fn();
    });
    el.append(btn);
  } else {
    undoAction = null;
  }
  el.hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    el.hidden = true;
    undoAction = null;
  }, onUndo ? 4200 : 2800);
}

function readPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    return p && typeof p === 'object' && !Array.isArray(p) ? p : {};
  } catch {
    return {};
  }
}

function writePrefs(next) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {}
}

function currentTheme() {
  const p = readPrefs();
  return ALL_THEMES.includes(p.theme) ? p.theme : 'paper';
}

function currentWallpaper() {
  const p = readPrefs();
  return WALLPAPERS.includes(p.wallpaper) ? p.wallpaper : 'lake';
}

function currentKpDefault() {
  const p = readPrefs();
  return p.kpView === 'hide' ? 'hide' : 'dim';
}

function applyTheme() {
  const t = currentTheme();
  const w = currentWallpaper();
  const kpDef = currentKpDefault();
  document.documentElement.dataset.theme = t;
  document.documentElement.dataset.wallpaper = w;
  const mc = $('meta[name="theme-color"]');
  if (mc) mc.content = THEME_COLORS[t] || '#f6f7f9';
  const themeBtn = $('#theme-button');
  if (themeBtn) {
    themeBtn.setAttribute('aria-label', t === 'dark' ? '切换为日间模式' : '切换为夜读模式');
  }
  $$('[data-app-theme]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.appTheme === t)));
  $$('[data-app-wallpaper]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.appWallpaper === w)));
  $$('[data-kp-default]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kpDefault === kpDef)));
}

function setAppTheme(theme) {
  if (!ALL_THEMES.includes(theme)) theme = 'paper';
  const p = readPrefs();
  p.theme = theme;
  if (theme !== 'dark') p.dayTheme = theme;
  writePrefs(p);
  applyTheme();
}

function setAppWallpaper(wp) {
  if (!WALLPAPERS.includes(wp)) wp = 'lake';
  const p = readPrefs();
  p.wallpaper = wp;
  writePrefs(p);
  applyTheme();
  showToast('已切换壁纸：' + (WP_NAMES[wp] || wp));
}

function setKpDefault(view) {
  const p = readPrefs();
  p.kpView = view === 'hide' ? 'hide' : 'dim';
  writePrefs(p);
  applyTheme();
  showToast(p.kpView === 'dim' ? '阅读页默认以淡化字迹展示已斩条目' : '阅读页默认隐藏已斩条目');
}

function storageKeyForUrl(url) {
  const m = String(url || '').match(/^(chapter|network|architecture|ds|math|linear)-(\d+)\.html$/);
  if (!m) return '';
  return m[1] === 'chapter' ? `os-reader-v1-ch${m[2]}` : `notes-${m[1]}-ch${m[2]}`;
}

function readChapterState(url) {
  const key = storageKeyForUrl(url);
  if (!key) return {};
  try {
    const raw = JSON.parse(localStorage.getItem(key) || 'null');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

function writeChapterState(url, nextState) {
  const key = storageKeyForUrl(url);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(nextState));
  } catch {
    showToast('本机浏览器限制存储，建议导出 JSON 备份');
  }
}

function chapterSummary(url) {
  const st = readChapterState(url);
  const ratio = st?.position?.ratio;
  const pct = Number.isFinite(ratio) && ratio > 0.01 ? Math.min(100, Math.round(ratio * 100)) : null;
  const kp = st?.kp && typeof st.kp === 'object' ? st.kp : {};
  let weak = 0;
  let slashed = 0;
  for (const item of Object.values(kp)) {
    if (item && item.s === 'weak') weak++;
    else if (item && item.s === 'mastered') slashed++;
  }
  const lastVisit = Number.isFinite(st.lastVisit) ? st.lastVisit : 0;
  return { pct, weak, slashed, lastVisit };
}

function collectAllMarkedPoints() {
  const weakList = [];
  const slashedList = [];
  let visitedChapters = 0;
  let latestChapter = null;

  for (const subj of catalog) {
    for (const ch of subj.chapters) {
      const st = readChapterState(ch.url);
      const ratio = st?.position?.ratio;
      if (Number.isFinite(ratio) && ratio > 0.01) visitedChapters++;
      const lv = Number.isFinite(st.lastVisit) ? st.lastVisit : 0;
      if (lv > 0 && (!latestChapter || lv > latestChapter.lastVisit)) {
        latestChapter = { subjectKey: subj.key, subjectTitle: subj.title, chapter: ch, lastVisit: lv };
      }
      const kp = st?.kp && typeof st.kp === 'object' ? st.kp : {};
      for (const [kpId, entry] of Object.entries(kp)) {
        if (!entry || (entry.s !== 'weak' && entry.s !== 'mastered')) continue;
        const record = {
          kpId,
          title: entry.t || '未命名考点',
          domId: entry.h || '',
          updatedAt: Number.isFinite(entry.u) ? entry.u : 0,
          subjectKey: subj.key,
          subjectTitle: subj.title,
          chapterNum: ch.number,
          chapterTitle: ch.title,
          chapterUrl: ch.url
        };
        if (entry.s === 'weak') weakList.push(record);
        else slashedList.push(record);
      }
    }
  }

  weakList.sort((a, b) => b.updatedAt - a.updatedAt);
  slashedList.sort((a, b) => b.updatedAt - a.updatedAt);
  return { weakList, slashedList, visitedChapters, latestChapter };
}

function updateNavCounters(stats) {
  const wCount = stats.weakList.length;
  const sCount = stats.slashedList.length;
  const nw = $('#nav-weak-count');
  const ns = $('#nav-slashed-count');
  const mw = $('#mobile-weak-count');
  const ms = $('#mobile-slashed-count');
  if (nw) { nw.textContent = String(wCount); nw.hidden = wCount === 0; }
  if (ns) { ns.textContent = String(sCount); ns.hidden = sCount === 0; }
  if (mw) { mw.textContent = String(wCount); mw.hidden = wCount === 0; }
  if (ms) { ms.textContent = String(sCount); ms.hidden = sCount === 0; }
}

function activeView() {
  const hash = location.hash.replace(/^#/, '');
  if (hash === 'weak') return 'weak';
  if (hash === 'slashed') return 'slashed';
  return 'shelf';
}

function mindmapUrlFor(subjKey, chapterNum) {
  const limit = MINDMAP_LIMITS[subjKey];
  if (limit && chapterNum >= 1 && chapterNum <= limit) {
    return `${subjKey}-ch${chapterNum}-mindmap.html`;
  }
  return '';
}

function wpQuickBar() {
  const w = currentWallpaper();
  return `<div class="wp-quick-bar" role="group" aria-label="快捷切换壁纸">${[
    ['lake', '雪山'],
    ['coast', '落日'],
    ['forest', '松雾']
  ].map(([k, l]) => `<button type="button" data-app-wallpaper="${k}" aria-pressed="${w === k}">${l}</button>`).join('')}</div>`;
}

function loadNoteIndex() {
  if (noteIndex || noteIndexLoading) return;
  noteIndexLoading = true;
  fetch('study/notes-index.json?v=2')
    .then(r => (r.ok ? r.json() : []))
    .then(d => { noteIndex = Array.isArray(d) ? d : []; })
    .catch(() => { noteIndex = []; })
    .finally(() => {
      noteIndexLoading = false;
      const hitsEl = $('#note-search-hits');
      if (hitsEl) hitsEl.innerHTML = renderSearchHits();
    });
}

function renderSearchHits() {
  const q = currentQuery.trim();
  if (!q) return '';
  if (!noteIndex) {
    loadNoteIndex();
    return '<p class="loading-note">正在检索全库正文与公式…</p>';
  }
  const lower = q.toLowerCase();
  const hits = [];
  let overflow = false;
  for (const ch of noteIndex) {
    if (currentFilter !== 'all' && ch.key !== currentFilter) continue;
    for (const sec of ch.sections || []) {
      const hLow = sec.heading.toLowerCase();
      const tLow = sec.text.toLowerCase();
      const hHit = hLow.includes(lower);
      const idx = tLow.indexOf(lower);
      if (idx === -1 && !hHit) continue;
      const start = idx >= 0 ? Math.max(0, idx - 26) : 0;
      const snippet = sec.text.slice(start, start + 110);
      const at = idx >= 0 ? idx - start : -1;
      hits.push({
        hHit,
        subject: ch.subject,
        title: ch.title,
        url: ch.url,
        id: sec.id,
        heading: sec.heading,
        snippet,
        start,
        at,
        len: q.length,
        more: start + 110 < sec.text.length
      });
    }
  }
  hits.sort((a, b) => Number(b.hHit) - Number(a.hHit));
  if (hits.length > 30) {
    overflow = true;
    hits.length = 30;
  }
  if (!hits.length) return '';
  return `<section class="hits-section">
    <div class="track-head">
      <h2>正文与公式命中</h2>
      <span class="track-meta">${hits.length}${overflow ? '+' : ''} 处结果</span>
    </div>
    <div class="hits-list">${hits.map(h => {
      const body = h.at >= 0
        ? `${h.start ? '…' : ''}${esc(h.snippet.slice(0, h.at))}<mark>${esc(h.snippet.slice(h.at, h.at + h.len))}</mark>${esc(h.snippet.slice(h.at + h.len))}${h.more ? '…' : ''}`
        : esc(h.snippet);
      return `<a class="hit-item" href="${esc(h.url)}#${esc(h.id)}">
        <span class="hit-body">
          <span class="hit-meta">${esc(h.subject)} · ${esc(h.title)}</span>
          <span class="hit-heading">${esc(h.heading)}</span>
          <span class="hit-snippet">${body}</span>
        </span>
        <span class="hit-arrow" aria-hidden="true">↗</span>
      </a>`;
    }).join('')}</div>
  </section>`;
}

function chapterMatchesQuery(subj, ch, qLower) {
  if (!qLower) return true;
  const mmKw = (MINDMAP_KEYWORDS[subj.key] && MINDMAP_KEYWORDS[subj.key][ch.number]) || '';
  const hay = `${subj.title} ${SUBJECT_SHORT[subj.key] || ''} ${ch.title} ${mmKw}`.toLowerCase();
  return hay.includes(qLower);
}

function renderChapterRow(subj, ch) {
  const sum = chapterSummary(ch.url);
  const mmUrl = mindmapUrlFor(subj.key, ch.number);
  const metaParts = [];
  if (ch.images > 0) metaParts.push(`<span>${ch.images} 图</span>`);
  if (ch.tables > 0) metaParts.push(`<span>${ch.tables} 表</span>`);
  if (!metaParts.length) metaParts.push('<span>公式与正文</span>');
  if (sum.pct !== null) {
    metaParts.push(`<span class="stat-pct">${sum.pct >= 98 ? '已读完' : `已读 ${sum.pct}%`}</span>`);
  }
  if (sum.weak > 0) {
    metaParts.push(`<span class="stat-weak">不熟练 ${sum.weak}</span>`);
  }
  if (sum.slashed > 0) {
    metaParts.push(`<span class="stat-slashed">已斩 ${sum.slashed}</span>`);
  }

  return `<div class="chapter-row">
    <span class="ch-num">${String(ch.number).padStart(2, '0')}</span>
    <a class="ch-link" href="${esc(ch.url)}">
      <span class="ch-title">${esc(ch.title)}</span>
      <span class="ch-meta">${metaParts.join('')}</span>
    </a>
    ${mmUrl ? `<a class="ch-mm-link" href="${esc(mmUrl)}" title="打开本章思维导图白板">导图 ↗</a>` : ''}
  </div>`;
}

function renderSubjectSheet(subj, chapters, twoCol) {
  let weakSum = 0;
  let slashedSum = 0;
  for (const ch of subj.chapters) {
    const s = chapterSummary(ch.url);
    weakSum += s.weak;
    slashedSum += s.slashed;
  }
  const unit = subj.key === 'math' ? '讲' : subj.key === 'linear' ? '讲' : '章';
  const countBits = [`${subj.chapters.length} ${unit}`];
  if (MINDMAP_LIMITS[subj.key]) countBits.push(`${MINDMAP_LIMITS[subj.key]} 导图`);
  if (weakSum > 0) countBits.push(`不熟练 ${weakSum}`);
  if (slashedSum > 0) countBits.push(`已斩 ${slashedSum}`);

  return `<section class="subject-sheet">
    <div class="subject-sheet-head">
      <h3>${esc(subj.title)}</h3>
      <span class="subject-sheet-stat">${countBits.join(' · ')}</span>
    </div>
    <div class="chapter-list${twoCol ? ' two-col' : ''}">
      ${chapters.map(ch => renderChapterRow(subj, ch)).join('')}
    </div>
  </section>`;
}

function renderShelfGrid() {
  const qLower = currentQuery.trim().toLowerCase();
  const byKey = new Map(catalog.map(s => [s.key, s]));

  if (currentFilter !== 'all') {
    const subj = byKey.get(currentFilter);
    if (!subj) return '';
    const matched = subj.chapters.filter(ch => chapterMatchesQuery(subj, ch, qLower));
    if (!matched.length) {
      return currentQuery.trim() ? '' : '<div class="empty-state"><h2>没有匹配的章节</h2><p>换一个关键词试试看。</p></div>';
    }
    return `<div class="subject-single">${renderSubjectSheet(subj, matched, matched.length >= 6)}</div>`;
  }

  const parts = [];
  const csSheets = [];
  let csChTotal = 0;
  for (const k of TRACK_408) {
    const subj = byKey.get(k);
    if (!subj) continue;
    csChTotal += subj.chapters.length;
    const matched = subj.chapters.filter(ch => chapterMatchesQuery(subj, ch, qLower));
    if (matched.length) csSheets.push(renderSubjectSheet(subj, matched, false));
  }
  if (csSheets.length) {
    parts.push(`<section class="track-section" aria-label="408 计算机专业课">
      <div class="track-head">
        <h2>408 计算机专业课</h2>
        <span class="track-meta">4 科 · ${csChTotal} 章 · 18 幅导图</span>
      </div>
      <div class="subject-grid-408">${csSheets.join('')}</div>
    </section>`);
  }

  const mathSheets = [];
  let mathChTotal = 0;
  for (const k of TRACK_MATH) {
    const subj = byKey.get(k);
    if (!subj) continue;
    mathChTotal += subj.chapters.length;
    const matched = subj.chapters.filter(ch => chapterMatchesQuery(subj, ch, qLower));
    if (matched.length) mathSheets.push(renderSubjectSheet(subj, matched, matched.length >= 4));
  }
  if (mathSheets.length) {
    parts.push(`<section class="track-section" aria-label="考研数学二强化">
      <div class="track-head">
        <h2>考研数学二强化</h2>
        <span class="track-meta">高数与线代 · ${mathChTotal} 讲</span>
      </div>
      <div class="subject-stack-math">${mathSheets.join('')}</div>
    </section>`);
  }

  if (!parts.length && !qLower) {
    return '<div class="empty-state"><h2>没有找到笔记目录</h2><p>请刷新页面重试。</p></div>';
  }
  return parts.join('');
}

function renderShelfView(stats) {
  let ctaHtml = '';
  if (stats.latestChapter) {
    const { subjectKey, chapter } = stats.latestChapter;
    const label = `${SUBJECT_SHORT[subjectKey] || ''} · ${chapter.title}`;
    ctaHtml = `<a class="head-cta" href="${esc(chapter.url)}">继续上次阅读：${esc(label.slice(0, 18))}${label.length > 18 ? '…' : ''} ↗</a>`;
  } else if (stats.weakList.length > 0) {
    ctaHtml = `<a class="head-cta" href="#weak">集中攻克 ${stats.weakList.length} 个薄弱考点 →</a>`;
  }

  const tabs = [
    ['all', '全部'],
    ['os', '操作系统'],
    ['network', '计算机网络'],
    ['architecture', '组成原理'],
    ['ds', '数据结构'],
    ['math', '高等数学'],
    ['linear', '线性代数']
  ];

  const leadBits = ['408 四科与数学二强化全章节及思维导图，支持按条淡化已斩考点与标记不熟练。'];
  if (stats.slashedList.length || stats.weakList.length) {
    leadBits.push(`当前累计已斩 ${stats.slashedList.length} 处、标记不熟练 ${stats.weakList.length} 处。`);
  }

  return `${wpQuickBar()}
  <header class="page-head">
    <div class="page-head-copy">
      <h1>数学二与 408 复盘手册</h1>
      <p class="page-lead">${esc(leadBits.join(''))}</p>
    </div>
    ${ctaHtml}
  </header>

  <div class="control-bar">
    <div class="seg-control" role="group" aria-label="按科目筛选">
      ${tabs.map(([k, l]) => `<button type="button" data-note-filter="${k}" aria-pressed="${currentFilter === k}">${l}</button>`).join('')}
    </div>
    <div class="search-wrap">
      <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7"/>
        <path d="m16.5 16.5 4.5 4.5"/>
      </svg>
      <input class="search-input" id="note-search" type="search" aria-label="搜索章节、考点或公式" placeholder="搜章节、考点、公式…" value="${esc(currentQuery)}">
      <span class="search-kbd" aria-hidden="true">/</span>
    </div>
  </div>

  <div id="note-grid">${renderShelfGrid()}</div>
  <div id="note-search-hits">${renderSearchHits()}</div>`;
}

function renderGroupedPointsView(mode, items, subjectFilter) {
  const isWeak = mode === 'weak';
  const filtered = subjectFilter === 'all' ? items : items.filter(x => x.subjectKey === subjectFilter);
  const grouped = new Map();
  for (const item of filtered) {
    const gKey = `${item.subjectKey}::${item.chapterUrl}`;
    if (!grouped.has(gKey)) {
      grouped.set(gKey, {
        subjectTitle: item.subjectTitle,
        chapterTitle: item.chapterTitle,
        chapterUrl: item.chapterUrl,
        chapterNum: item.chapterNum,
        items: []
      });
    }
    grouped.get(gKey).items.push(item);
  }

  const tabs = [
    ['all', `全部 (${items.length})`],
    ...catalog
      .map(s => {
        const count = items.filter(x => x.subjectKey === s.key).length;
        return count > 0 ? [s.key, `${SUBJECT_SHORT[s.key] || s.title} (${count})`] : null;
      })
      .filter(Boolean)
  ];

  const listHtml = grouped.size
    ? `<div class="kp-group-list">${[...grouped.values()].map(g => `
        <section class="kp-group-sheet">
          <div class="kp-group-head">
            <div class="kp-group-title">
              <strong>${esc(g.chapterTitle)}</strong>
              <span>${esc(g.subjectTitle)} · ${g.items.length} 项</span>
            </div>
            <a class="kp-group-link" href="${esc(g.chapterUrl)}${isWeak ? '?filter=weak' : ''}">${isWeak ? '只看本章薄弱 ↗' : '打开本章 ↗'}</a>
          </div>
          <div>${g.items.map(it => {
            const targetHref = it.domId ? `${it.chapterUrl}#${encodeURIComponent(it.domId)}` : it.chapterUrl;
            return `<div class="kp-item-row">
              <a class="kp-item-link" href="${esc(targetHref)}">
                <span class="kp-item-dot ${isWeak ? 'is-weak' : 'is-slashed'}" aria-hidden="true"></span>
                <span class="kp-item-title">${esc(it.title)}</span>
              </a>
              <div class="kp-item-actions">
                ${isWeak
                  ? `<button type="button" class="kp-act-btn is-slash" data-kp-op="slash" data-ch-url="${esc(it.chapterUrl)}" data-kp-id="${esc(it.kpId)}">已攻克 · 斩</button>
                     <button type="button" class="kp-act-btn" data-kp-op="clear" data-ch-url="${esc(it.chapterUrl)}" data-kp-id="${esc(it.kpId)}">移出</button>`
                  : `<button type="button" class="kp-act-btn is-restore" data-kp-op="clear" data-ch-url="${esc(it.chapterUrl)}" data-kp-id="${esc(it.kpId)}">恢复显示</button>`
                }
              </div>
            </div>`;
          }).join('')}</div>
        </section>
      `).join('')}</div>`
    : `<div class="empty-state">
        <h2>${isWeak ? '当前没有不熟练的考点' : '还没有已斩的考点'}</h2>
        <p>${isWeak
          ? '阅读任意 408 或数学二章节时，点击考点右侧的「不熟练」按钮，它就会自动汇集到这里供你考前集中突破。'
          : '阅读章节时，对已经稳握的考点点击「斩」即可隐藏折叠，让你把注意力全部留在核心盲区。'}</p>
        <a class="btn-primary" href="#shelf">回到笔记书架</a>
      </div>`;

  return `${wpQuickBar()}
  <header class="page-head">
    <div class="page-head-copy">
      <h1>${isWeak ? '薄弱考点清单' : '已斩知识点归档'}</h1>
      <p class="page-lead">${isWeak
        ? '跨 408 与数学二全库汇总你标记为「不熟练」的考点，点击条目直达原笔记对应段落。'
        : '所有你标记为熟练并斩除隐藏的考点都收敛于此，随时可恢复显示或回看。'}</p>
    </div>
    ${items.length ? `<a class="head-cta" href="#shelf">返回书架继续复盘</a>` : ''}
  </header>

  ${items.length ? `<div class="control-bar">
    <div class="seg-control" role="group" aria-label="按科目筛选">
      ${tabs.map(([k, l]) => `<button type="button" data-sub-filter="${k}" data-sub-mode="${mode}" aria-pressed="${subjectFilter === k}">${l}</button>`).join('')}
    </div>
  </div>` : ''}

  ${listHtml}`;
}

function updateKpRecord(chUrl, kpId, nextState) {
  const st = readChapterState(chUrl);
  if (!st.kp || typeof st.kp !== 'object') return;
  const prev = st.kp[kpId] ? { ...st.kp[kpId] } : null;
  if (!prev) return;
  if (nextState === 'clear') {
    delete st.kp[kpId];
  } else {
    st.kp[kpId] = { ...prev, s: nextState, u: Date.now() };
  }
  writeChapterState(chUrl, st);
  render();
  const msg = nextState === 'mastered'
    ? `已斩「${prev.t}」，移入已斩归档`
    : prev.s === 'mastered'
      ? `已恢复「${prev.t}」显示`
      : `已将「${prev.t}」移出薄弱清单`;
  showToast(msg, () => {
    const cur = readChapterState(chUrl);
    if (!cur.kp || typeof cur.kp !== 'object') cur.kp = {};
    cur.kp[kpId] = prev;
    writeChapterState(chUrl, cur);
    render();
  });
}

function render() {
  const view = activeView();
  const stats = collectAllMarkedPoints();
  updateNavCounters(stats);

  $$('[data-nav]').forEach(a => {
    const isAct = a.dataset.nav === view;
    a.classList.toggle('active', isAct);
    if (isAct) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });

  const container = $('#view');
  if (view === 'weak') {
    container.innerHTML = renderGroupedPointsView('weak', stats.weakList, weakSubjectFilter);
    document.title = '薄弱考点 · 复习手册';
  } else if (view === 'slashed') {
    container.innerHTML = renderGroupedPointsView('slashed', stats.slashedList, slashedSubjectFilter);
    document.title = '已斩归档 · 复习手册';
  } else {
    container.innerHTML = renderShelfView(stats);
    document.title = '复习手册 · 408 与数学二';
  }
  applyTheme();
}

function buildBackupPayload() {
  const chapters = {};
  const mindmaps = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (/^(?:os-reader-v1-ch|notes-(?:network|architecture|ds|math|linear)-ch)\d+$/.test(k)) {
        try { chapters[k] = JSON.parse(localStorage.getItem(k)); } catch {}
      } else if (/^notes-[a-z]+-ch\d+-mindmap-v1$/.test(k)) {
        try { mindmaps[k] = JSON.parse(localStorage.getItem(k)); } catch {}
      }
    }
  } catch {}
  let sidebarCollapsed = '0';
  try { sidebarCollapsed = localStorage.getItem(SIDEBAR_KEY) || '0'; } catch {}
  return {
    version: 2,
    kind: 'kaoyan-study-notes-backup',
    exportedAt: new Date().toISOString(),
    prefs: readPrefs(),
    sidebarCollapsed,
    chapters,
    mindmaps
  };
}

function validateBackupPayload(raw) {
  if (!raw || typeof raw !== 'object' || raw.kind !== 'kaoyan-study-notes-backup' || raw.version !== 2) {
    throw new Error('备份文件格式不受支持（需要新版复习手册 JSON 备份）');
  }
  const chapters = raw.chapters && typeof raw.chapters === 'object' ? raw.chapters : {};
  const mindmaps = raw.mindmaps && typeof raw.mindmaps === 'object' ? raw.mindmaps : {};
  let weakCount = 0;
  let slashedCount = 0;
  const cleanChapters = {};
  for (const [k, v] of Object.entries(chapters)) {
    if (!/^(?:os-reader-v1-ch|notes-(?:network|architecture|ds|math|linear)-ch)\d+$/.test(k)) continue;
    if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
    cleanChapters[k] = v;
    if (v.kp && typeof v.kp === 'object') {
      for (const item of Object.values(v.kp)) {
        if (item?.s === 'weak') weakCount++;
        else if (item?.s === 'mastered') slashedCount++;
      }
    }
  }
  const cleanMindmaps = {};
  for (const [k, v] of Object.entries(mindmaps)) {
    if (!/^notes-[a-z]+-ch\d+-mindmap-v1$/.test(k)) continue;
    if (!v || typeof v !== 'object') continue;
    cleanMindmaps[k] = v;
  }
  return {
    prefs: raw.prefs && typeof raw.prefs === 'object' ? raw.prefs : null,
    sidebarCollapsed: raw.sidebarCollapsed === '1' ? '1' : '0',
    chapters: cleanChapters,
    mindmaps: cleanMindmaps,
    summary: {
      chapters: Object.keys(cleanChapters).length,
      mindmaps: Object.keys(cleanMindmaps).length,
      weakCount,
      slashedCount
    }
  };
}

function openSettings() {
  const stats = collectAllMarkedPoints();
  const stateEl = $('#storage-state');
  if (stateEl) {
    stateEl.textContent = `当前本机已保存 ${stats.visitedChapters} 章阅读进度、${stats.slashedList.length} 处已斩考点、${stats.weakList.length} 处不熟练标记。`;
  }
  applyTheme();
  $('#settings-dialog').showModal();
}

document.addEventListener('click', event => {
  const btn = event.target.closest('button, a');
  if (!btn) return;

  if (btn.dataset.noteFilter) {
    currentFilter = btn.dataset.noteFilter;
    render();
  } else if (btn.dataset.subFilter) {
    if (btn.dataset.subMode === 'weak') weakSubjectFilter = btn.dataset.subFilter;
    else slashedSubjectFilter = btn.dataset.subFilter;
    render();
  } else if (btn.dataset.kpOp) {
    const op = btn.dataset.kpOp === 'slash' ? 'mastered' : 'clear';
    updateKpRecord(btn.dataset.chUrl, btn.dataset.kpId, op);
  } else if (btn.id === 'theme-button') {
    const p = readPrefs();
    const cur = currentTheme();
    setAppTheme(cur === 'dark' ? (DAY_THEMES.includes(p.dayTheme) ? p.dayTheme : 'paper') : 'dark');
  } else if (btn.dataset.appTheme) {
    setAppTheme(btn.dataset.appTheme);
  } else if (btn.dataset.appWallpaper) {
    setAppWallpaper(btn.dataset.appWallpaper);
  } else if (btn.dataset.kpDefault) {
    setKpDefault(btn.dataset.kpDefault);
  } else if (btn.hasAttribute('data-settings')) {
    openSettings();
  } else if (btn.dataset.close) {
    $('#' + btn.dataset.close)?.close();
  } else if (btn.id === 'export-data') {
    const payload = buildBackupPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `复习手册备份-${dateStamp()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('已导出全站复习记录备份');
  } else if (btn.id === 'import-data') {
    $('#import-file').click();
  }
});

document.addEventListener('input', event => {
  if (event.target.id === 'note-search') {
    currentQuery = event.target.value;
    const grid = $('#note-grid');
    if (grid) grid.innerHTML = renderShelfGrid();
    const hits = $('#note-search-hits');
    if (hits) hits.innerHTML = renderSearchHits();
  }
});

document.addEventListener('keydown', event => {
  if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
    const tag = document.activeElement?.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && !document.querySelector('dialog[open]')) {
      const search = $('#note-search');
      if (search) {
        event.preventDefault();
        search.focus();
      }
    }
  } else if (event.key === 'Escape' && document.activeElement?.id === 'note-search' && currentQuery) {
    currentQuery = '';
    document.activeElement.value = '';
    render();
  }
});

$$('dialog').forEach(dialog => {
  dialog.addEventListener('click', event => {
    const rect = dialog.getBoundingClientRect();
    if (event.target === dialog && (
      event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom
    )) {
      dialog.close();
    }
  });
});

$('#import-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 5000000) throw new Error('文件体积超过 5 MB 限制');
    const parsed = validateBackupPayload(JSON.parse(await file.text()));
    pendingImport = parsed;
    $('#import-preview').textContent = `备份包含 ${parsed.summary.chapters} 个章节状态、${parsed.summary.slashedCount} 处已斩考点、${parsed.summary.weakCount} 处不熟练标记以及 ${parsed.summary.mindmaps} 份导图记录。导入将覆盖当前浏览器中的同名章节记录。`;
    $('#import-dialog').showModal();
  } catch (err) {
    showToast('无法导入：' + err.message);
  }
  event.target.value = '';
});

$('#confirm-import').addEventListener('click', () => {
  if (!pendingImport) return;
  try {
    if (pendingImport.prefs) writePrefs(pendingImport.prefs);
    localStorage.setItem(SIDEBAR_KEY, pendingImport.sidebarCollapsed);
    for (const [k, v] of Object.entries(pendingImport.chapters)) {
      localStorage.setItem(k, JSON.stringify(v));
    }
    for (const [k, v] of Object.entries(pendingImport.mindmaps)) {
      localStorage.setItem(k, JSON.stringify(v));
    }
  } catch {
    showToast('部分记录未能写入浏览器本地存储');
  }
  pendingImport = null;
  $('#import-dialog').close();
  $('#settings-dialog').close();
  render();
  showToast('全站复习记录已恢复');
});

window.addEventListener('hashchange', () => {
  render();
  window.scrollTo(0, 0);
});

window.addEventListener('storage', () => render());
window.addEventListener('pageshow', event => {
  if (event.persisted) render();
});

applyTheme();

async function boot() {
  try {
    const res = await fetch('study/notes.json?v=2');
    if (!res.ok) throw new Error('笔记索引加载失败');
    catalog = await res.json();
    chapterMap = new Map();
    for (const s of catalog) {
      for (const ch of s.chapters) chapterMap.set(ch.url, { subject: s, chapter: ch });
    }
    render();
  } catch (err) {
    $('#view').innerHTML = `<div class="empty-state"><h2>资料加载遇到问题</h2><p>${esc(err.message)}，请刷新页面重试。</p></div>`;
  }
}

boot();
