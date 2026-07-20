/**
 * dashboard.js — Sidebar UI Controller
 * WCAG 2.1 SC 1.4.3 Contrast Auditor
 *
 * Handles all UI state, rendering, bidirectional sync,
 * filtering, sorting, charts, and export triggers.
 */

(function () {
  'use strict';

  // ─── State ────────────────────────────────────────────────────────────────────
  let allFindings      = [];
  let filteredFindings = [];
  let activeStatusFilter   = 'ALL';
  let activeCategoryFilter = null;
  let searchQuery          = '';
  let sortMode             = 'ratio_asc';
  let activeFindingId      = null;
  let hostUrl              = '';
  let pagesScanned         = new Set();
  let scanStartTime        = null;
  let currentTheme         = 'auto'; // 'auto' | 'dark' | 'light'

  // ─── DOM refs ─────────────────────────────────────────────────────────────────
  const $ = id => document.getElementById(id);
  const $$ = sel => document.querySelectorAll(sel);

  // ─── Download helper (routes through content script via parent message) ────────
  window.CA143_DOWNLOAD = function (dataUrl, filename) {
    window.parent.postMessage({ source: 'ca143-sidebar', type: 'DOWNLOAD_FILE', dataUrl, filename }, '*');
  };

  // ─── Post to host page ────────────────────────────────────────────────────────
  function postToHost(data) {
    window.parent.postMessage({ source: 'ca143-sidebar', ...data }, '*');
  }

  // ─── Message handler (from host page) ────────────────────────────────────────
  window.addEventListener('message', event => {
    if (!event.data || event.data.source !== 'ca143-host') return;
    const { type } = event.data;

    switch (type) {
      case 'INIT':
        onInit(event.data);
        break;
      case 'SCAN_START':
        onScanStart();
        break;
      case 'SCAN_PROGRESS':
        onScanProgress(event.data);
        break;
      case 'SCAN_COMPLETE':
        onScanComplete(event.data.findings || []);
        break;
      case 'CLEARED':
        onCleared();
        break;
      case 'OPEN_DETAIL':
        openFindingDetail(event.data.findingId);
        break;
      case 'DOM_CHANGED':
        showMutationBanner();
        break;
      case 'OVERLAY_STATE':
        updateOverlayBtn(event.data.enabled);
        break;
      case 'CRAWL_PAGE_START':
        updateCrawlInfo(event.data.url, event.data.index, event.data.total);
        break;
      case 'SCAN_PAUSED':
        $('btn-pause-scan').textContent = '▶';
        $('btn-pause-scan').title = 'Resume scan';
        $('btn-pause-scan').setAttribute('aria-label', 'Resume scan');
        break;
      case 'SCAN_RESUMED':
        $('btn-pause-scan').textContent = '⏸';
        $('btn-pause-scan').title = 'Pause scan';
        $('btn-pause-scan').setAttribute('aria-label', 'Pause scan');
        break;
      case 'OPEN_FINDING':
        openFindingDetail(event.data.findingId);
        break;
      case 'HIGHLIGHT_FINDING':
        highlightRow(event.data.findingId, true);
        scrollRowIntoView(event.data.findingId);
        break;
      case 'UNHIGHLIGHT_FINDING':
        highlightRow(event.data.findingId, false);
        break;
      default:
        break;
    }
  });

  // ─── Init ─────────────────────────────────────────────────────────────────────
  function onInit(data) {
    hostUrl = data?.url || '';
    if (hostUrl) {
      $('page-url-display').textContent = hostUrl;
      $('page-url-display').title = hostUrl;
    }
  }

  // ─── Scan Lifecycle ───────────────────────────────────────────────────────────
  function onScanStart() {
    scanStartTime = Date.now();
    pagesScanned.clear();

    $('welcome-screen').hidden = true;
    $('dashboard').hidden = true;
    $('toolbar').hidden = true;
    $('filter-bar').hidden = true;
    $('findings-panel').hidden = true;
    $('export-panel').hidden = true;

    const status = $('scan-status');
    status.classList.add('active');
    $('scan-status-text').textContent = 'Starting scan…';
    $('progress-bar-wrap').classList.add('visible');
    $('progress-bar').style.width = '0%';
    $('progress-bar-wrap').setAttribute('aria-valuenow', '0');
    $('scan-crawl-info').hidden = true;
  }

  function onScanProgress(data) {
    const { progress = 0, processed = 0, total = 0, message = '', mode, currentUrl } = data;
    $('progress-bar').style.width = `${progress}%`;
    $('progress-bar-wrap').setAttribute('aria-valuenow', progress);
    $('scan-status-text').textContent = message || `Scanning… ${processed}/${total}`;

    if (mode === 'crawl' && currentUrl) {
      updateCrawlInfo(currentUrl, processed, total);
    }
  }

  function updateCrawlInfo(url, index, total) {
    const infoEl = $('scan-crawl-info');
    infoEl.hidden = false;
    infoEl.textContent = `Page ${index} of ${total || '?'}: ${url.replace(/^https?:\/\//, '').slice(0, 50)}`;
  }

  function onScanComplete(findings) {
    try {
      allFindings = findings;
      const scanMs = scanStartTime ? Date.now() - scanStartTime : 0;

      // Collect unique pages
      findings.forEach(f => { if (f.pageUrl) pagesScanned.add(f.pageUrl); });

      $('scan-status').classList.remove('active');
      $('progress-bar-wrap').classList.remove('visible');

      $('dashboard').hidden = false;
      $('toolbar').hidden = false;
      $('filter-bar').hidden = false;
      $('findings-panel').hidden = false;
      $('export-panel').hidden = false;

      updateDashboard(scanMs);
      applyFilters();
      renderFindings();

    } catch (err) {
      console.error('[CA Dashboard] onScanComplete error:', err);
    }
  }

  function onCleared() {
    allFindings = [];
    filteredFindings = [];
    pagesScanned.clear();

    $('scan-status').classList.remove('active');
    $('progress-bar-wrap').classList.remove('visible');
    $('dashboard').hidden = true;
    $('toolbar').hidden = true;
    $('filter-bar').hidden = true;
    $('findings-panel').hidden = true;
    $('export-panel').hidden = true;
    $('welcome-screen').hidden = false;
    closeDetailPanel();
  }

  // ─── Dashboard Update ─────────────────────────────────────────────────────────
  function updateDashboard(scanMs) {
    const fails    = allFindings.filter(f => f.result === 'FAIL').length;
    const warnings = allFindings.filter(f => f.result === 'WARNING').length;
    const passes   = allFindings.filter(f => f.result === 'PASS').length;
    const total    = allFindings.length;

    // Compliance: PASS / (PASS + FAIL)
    const audited = passes + fails;
    const compliance = audited > 0 ? Math.round((passes / audited) * 100) : 100;

    // Average ratio (only non-exception, non-warning elements)
    const ratioFindings = allFindings.filter(f =>
      (f.result === 'PASS' || f.result === 'FAIL') &&
      typeof f.contrastRatio === 'number'
    );
    const avgRatio = ratioFindings.length > 0
      ? (ratioFindings.reduce((s, f) => s + f.contrastRatio, 0) / ratioFindings.length).toFixed(2)
      : '—';

    // Pages failed
    const failUrls = new Set(allFindings.filter(f => f.result === 'FAIL').map(f => f.pageUrl));

    $('count-fail').textContent    = fails;
    $('count-warning').textContent = warnings;
    $('count-pass').textContent    = passes;
    $('count-total').textContent   = total;
    $('compliance-pct').textContent = `${compliance}%`;
    $('avg-ratio').textContent     = avgRatio !== '—' ? `${avgRatio}:1` : '—';
    $('pages-scanned').textContent = pagesScanned.size || 1;
    $('pages-failed').textContent  = failUrls.size;
    $('scan-time').textContent     = scanMs ? `${(scanMs / 1000).toFixed(1)}s` : '—';

    // Compliance bar
    const fill = $('compliance-fill');
    fill.style.width = `${compliance}%`;
    fill.style.background = compliance >= 90
      ? 'var(--pass)'
      : compliance >= 70
        ? 'var(--warn)'
        : 'var(--fail)';
    $('compliance-fill').closest('[role="progressbar"]').setAttribute('aria-valuenow', compliance);

    // URL display
    if (hostUrl) {
      $('page-url-display').textContent = hostUrl;
      $('page-url-display').title = hostUrl;
    }

    drawPieChart(passes, fails, warnings);
    drawBarChart(allFindings);
  }

  // ─── SVG Pie Chart ───────────────────────────────────────────────────────────
  function drawPieChart(passes, fails, warnings) {
    const container = $('chart-pie-container');
    if (!container) return;

    const total = passes + fails + warnings;
    if (total === 0) { container.innerHTML = ''; return; }

    const segs = [
      { val: fails,    color: '#f43f5e', label: 'FAIL' },
      { val: warnings, color: '#f59e0b', label: 'WARN' },
      { val: passes,   color: '#22c55e', label: 'PASS' }
    ].filter(s => s.val > 0);

    const r = 30, cx = 50, cy = 50, circ = 2 * Math.PI * r;
    let offset = 0;

    let paths = segs.map(seg => {
      const pct = seg.val / total;
      const dash = pct * circ;
      const path = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${seg.color}" stroke-width="9"
        stroke-dasharray="${dash} ${circ - dash}"
        stroke-dashoffset="${-(offset)}"
        transform="rotate(-90 ${cx} ${cy})"/>`;
      offset += dash;
      return path;
    }).join('');

    let legend = segs.map((s, i) =>
      `<g transform="translate(95,${10 + i * 16})">
        <rect width="8" height="8" rx="2" fill="${s.color}"/>
        <text x="11" y="7" font-size="8" fill="var(--text-muted)" font-family="sans-serif" font-weight="600">${s.val} ${s.label}</text>
      </g>`
    ).join('');

    container.innerHTML = `
      <svg width="180" height="100" viewBox="0 0 180 100" style="overflow:visible">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--surface-3)" stroke-width="9"/>
        ${paths}
        <circle cx="${cx}" cy="${cy}" r="${r-5}" fill="var(--surface)"/>
        <text x="${cx}" y="${cy+3}" text-anchor="middle" font-size="9" font-weight="800" fill="var(--text)" font-family="sans-serif">${total}</text>
        <text x="${cx}" y="${cy+11}" text-anchor="middle" font-size="6" fill="var(--text-dim)" font-family="sans-serif">TOTAL</text>
        ${legend}
      </svg>`;
  }

  // ─── Bar Chart ───────────────────────────────────────────────────────────────
  function drawBarChart(findings) {
    const container = $('chart-bars-container');
    if (!container) return;

    // Count by element category
    const cats = {};
    findings.forEach(f => {
      if (f.result === 'FAIL' || f.result === 'WARNING') {
        const tag = f.tagName || 'other';
        cats[tag] = (cats[tag] || 0) + 1;
      }
    });

    const entries = Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 5);
    if (entries.length === 0) { container.innerHTML = ''; return; }

    const maxVal = entries[0][1];
    const W = 160, H = 60, barH = 8, gap = 11;

    let bars = entries.map(([tag, val], i) => {
      const pct = (val / maxVal) * W;
      const y = i * (barH + gap);
      return `
        <rect x="28" y="${y}" width="${pct}" height="${barH}" rx="3" fill="var(--fail)" opacity="0.85"/>
        <text x="26" y="${y + barH - 1}" text-anchor="end" font-size="7" fill="var(--text-muted)" font-family="sans-serif">&lt;${tag}&gt;</text>
        <text x="${28 + pct + 3}" y="${y + barH - 1}" font-size="7" fill="var(--text-dim)" font-family="sans-serif">${val}</text>
      `;
    }).join('');

    container.innerHTML = `<svg width="${W + 60}" height="${entries.length * (barH + gap)}" viewBox="0 0 ${W + 60} ${entries.length * (barH + gap)}">${bars}</svg>`;
  }

  // ─── Filters & Sorting ────────────────────────────────────────────────────────
  function applyFilters() {
    let result = [...allFindings];

    if (activeStatusFilter !== 'ALL') {
      result = result.filter(f => f.result === activeStatusFilter);
    }

    if (activeCategoryFilter) {
      result = result.filter(f => matchesCategory(f, activeCategoryFilter));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(f =>
        (f.visibleText || '').toLowerCase().includes(q) ||
        (f.tagName || '').toLowerCase().includes(q) ||
        (f.xpath || '').toLowerCase().includes(q) ||
        (f.cssSelector || '').toLowerCase().includes(q) ||
        (f.pageUrl || '').toLowerCase().includes(q) ||
        (f.foregroundColor || '').toLowerCase().includes(q) ||
        (f.backgroundColor || '').toLowerCase().includes(q) ||
        String(f.contrastRatio || '').includes(q) ||
        (f.result || '').toLowerCase().includes(q)
      );
    }

    result = sortFindings(result);
    filteredFindings = result;

    const rc = $('results-count');
    if (rc) rc.textContent = `${result.length} of ${allFindings.length}`;
  }

  function matchesCategory(f, cat) {
    switch (cat) {
      case 'LARGE_TEXT':  return f.isLargeText === true;
      case 'NORMAL_TEXT': return f.isLargeText === false;
      case 'BUTTON': return ['button', 'input[type="button"]', 'input[type="submit"]'].includes(f.tagName) || f.tagName === 'button';
      case 'LINK':   return f.tagName === 'a';
      case 'FORM':   return ['input','textarea','select','label','legend'].includes(f.tagName);
      case 'TABLE':  return ['td','th','caption','table'].includes(f.tagName);
      case 'NAV':    return f.tagName === 'nav' || (f.domPath || '').includes('nav');
      case 'BG_IMAGE': return f.hasBackgroundImage || f.hasGradient;
      default: return true;
    }
  }

  function sortFindings(arr) {
    return arr.slice().sort((a, b) => {
      switch (sortMode) {
        case 'ratio_asc': {
          const ra = typeof a.contrastRatio === 'number' ? a.contrastRatio : 999;
          const rb = typeof b.contrastRatio === 'number' ? b.contrastRatio : 999;
          return ra - rb;
        }
        case 'ratio_desc': {
          const ra2 = typeof a.contrastRatio === 'number' ? a.contrastRatio : -1;
          const rb2 = typeof b.contrastRatio === 'number' ? b.contrastRatio : -1;
          return rb2 - ra2;
        }
        case 'dom':     return (a.domOrder || 0) - (b.domOrder || 0);
        case 'element': return (a.tagName || '').localeCompare(b.tagName || '');
        case 'status': {
          const order = { FAIL: 0, WARNING: 1, PASS: 2, INFO: 3 };
          return (order[a.result] ?? 9) - (order[b.result] ?? 9);
        }
        default: return 0;
      }
    });
  }

  // ─── Render Findings List ─────────────────────────────────────────────────────
  function renderFindings() {
    const panel = $('findings-panel');
    const noMsg = $('no-results-msg');

    // Clear existing items
    [...panel.children].forEach(c => { if (c.id !== 'no-results-msg') c.remove(); });

    if (filteredFindings.length === 0) {
      noMsg.hidden = false;
      return;
    }
    noMsg.hidden = true;

    const isMultiPage = pagesScanned.size > 1;
    const groups = [
      { result: 'FAIL',    label: 'Failures',  badgeClass: 'group-badge-fail',    icon: '✕' },
      { result: 'WARNING', label: 'Warnings',  badgeClass: 'group-badge-warning', icon: '⚠' },
      { result: 'PASS',    label: 'Passed',    badgeClass: 'group-badge-pass',    icon: '✓' }
    ];

    const frag = document.createDocumentFragment();

    for (const group of groups) {
      const items = filteredFindings.filter(f => f.result === group.result);
      if (items.length === 0) continue;

      // Group header
      const header = document.createElement('div');
      header.className = 'findings-group-header';
      header.setAttribute('role', 'heading');
      header.setAttribute('aria-level', '3');
      header.innerHTML = `
        <span class="group-badge ${group.badgeClass}">${group.icon} ${items.length}</span>
        <span>${group.label}</span>
      `;
      frag.appendChild(header);

      for (const f of items) {
        frag.appendChild(buildFindingItem(f, isMultiPage));
      }
    }

    panel.appendChild(frag);
  }

  function buildFindingItem(f, isMultiPage) {
    const item = document.createElement('div');
    item.className = 'finding-item fade-in';
    item.setAttribute('role', 'listitem');
    item.setAttribute('tabindex', '0');
    item.dataset.findingId = f.id;

    const resultLower = f.result.toLowerCase();
    const dotClass    = resultLower === 'warning' ? 'warning' : resultLower;
    const tag = f.tagName ? `<${f.tagName}>` : '';
    const text = (f.visibleText || '').slice(0, 55);

    const ratioStr = typeof f.contrastRatio === 'number'
      ? `${f.contrastRatio.toFixed(2)}:1`
      : (f.contrastRatio || '—');

    const reqStr = typeof f.requiredRatio === 'number'
      ? `/${f.requiredRatio}:1`
      : '';

    const swatchFg = f.foregroundColor || '#000';
    const swatchBg = f.backgroundColor || '#fff';

    const pageBadge = (isMultiPage && f.pageUrl)
      ? `<div class="page-badge" title="${esc(f.pageUrl)}">📄 ${esc((f.pageUrl.split('/').pop() || f.pageTitle || f.pageUrl).slice(0, 30))}</div>`
      : '';

    const largeBadge = f.isLargeText
      ? `<span class="finding-large-badge">LARGE</span>`
      : '';

    item.innerHTML = `
      <div class="finding-dot finding-dot-${dotClass}" aria-hidden="true"></div>
      <div class="finding-content">
        ${pageBadge}
        <div class="finding-swatches">
          <span class="color-swatch" style="background:${swatchFg}" title="Foreground: ${swatchFg}"></span>
          <span class="swatch-arrow" aria-hidden="true">→</span>
          <span class="color-swatch" style="background:${swatchBg}" title="Background: ${swatchBg}"></span>
          <span class="swatch-ratio">${ratioStr}${reqStr}</span>
        </div>
        <div class="finding-tag-line">
          <span class="finding-tag">${esc(tag)}</span>
          ${largeBadge}
        </div>
        ${text ? `<div class="finding-text">${esc(text)}</div>` : ''}
      </div>
      <div class="finding-actions">
        <button class="btn-jump-finding" title="Jump and highlight on page" aria-label="Jump to element on webpage">🎯</button>
      </div>
      <span class="result-badge result-badge-${resultLower}" aria-label="Result: ${f.result}">${f.result}</span>
    `;

    item.setAttribute('aria-label', `${f.result}: ${ratioStr} contrast, ${tag} element`);

    const jumpBtn = item.querySelector('.btn-jump-finding');
    jumpBtn.addEventListener('click', e => {
      e.stopPropagation();
      postToHost({ type: 'CLICK_FINDING', findingId: f.id });
    });

    item.addEventListener('click', () => openFindingDetail(f.id));
    item.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFindingDetail(f.id); }
    });
    item.addEventListener('mouseenter', () => postToHost({ type: 'HOVER_FINDING', findingId: f.id }));
    item.addEventListener('mouseleave', () => postToHost({ type: 'UNHOVER_FINDING', findingId: f.id }));

    return item;
  }

  // ─── Detail Panel ─────────────────────────────────────────────────────────────
  function openFindingDetail(findingId) {
    const f = allFindings.find(x => x.id === findingId);
    if (!f) return;

    activeFindingId = findingId;

    $$('.finding-item').forEach(el => {
      el.classList.toggle('active', el.dataset.findingId === findingId);
    });
    scrollRowIntoView(findingId);
    populateDetail(f);

    const panel = $('detail-panel');
    panel.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
    $('detail-back').focus();

    postToHost({ type: 'CLICK_FINDING', findingId });
  }

  function closeDetailPanel() {
    const panel = $('detail-panel');
    panel.classList.remove('open');
    panel.setAttribute('aria-hidden', 'true');
    activeFindingId = null;
    $$('.finding-item').forEach(el => el.classList.remove('active'));
    postToHost({ type: 'UNHOVER_FINDING', findingId: null });
  }

  function scrollRowIntoView(findingId) {
    const el = $('findings-panel').querySelector(`[data-finding-id="${findingId}"]`);
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function highlightRow(findingId, on) {
    $$('.finding-item').forEach(el => {
      if (el.dataset.findingId === findingId) {
        el.classList.toggle('highlighted', on);
      } else if (on) {
        el.classList.remove('highlighted');
      }
    });
  }

  // ─── Populate Detail Panel ────────────────────────────────────────────────────
  function populateDetail(f) {
    $('detail-title').textContent = f.result === 'INFO'
      ? `Info: ${f.exceptionLabel || 'Exception'}`
      : `${f.result}: ${typeof f.contrastRatio === 'number' ? f.contrastRatio.toFixed(2) + ':1' : f.contrastRatio} contrast`;

    const badge = $('detail-badge');
    const rl = (f.result || 'INFO').toLowerCase();
    badge.className = `result-badge result-badge-${rl}`;
    badge.textContent = f.result;

    const body = $('detail-body');
    body.innerHTML = '';

    // Contrast Gauge
    if (f.result !== 'INFO' && typeof f.contrastRatio === 'number') {
      body.appendChild(buildGauge(f));
    }

    // Color pair
    if (f.foregroundColor && f.backgroundColor) {
      body.appendChild(buildColorPair(f));
    }

    // Recommendation
    const recBox = document.createElement('div');
    recBox.className = 'recommendation-box';
    recBox.innerHTML = `<strong>Recommendation</strong>${esc(f.recommendation || 'No recommendation available.')}`;
    body.appendChild(recBox);

    // Suggested CSS fix
    if (f.suggestedCss) {
      const cssBox = document.createElement('div');
      cssBox.className = 'detail-section';
      cssBox.innerHTML = `<div class="detail-section-header">Suggested CSS Fix</div><pre class="css-suggestion">${esc(f.suggestedCss)}</pre>`;
      body.appendChild(cssBox);
    }

    // Issue details
    body.appendChild(buildSection('Issue Details', [
      ['Description',   f.issueDescription],
      ['WCAG Criterion',f.wcagCriterion || 'WCAG 2.1 SC 1.4.3'],
      ['Level',         f.wcagLevel || 'AA'],
      ['Status',        f.result],
      ['Severity',      f.severity],
      ['Text Class',    f.isLargeText ? `Large Text (≥${f.fontSizePt}pt, req. 3:1)` : `Normal Text (${f.fontSizePt}pt, req. 4.5:1)`],
      ...(f.exceptionType ? [['Exception', `${f.exceptionLabel}: ${f.exceptionReason}`]] : [])
    ]));

    // Element structure
    if (f.tagName) {
      body.appendChild(buildSection('Element', [
        ['Tag',          `<${f.tagName}>`],
        ['ID',           f.elementId   || '(none)'],
        ['Classes',      f.elementClasses || '(none)'],
        ['Visible Text', (f.visibleText || '').slice(0, 200) || '(none)'],
        ['Visibility',   f.visibilityState || 'visible'],
        ['Opacity',      f.effectiveOpacity ?? 1]
      ]));

      body.appendChild(buildSection('Source Paths', [
        ['CSS Selector', f.cssSelector || '—'],
        ['XPath',        f.xpath       || '—'],
        ['DOM Path',     f.domPath     || '—']
      ], true));

      if (f.htmlSnippet) {
        const htmlSec = document.createElement('div');
        htmlSec.className = 'detail-section';
        htmlSec.innerHTML = `<div class="detail-section-header">Source HTML</div>`;
        const pre = document.createElement('pre');
        pre.style.cssText = 'font-family:var(--font-mono);font-size:9.5px;padding:10px 12px;margin:0;overflow-x:auto;white-space:pre-wrap;word-break:break-all;color:var(--text-muted);background:var(--surface-2);';
        pre.textContent = f.htmlSnippet.slice(0, 500);
        htmlSec.appendChild(pre);
        body.appendChild(htmlSec);
      }
    }

    // Typography
    body.appendChild(buildSection('Typography', [
      ['Font Size CSS', f.fontSizeCss],
      ['Font Size px',  f.fontSizePx ? `${f.fontSizePx}px` : '—'],
      ['Font Size pt',  f.fontSizePt ? `${f.fontSizePt}pt` : '—'],
      ['Font Weight',   f.fontWeightCss],
      ['Bold',          f.isBold ? 'Yes' : 'No'],
      ['Large Text',    f.isLargeText ? 'Yes (≥18pt or ≥14pt bold)' : 'No']
    ]));

    // Color details
    body.appendChild(buildSection('Color Details', [
      ['Foreground HEX',  f.foregroundColor],
      ['Foreground CSS',  f.foregroundCss],
      ['Background HEX',  f.backgroundColor],
      ['Background CSS',  f.backgroundCss],
      ['BG Image',        f.hasBackgroundImage ? 'Yes' : 'No'],
      ['BG Gradient',     f.hasGradient ? 'Yes' : 'No'],
      ['Luminance FG',    f.luminanceFg != null ? f.luminanceFg.toFixed(4) : '—'],
      ['Luminance BG',    f.luminanceBg != null ? f.luminanceBg.toFixed(4) : '—']
    ]));

    // Screenshot
    if (f.screenshot) {
      const sec = document.createElement('div');
      sec.className = 'detail-section';
      sec.innerHTML = `<div class="detail-section-header">Screenshot Evidence</div>`;
      const img = document.createElement('img');
      img.src = f.screenshot;
      img.alt = `Screenshot showing highlighted element`;
      img.className = 'screenshot-img';
      img.style.margin = '8px 10px';
      sec.appendChild(img);
      body.appendChild(sec);
    }

    // Audit meta
    body.appendChild(buildSection('Audit Metadata', [
      ['Finding ID',  f.id],
      ['Page URL',    f.pageUrl],
      ['Page Title',  f.pageTitle],
      ['Timestamp',   new Date(f.timestamp).toLocaleString()]
    ]));
  }

  function buildGauge(f) {
    const ratio = f.contrastRatio;
    const required = f.requiredRatio || 4.5;
    const rl = f.result.toLowerCase();

    // Map ratio to 0–100% on the scale (max = 21)
    const pct = Math.min(100, (ratio / 21) * 100);
    const reqPct = Math.min(100, (required / 21) * 100);

    const gauge = document.createElement('div');
    gauge.className = 'contrast-gauge';
    gauge.innerHTML = `
      <div class="gauge-ratio gauge-ratio-${rl}" aria-label="Contrast ratio ${ratio}:1">${typeof ratio === 'number' ? ratio.toFixed(2) : ratio}:1</div>
      <div style="width:100%">
        <div class="gauge-scale" role="meter" aria-valuemin="1" aria-valuemax="21" aria-valuenow="${ratio}" aria-label="Contrast ratio scale">
          <div class="gauge-marker" style="left:${pct}%"></div>
          <div style="position:absolute;top:0;bottom:0;left:${reqPct}%;width:2px;background:var(--text-muted);opacity:0.5;" title="Required: ${required}:1"></div>
        </div>
        <div class="gauge-threshold-markers" aria-hidden="true">
          <span>1:1</span>
          <span style="margin-left:${((3/21)*100)}%">3:1▲</span>
          <span style="margin-left:${((4.5/21)*100)-5}%">4.5:1▲</span>
          <span>21:1</span>
        </div>
      </div>
      <div style="font-size:11px;color:var(--text-muted);">Required: <strong style="color:var(--text)">${required}:1</strong> for ${f.isLargeText ? 'large' : 'normal'} text</div>
    `;
    return gauge;
  }

  function buildColorPair(f) {
    const pair = document.createElement('div');
    pair.className = 'color-pair';
    pair.innerHTML = `
      <div class="color-block">
        <div class="color-preview" style="background:${f.foregroundColor}" aria-label="Foreground color ${f.foregroundColor}"></div>
        <span class="color-hex">${f.foregroundColor}</span>
        <span class="color-role">Foreground</span>
      </div>
      <span class="color-arrow" aria-hidden="true">↔</span>
      <div class="color-block">
        <div class="color-preview" style="background:${f.backgroundColor}" aria-label="Background color ${f.backgroundColor}"></div>
        <span class="color-hex">${f.backgroundColor}</span>
        <span class="color-role">Background</span>
      </div>
      <div class="color-block" style="flex:1;align-items:flex-end">
        <div style="padding:6px 8px;border-radius:var(--r-sm);background:${f.backgroundColor};color:${f.foregroundColor};font-size:11px;font-weight:600;border:1px solid var(--border);text-align:center;line-height:1.4;" aria-label="Color combination preview">
          Sample<br>Text
        </div>
      </div>
    `;
    return pair;
  }

  function buildSection(title, rows, mono = false) {
    const sec = document.createElement('div');
    sec.className = 'detail-section';
    sec.innerHTML = `<div class="detail-section-header">${esc(title)}</div>`;

    for (const [key, val] of rows) {
      const row = document.createElement('div');
      row.className = 'detail-row';

      const k = document.createElement('div');
      k.className = 'detail-row-key';
      k.textContent = key;

      const v = document.createElement('div');
      const isMono = mono || ['CSS Selector','XPath','DOM Path','Finding ID'].includes(key);
      v.className = `detail-row-val${isMono ? ' mono' : ''}`;
      v.textContent = (val != null ? String(val) : '—');

      row.appendChild(k);
      row.appendChild(v);
      sec.appendChild(row);
    }

    return sec;
  }

  // ─── Mutation Banner ──────────────────────────────────────────────────────────
  function showMutationBanner() {
    // disabled
  }

  // ─── Overlay Button State ──────────────────────────────────────────────────────
  function updateOverlayBtn(enabled) {
    const btn = $('btn-toggle-overlay');
    btn.classList.toggle('active', enabled);
    btn.setAttribute('aria-pressed', String(enabled));
    btn.title = enabled ? 'Hide page overlays' : 'Show page overlays';
  }

  // ─── Export ──────────────────────────────────────────────────────────────────
  function requestExport(format) {
    const meta = {
      url:       hostUrl || window.parent?.location?.href || 'unknown',
      timestamp: new Date().toISOString(),
      total:     allFindings.length,
      fails:     allFindings.filter(f => f.result === 'FAIL').length,
      warnings:  allFindings.filter(f => f.result === 'WARNING').length,
      passes:    allFindings.filter(f => f.result === 'PASS').length,
      infos:     allFindings.filter(f => f.result === 'INFO').length,
      pages:     [...pagesScanned]
    };

    switch (format) {
      case 'json': CA143_JSON.export(allFindings, meta); break;
      case 'csv':  CA143_CSV.export(allFindings, meta);  break;
      case 'html': CA143_HTML.export(allFindings, meta); break;
      case 'xlsx': CA143_XLSX.export(allFindings, meta); break;
      case 'pdf':  CA143_PDF.export(allFindings, meta);  break;
    }
  }

  // ─── Event Bindings ───────────────────────────────────────────────────────────
  function bindEvents() {
    $('btn-close').addEventListener('click', () => postToHost({ type: 'CLOSE_SIDEBAR' }));
    $('btn-toggle-overlay').addEventListener('click', () => postToHost({ type: 'TOGGLE_OVERLAY' }));
    $('btn-run-welcome').addEventListener('click', triggerScan);
    $('btn-run-scan').addEventListener('click', triggerScan);
    $('btn-clear').addEventListener('click', () => postToHost({ type: 'CLEAR_RESULTS' }));
    $('detail-back').addEventListener('click', closeDetailPanel);
    $('detail-jump').addEventListener('click', () => {
      if (activeFindingId) {
        postToHost({ type: 'CLICK_FINDING', findingId: activeFindingId });
      }
    });
    // btn-rescan-mutation removed
    $('btn-pause-scan').addEventListener('click', () => {
      if ($('btn-pause-scan').textContent === '⏸') {
        postToHost({ type: 'PAUSE_SCAN' });
      } else {
        postToHost({ type: 'RESUME_SCAN' });
      }
    });
    $('btn-stop-scan').addEventListener('click', () => postToHost({ type: 'STOP_SCAN' }));

    // Theme toggle
    $('btn-theme').addEventListener('click', () => {
      const html = document.documentElement;
      if (currentTheme === 'auto' || currentTheme === 'dark') {
        currentTheme = 'light';
        html.setAttribute('data-theme', 'light');
      } else {
        currentTheme = 'dark';
        html.removeAttribute('data-theme');
      }
    });

    // Search
    $('search-input').addEventListener('input', e => {
      searchQuery = e.target.value;
      $('btn-clear-search').hidden = !searchQuery;
      applyFilters();
      renderFindings();
    });
    $('btn-clear-search').addEventListener('click', () => {
      $('search-input').value = '';
      searchQuery = '';
      $('btn-clear-search').hidden = true;
      applyFilters();
      renderFindings();
    });

    // Sort
    $('sort-select').addEventListener('change', e => {
      sortMode = e.target.value;
      applyFilters();
      renderFindings();
    });

    // Status filter chips
    $$('[data-filter]').forEach(chip => {
      chip.addEventListener('click', () => {
        activeStatusFilter = chip.dataset.filter;
        $$('[data-filter]').forEach(c => {
          const active = c.dataset.filter === activeStatusFilter;
          c.classList.toggle('active', active);
          c.setAttribute('aria-pressed', String(active));
        });
        applyFilters();
        renderFindings();
      });
    });

    // Category chips
    $$('[data-category]').forEach(chip => {
      chip.addEventListener('click', () => {
        const cat = chip.dataset.category;
        if (activeCategoryFilter === cat) {
          activeCategoryFilter = null;
          chip.classList.remove('active');
          chip.setAttribute('aria-pressed', 'false');
        } else {
          activeCategoryFilter = cat;
          $$('[data-category]').forEach(c => {
            const a = c.dataset.category === cat;
            c.classList.toggle('active', a);
            c.setAttribute('aria-pressed', String(a));
          });
        }
        applyFilters();
        renderFindings();
      });
    });

    // Export buttons
    $$('.export-btn').forEach(btn => {
      btn.addEventListener('click', () => requestExport(btn.dataset.format));
    });

    // Crawl toggle — welcome screen
    $('chk-crawl-welcome').addEventListener('change', e => {
      const checked = e.target.checked;
      e.target.setAttribute('aria-checked', String(checked));
      $('crawl-options-welcome').hidden = !checked;
      $('chk-crawl').checked = checked;
      $('crawl-opts-toolbar').hidden = !checked;
    });

    // Crawl toggle — toolbar
    $('chk-crawl').addEventListener('change', e => {
      const checked = e.target.checked;
      e.target.setAttribute('aria-checked', String(checked));
      $('crawl-opts-toolbar').hidden = !checked;
      $('chk-crawl-welcome').checked = checked;
      $('crawl-options-welcome').hidden = !checked;
    });

    // Keyboard: Escape closes detail
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && $('detail-panel').classList.contains('open')) {
        closeDetailPanel();
      }
    });
  }

  function triggerScan() {
    const crawlMode = $('chk-crawl-welcome').checked || $('chk-crawl').checked;
    const maxPages  = parseInt(
      $('chk-crawl-welcome').checked
        ? $('sel-max-pages-welcome').value
        : $('sel-max-pages').value,
      10
    ) || 10;

    postToHost({ type: 'RUN_SCAN', crawlMode, maxPages });
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────────
  function esc(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // ─── Init ─────────────────────────────────────────────────────────────────────
  function init() {
    bindEvents();
    postToHost({ type: 'IFRAME_READY' });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
