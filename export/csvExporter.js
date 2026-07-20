/**
 * csvExporter.js — CSV Report Exporter
 * WCAG 2.1 SC 1.4.3 Contrast Auditor
 */

/* global CA143_CSV */
var CA143_CSV = (function () {
  'use strict';

  const COLUMNS = [
    { key: 'id',              label: 'Finding ID' },
    { key: 'result',          label: 'Result' },
    { key: 'severity',        label: 'Severity' },
    { key: 'contrastRatio',   label: 'Contrast Ratio' },
    { key: 'requiredRatio',   label: 'Required Ratio' },
    { key: 'pageUrl',         label: 'Page URL' },
    { key: 'pageTitle',       label: 'Page Title' },
    { key: 'tagName',         label: 'Element Tag' },
    { key: 'elementId',       label: 'Element ID' },
    { key: 'elementClasses',  label: 'Element Classes' },
    { key: 'visibleText',     label: 'Visible Text' },
    { key: 'foregroundColor', label: 'Foreground Color' },
    { key: 'backgroundColor', label: 'Background Color' },
    { key: 'foregroundCss',   label: 'Foreground CSS' },
    { key: 'backgroundCss',   label: 'Background CSS' },
    { key: 'isLargeText',     label: 'Is Large Text' },
    { key: 'textSizeClass',   label: 'Text Size Class' },
    { key: 'fontSizePx',      label: 'Font Size (px)' },
    { key: 'fontSizePt',      label: 'Font Size (pt)' },
    { key: 'fontWeightNum',   label: 'Font Weight' },
    { key: 'isBold',          label: 'Is Bold' },
    { key: 'hasBackgroundImage', label: 'Background Image' },
    { key: 'hasGradient',     label: 'Has Gradient' },
    { key: 'exceptionType',   label: 'Exception Type' },
    { key: 'exceptionLabel',  label: 'Exception Label' },
    { key: 'issueDescription',label: 'Issue Description' },
    { key: 'recommendation',  label: 'Recommendation' },
    { key: 'suggestedCss',    label: 'Suggested CSS' },
    { key: 'cssSelector',     label: 'CSS Selector' },
    { key: 'xpath',           label: 'XPath' },
    { key: 'domPath',         label: 'DOM Path' },
    { key: 'visibilityState', label: 'Visibility' },
    { key: 'effectiveOpacity',label: 'Opacity' },
    { key: 'wcagCriterion',   label: 'WCAG Criterion' },
    { key: 'wcagLevel',       label: 'WCAG Level' },
    { key: 'timestamp',       label: 'Timestamp' }
  ];

  function exportReport(findings, meta) {
    const header = COLUMNS.map(c => `"${c.label}"`).join(',');
    const rows = findings.map(f =>
      COLUMNS.map(col => {
        let val = f[col.key];
        if (val === null || val === undefined) val = '';
        if (typeof val === 'boolean') val = val ? 'Yes' : 'No';
        if (typeof val === 'object') val = JSON.stringify(val);
        return '"' + String(val).replace(/"/g, '""').slice(0, 2000) + '"';
      }).join(',')
    );

    const csv = '\uFEFF' + [header, ...rows].join('\r\n');
    const dataUrl = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
    window.CA143_DOWNLOAD(dataUrl, `contrast-audit-${stamp()}.csv`);
  }

  function stamp() {
    return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  }

  return { export: exportReport };
})();
