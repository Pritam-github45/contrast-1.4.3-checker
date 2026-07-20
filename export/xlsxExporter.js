/**
 * xlsxExporter.js — Excel XLSX Multi-Sheet Report Exporter
 * WCAG 2.1 SC 1.4.3 Contrast Auditor
 */

/* global CA143_XLSX, XLSX */
var CA143_XLSX = (function () {
  'use strict';

  const COLS = [
    { key: 'id',              label: 'Finding ID',          w: 20 },
    { key: 'result',          label: 'Result',              w: 10 },
    { key: 'severity',        label: 'Severity',            w: 10 },
    { key: 'contrastRatio',   label: 'Contrast Ratio',      w: 14 },
    { key: 'requiredRatio',   label: 'Required Ratio',      w: 14 },
    { key: 'pageUrl',         label: 'Page URL',            w: 50 },
    { key: 'pageTitle',       label: 'Page Title',          w: 30 },
    { key: 'tagName',         label: 'Element Tag',         w: 12 },
    { key: 'elementId',       label: 'Element ID',          w: 20 },
    { key: 'visibleText',     label: 'Visible Text',        w: 40 },
    { key: 'foregroundColor', label: 'Foreground',          w: 12 },
    { key: 'backgroundColor', label: 'Background',          w: 12 },
    { key: 'isLargeText',     label: 'Large Text',          w: 10 },
    { key: 'fontSizePt',      label: 'Font Size (pt)',      w: 13 },
    { key: 'fontWeightNum',   label: 'Font Weight',         w: 12 },
    { key: 'isBold',          label: 'Bold',                w: 8  },
    { key: 'hasBackgroundImage', label: 'BG Image',         w: 10 },
    { key: 'exceptionType',   label: 'Exception',           w: 14 },
    { key: 'issueDescription',label: 'Issue Description',   w: 60 },
    { key: 'recommendation',  label: 'Recommendation',      w: 60 },
    { key: 'suggestedCss',    label: 'Suggested CSS',       w: 40 },
    { key: 'cssSelector',     label: 'CSS Selector',        w: 40 },
    { key: 'xpath',           label: 'XPath',               w: 40 },
    { key: 'wcagCriterion',   label: 'WCAG Criterion',      w: 20 },
    { key: 'wcagLevel',       label: 'Level',               w: 8  },
    { key: 'timestamp',       label: 'Timestamp',           w: 22 }
  ];

  function exportReport(findings, meta) {
    if (typeof XLSX !== 'undefined') {
      exportWithSheetJS(findings, meta);
    } else {
      // Fallback to CSV
      console.warn('[CA143 XLSX] SheetJS not found. Falling back to CSV.');
      CA143_CSV.export(findings, meta);
    }
  }

  function exportWithSheetJS(findings, meta) {
    const wb = XLSX.utils.book_new();
    const audited = (meta.passes || 0) + (meta.fails || 0);
    const compliance = audited > 0 ? Math.round(((meta.passes || 0) / audited) * 100) : 100;

    // ── Sheet 1: Executive Summary ─────────────────────────────────────────────
    const summaryData = [
      ['WCAG 2.1 SC 1.4.3 Contrast (Minimum) Audit Report'],
      [],
      ['Generated',         meta.timestamp],
      ['Audited URL',       meta.url],
      ['Pages Scanned',     (meta.pages || []).length || 1],
      [],
      ['Total Elements',    meta.total],
      ['FAIL',              meta.fails],
      ['WARNING',           meta.warnings],
      ['PASS',              meta.passes],
      ['Compliance Score',  `${compliance}%`],
      [],
      ['Standard',   'WCAG 2.1 Success Criterion 1.4.3 – Contrast (Minimum), Level AA'],
      ['Normal Text', 'Minimum 4.5:1 contrast ratio'],
      ['Large Text',  'Minimum 3:1 contrast ratio (≥18pt or ≥14pt bold)'],
      [],
      ['Tool',   'Contrast Auditor — WCAG 2.1 SC 1.4.3 v1.0.0']
    ];
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
    wsSummary['!cols'] = [{ wch: 20 }, { wch: 60 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Executive Summary');

    // ── Sheet 2: All Findings ──────────────────────────────────────────────────
    appendFindingsSheet(wb, findings, 'All Findings');

    // ── Sheet 3: Failures ─────────────────────────────────────────────────────
    appendFindingsSheet(wb, findings.filter(f => f.result === 'FAIL'), 'Failures');

    // ── Sheet 4: Warnings ────────────────────────────────────────────────────
    appendFindingsSheet(wb, findings.filter(f => f.result === 'WARNING'), 'Warnings');

    // ── Sheet 5: Passed ───────────────────────────────────────────────────────
    appendFindingsSheet(wb, findings.filter(f => f.result === 'PASS'), 'Passed');

    // ── Sheet 6: Page Summary ─────────────────────────────────────────────────
    const pageMap = {};
    findings.forEach(f => {
      if (!pageMap[f.pageUrl]) pageMap[f.pageUrl] = { url: f.pageUrl, title: f.pageTitle, fail: 0, warning: 0, pass: 0, total: 0 };
      pageMap[f.pageUrl][f.result.toLowerCase()]++;
      pageMap[f.pageUrl].total++;
    });
    const pageRows = Object.values(pageMap).map(p => [
      p.url, p.title, p.total, p.fail, p.warning, p.pass,
      p.total > 0 ? Math.round(((p.pass) / (p.pass + p.fail || 1)) * 100) + '%' : '100%'
    ]);
    const wsPages = XLSX.utils.aoa_to_sheet([
      ['Page URL','Page Title','Total','Fail','Warning','Pass','Compliance'],
      ...pageRows
    ]);
    wsPages['!cols'] = [{ wch: 50 }, { wch: 30 }, { wch: 8 }, { wch: 8 }, { wch: 10 }, { wch: 8 }, { wch: 12 }];
    XLSX.utils.book_append_sheet(wb, wsPages, 'Page Summary');

    // ── Sheet 7: Statistics ───────────────────────────────────────────────────
    const ratioNums = findings.filter(f => typeof f.contrastRatio === 'number').map(f => f.contrastRatio);
    const avgRatio  = ratioNums.length ? (ratioNums.reduce((s, r) => s + r, 0) / ratioNums.length).toFixed(2) : '—';
    const minRatio  = ratioNums.length ? Math.min(...ratioNums).toFixed(2) : '—';
    const maxRatio  = ratioNums.length ? Math.max(...ratioNums).toFixed(2) : '—';
    const largeTextFails = findings.filter(f => f.result === 'FAIL' && f.isLargeText).length;
    const normalTextFails = findings.filter(f => f.result === 'FAIL' && !f.isLargeText).length;

    const wsStats = XLSX.utils.aoa_to_sheet([
      ['Statistic', 'Value'],
      ['Total Elements Scanned', meta.total],
      ['FAIL Count', meta.fails],
      ['WARNING Count', meta.warnings],
      ['PASS Count', meta.passes],
      ['Compliance Score', `${compliance}%`],
      ['Average Contrast Ratio', avgRatio],
      ['Min Contrast Ratio', minRatio],
      ['Max Contrast Ratio', maxRatio],
      ['Normal Text Failures', normalTextFails],
      ['Large Text Failures', largeTextFails],
      ['Pages Scanned', (meta.pages || []).length || 1]
    ]);
    wsStats['!cols'] = [{ wch: 28 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(wb, wsStats, 'Statistics');

    // Write and download
    const base64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
    const dataUrl = 'data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,' + base64;
    window.CA143_DOWNLOAD(dataUrl, `contrast-audit-${stamp()}.xlsx`);
  }

  function appendFindingsSheet(wb, findings, sheetName) {
    const headers = COLS.map(c => c.label);
    const rows = findings.map(f =>
      COLS.map(col => {
        let val = f[col.key];
        if (val === null || val === undefined) return '';
        if (typeof val === 'boolean') return val ? 'Yes' : 'No';
        if (typeof val === 'object') return JSON.stringify(val);
        return String(val).slice(0, 32767);
      })
    );
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    ws['!cols'] = COLS.map(c => ({ wch: c.w }));
    ws['!freeze'] = { xSplit: 0, ySplit: 1 };
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  }

  function stamp() {
    return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  }

  return { export: exportReport };
})();
