/**
 * jsonExporter.js — JSON Report Exporter
 * WCAG 2.1 SC 1.4.3 Contrast Auditor
 */

/* global CA143_JSON */
var CA143_JSON = (function () {
  'use strict';

  function exportReport(findings, meta) {
    const report = {
      tool:      'Contrast Auditor — WCAG 2.1 SC 1.4.3',
      version:   '1.0.0',
      generated: meta.timestamp,
      url:       meta.url,
      pages:     meta.pages || [],
      summary: {
        total:    meta.total,
        fail:     meta.fails,
        warning:  meta.warnings,
        pass:     meta.passes,
        info:     meta.infos,
        compliance: meta.total > 0
          ? Math.round(((meta.passes) / (meta.passes + meta.fails)) * 100) + '%'
          : '100%'
      },
      findings: findings.map(f => {
        const { element, ...clean } = f;
        return clean;
      })
    };

    const json = JSON.stringify(report, null, 2);
    const dataUrl = 'data:application/json;charset=utf-8,' + encodeURIComponent(json);
    window.CA143_DOWNLOAD(dataUrl, `contrast-audit-${stamp()}.json`);
  }

  function stamp() {
    return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  }

  return { export: exportReport };
})();
