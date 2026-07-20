/**
 * htmlExporter.js — Interactive HTML Report Exporter
 * WCAG 2.1 SC 1.4.3 Contrast Auditor
 *
 * Generates a self-contained HTML report with:
 * - Color swatches, contrast ratio gauges
 * - Embedded screenshots
 * - Filterable findings table
 * - SVG charts
 * - Print-ready layout
 */

/* global CA143_HTML */
var CA143_HTML = (function () {
  'use strict';

  function exportReport(findings, meta) {
    const audited    = (meta.passes || 0) + (meta.fails || 0);
    const compliance = audited > 0 ? Math.round(((meta.passes || 0) / audited) * 100) : 100;
    const timestamp  = new Date(meta.timestamp).toLocaleString();

    const fails    = findings.filter(f => f.result === 'FAIL');
    const warnings = findings.filter(f => f.result === 'WARNING');
    const passes   = findings.filter(f => f.result === 'PASS');

    const avgRatio = (() => {
      const ns = findings.filter(f => typeof f.contrastRatio === 'number');
      return ns.length ? (ns.reduce((s, f) => s + f.contrastRatio, 0) / ns.length).toFixed(2) : '—';
    })();

    function esc(s) {
      if (!s) return '';
      return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    function resultBadge(result) {
      const cls = { FAIL:'badge-fail', WARNING:'badge-warning', PASS:'badge-pass', INFO:'badge-info' };
      return `<span class="badge ${cls[result] || 'badge-info'}">${esc(result)}</span>`;
    }

    function swatch(color) {
      return `<span class="swatch" style="background:${esc(color)};border:1px solid rgba(0,0,0,0.2)" title="${esc(color)}"></span>`;
    }

    function buildRow(f) {
      const ratio = typeof f.contrastRatio === 'number' ? f.contrastRatio.toFixed(2) : f.contrastRatio;
      const req   = f.requiredRatio || '—';
      const pct   = typeof f.contrastRatio === 'number' ? Math.min(100, (f.contrastRatio / 21) * 100) : 0;
      const barColor = f.result === 'FAIL' ? '#f43f5e' : f.result === 'WARNING' ? '#f59e0b' : '#22c55e';

      return `
      <tr class="finding-row" data-result="${esc(f.result)}">
        <td>${resultBadge(f.result)}</td>
        <td class="mono">${esc(String(ratio))}:1</td>
        <td>${esc(String(req))}:1</td>
        <td>
          <div class="ratio-bar-wrap">
            <div class="ratio-bar" style="width:${pct}%;background:${barColor}"></div>
          </div>
        </td>
        <td>
          ${swatch(f.foregroundColor || '#000')}
          <span class="color-hex">${esc(f.foregroundColor || '')}</span>
        </td>
        <td>
          ${swatch(f.backgroundColor || '#fff')}
          <span class="color-hex">${esc(f.backgroundColor || '')}</span>
        </td>
        <td>
          <span class="sample-text" style="color:${esc(f.foregroundColor)};background:${esc(f.backgroundColor)};font-size:${f.isLargeText?'15px':'12px'};font-weight:${f.isBold?'700':'400'}">Aa</span>
        </td>
        <td class="mono">&lt;${esc(f.tagName || '')}&gt;</td>
        <td class="truncate">${esc((f.visibleText || '').slice(0, 60))}</td>
        <td>${f.isLargeText ? '<span class="badge badge-large">LARGE</span>' : '<span class="badge badge-normal">NORMAL</span>'}</td>
        <td class="truncate mono">
          <a href="${esc(f.pageUrl)}${f.pageUrl.includes('?') ? '&' : '?'}ca143_highlight=${encodeURIComponent(f.xpath)}" target="_blank" title="Click to open page and highlight element" style="color:#6366f1;text-decoration:none;font-weight:600;">
            ${esc((f.cssSelector || '').slice(0, 60))}
          </a>
        </td>
        <td class="truncate">
          <a href="${esc(f.pageUrl)}" target="_blank" style="color:#6b7280;text-decoration:underline;">${esc(f.pageUrl || '')}</a>
        </td>
        <td class="rec">${esc(f.recommendation || '')}</td>
        ${f.screenshot ? `<td><img src="${f.screenshot}" class="thumb" alt="Screenshot evidence" /></td>` : '<td>—</td>'}
      </tr>`;
    }

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Contrast Audit Report — WCAG 2.1 SC 1.4.3</title>
  <style>
    :root { --fail:#f43f5e; --warn:#f59e0b; --pass:#22c55e; --info:#38bdf8; --accent:#6366f1; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:'Segoe UI',system-ui,-apple-system,sans-serif; background:#f8f9fc; color:#1a1d2e; font-size:13px; }
    .container { max-width:1200px; margin:0 auto; padding:24px 20px; }

    /* Cover */
    .cover { background:linear-gradient(135deg,#6366f1,#a855f7); color:#fff; border-radius:12px; padding:32px 28px; margin-bottom:24px; }
    .cover h1 { font-size:22px; font-weight:800; margin-bottom:6px; }
    .cover p  { opacity:0.85; font-size:13px; margin-bottom:4px; }
    .cover .url { word-break:break-all; font-family:monospace; font-size:11px; opacity:0.75; }

    /* Summary cards */
    .summary-grid { display:grid; grid-template-columns:repeat(5,1fr); gap:10px; margin-bottom:24px; }
    .stat-card { background:#fff; border-radius:10px; padding:14px 10px; text-align:center; box-shadow:0 1px 6px rgba(0,0,0,0.07); }
    .stat-num { font-size:26px; font-weight:900; line-height:1; }
    .stat-label { font-size:9px; font-weight:700; text-transform:uppercase; letter-spacing:0.6px; color:#8b90b8; margin-top:4px; }
    .stat-fail .stat-num    { color:var(--fail); }
    .stat-warning .stat-num { color:var(--warn); }
    .stat-pass .stat-num    { color:var(--pass); }
    .stat-compliance .stat-num { color:var(--accent); }
    .stat-total .stat-num   { color:#6b7280; }

    /* Section */
    .section { background:#fff; border-radius:10px; margin-bottom:20px; box-shadow:0 1px 6px rgba(0,0,0,0.07); overflow:hidden; }
    .section-header { padding:14px 20px; border-bottom:1px solid #e5e7eb; font-size:13px; font-weight:700; display:flex; align-items:center; gap:10px; }
    .section-body { padding:16px 20px; overflow-x:auto; }

    /* Table */
    table { width:100%; border-collapse:collapse; font-size:11.5px; }
    th { background:#f3f4f9; padding:8px 10px; text-align:left; font-size:9px; font-weight:700; text-transform:uppercase; letter-spacing:0.6px; color:#6b7280; border-bottom:2px solid #e5e7eb; white-space:nowrap; }
    td { padding:8px 10px; border-bottom:1px solid #f3f4f9; vertical-align:top; }
    tr:hover { background:#f9fafb; }
    .truncate { max-width:180px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .mono { font-family:monospace; font-size:10px; }
    .rec { font-size:10.5px; color:#4b5563; max-width:200px; }

    /* Badges */
    .badge { display:inline-block; padding:2px 7px; border-radius:99px; font-size:9px; font-weight:700; letter-spacing:0.3px; }
    .badge-fail    { background:#fef2f5; color:var(--fail); border:1px solid #fecdd3; }
    .badge-warning { background:#fffbeb; color:var(--warn); border:1px solid #fde68a; }
    .badge-pass    { background:#f0fdf4; color:var(--pass); border:1px solid #bbf7d0; }
    .badge-info    { background:#f0f9ff; color:var(--info); border:1px solid #bae6fd; }
    .badge-large   { background:#fffbeb; color:var(--warn); border:1px solid #fde68a; font-size:8px; }
    .badge-normal  { background:#f3f4f9; color:#6b7280; border:1px solid #e5e7eb; font-size:8px; }

    /* Color swatches */
    .swatch { display:inline-block; width:14px; height:14px; border-radius:3px; vertical-align:middle; margin-right:4px; }
    .color-hex { font-family:monospace; font-size:10px; color:#4b5563; }
    .sample-text { display:inline-block; padding:2px 6px; border-radius:4px; font-weight:500; }

    /* Ratio bar */
    .ratio-bar-wrap { height:5px; background:#e5e7eb; border-radius:99px; width:80px; overflow:hidden; }
    .ratio-bar { height:100%; border-radius:99px; }

    /* Filters */
    .filter-bar { display:flex; gap:8px; flex-wrap:wrap; align-items:center; padding:12px 20px; border-bottom:1px solid #e5e7eb; background:#f8f9fc; }
    .filter-btn { padding:4px 12px; border-radius:99px; border:1px solid #e5e7eb; background:#fff; font-size:11px; font-weight:600; cursor:pointer; transition:all 0.15s; }
    .filter-btn:hover { border-color:var(--accent); color:var(--accent); }
    .filter-btn.active { background:var(--accent); color:#fff; border-color:var(--accent); }
    .filter-fail.active    { background:var(--fail); border-color:var(--fail); }
    .filter-warning.active { background:var(--warn); border-color:var(--warn); }
    .filter-pass.active    { background:var(--pass); border-color:var(--pass); }

    .thumb { max-width:120px; border:1px solid #e5e7eb; border-radius:4px; }

    /* Compliance bar */
    .compliance-track { height:10px; background:#e5e7eb; border-radius:99px; overflow:hidden; margin:8px 0; }
    .compliance-fill { height:100%; border-radius:99px; }

    @media print {
      body { background:#fff; }
      .filter-bar { display:none; }
      .section { box-shadow:none; border:1px solid #e5e7eb; }
    }
  </style>
</head>
<body>
<div class="container">

  <!-- Cover -->
  <div class="cover">
    <h1>WCAG 2.1 SC 1.4.3 — Contrast Audit Report</h1>
    <p><strong>Level AA</strong> — Contrast (Minimum)</p>
    <p>Generated: ${esc(timestamp)}</p>
    <p class="url">${esc(meta.url)}</p>
  </div>

  <!-- Summary -->
  <div class="summary-grid">
    <div class="stat-card stat-fail">
      <div class="stat-num">${meta.fails}</div>
      <div class="stat-label">FAIL</div>
    </div>
    <div class="stat-card stat-warning">
      <div class="stat-num">${meta.warnings}</div>
      <div class="stat-label">WARNING</div>
    </div>
    <div class="stat-card stat-pass">
      <div class="stat-num">${meta.passes}</div>
      <div class="stat-label">PASS</div>
    </div>
    <div class="stat-card stat-total">
      <div class="stat-num">${meta.total}</div>
      <div class="stat-label">TOTAL</div>
    </div>
    <div class="stat-card stat-compliance">
      <div class="stat-num">${compliance}%</div>
      <div class="stat-label">COMPLIANCE</div>
    </div>
  </div>

  <!-- Stats row -->
  <div class="section">
    <div class="section-header">Overall Compliance</div>
    <div class="section-body">
      <div class="compliance-track">
        <div class="compliance-fill" style="width:${compliance}%;background:${compliance>=90?'#22c55e':compliance>=70?'#f59e0b':'#f43f5e'}"></div>
      </div>
      <p style="font-size:11px;color:#6b7280;margin-top:4px;">
        Average Contrast Ratio: <strong>${avgRatio}:1</strong> &nbsp;|&nbsp;
        Pages Scanned: <strong>${(meta.pages || []).length || 1}</strong> &nbsp;|&nbsp;
        Normal Text Threshold: <strong>4.5:1</strong> &nbsp;|&nbsp;
        Large Text Threshold: <strong>3:1</strong>
      </p>
    </div>
  </div>

  <!-- Findings Table -->
  <div class="section">
    <div class="section-header">
      Contrast Findings
      <span style="font-size:11px;color:#6b7280;font-weight:400;margin-left:auto">${findings.length} total</span>
    </div>
    <div class="filter-bar">
      <button class="filter-btn active" onclick="filterTable('ALL')">All</button>
      <button class="filter-btn filter-fail" onclick="filterTable('FAIL')">✕ FAIL (${fails.length})</button>
      <button class="filter-btn filter-warning" onclick="filterTable('WARNING')">⚠ WARNING (${warnings.length})</button>
      <button class="filter-btn filter-pass" onclick="filterTable('PASS')">✓ PASS (${passes.length})</button>
    </div>
    <div class="section-body" style="padding:0">
      <table id="findings-table">
        <thead>
          <tr>
            <th>Result</th>
            <th>Ratio</th>
            <th>Required</th>
            <th>Scale</th>
            <th>Foreground</th>
            <th>Background</th>
            <th>Preview</th>
            <th>Tag</th>
            <th>Visible Text</th>
            <th>Size</th>
            <th>CSS Selector</th>
            <th>Page URL</th>
            <th>Recommendation</th>
            <th>Screenshot</th>
          </tr>
        </thead>
        <tbody>
          ${findings.map(buildRow).join('')}
        </tbody>
      </table>
    </div>
  </div>

  <div style="font-size:10px;color:#9499b7;text-align:center;padding-top:16px">
    Generated by Contrast Auditor — WCAG 2.1 SC 1.4.3 v1.0.0 &nbsp;|&nbsp;
    WCAG 2.1 AA: Normal Text ≥4.5:1, Large Text ≥3:1 &nbsp;|&nbsp;
    ${esc(timestamp)}
  </div>

</div>

<script>
  function filterTable(result) {
    const rows = document.querySelectorAll('.finding-row');
    rows.forEach(r => {
      r.style.display = (result === 'ALL' || r.dataset.result === result) ? '' : 'none';
    });
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    event.target.classList.add('active');
  }
</script>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const reader = new FileReader();
    reader.onload = () => {
      window.CA143_DOWNLOAD(reader.result, `contrast-audit-${stamp()}.html`);
    };
    reader.readAsDataURL(blob);
  }

  function stamp() {
    return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  }

  return { export: exportReport };
})();
