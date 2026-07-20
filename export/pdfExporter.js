/**
 * pdfExporter.js — Professional PDF Report Exporter
 * WCAG 2.1 SC 1.4.3 Contrast Auditor
 *
 * Generates a multi-page PDF report with cover page, summary, charts,
 * page-wise findings, and recommendations appendix.
 */

/* global CA143_PDF, jspdf */
var CA143_PDF = (function () {
  'use strict';

  function exportReport(findings, meta) {
    if (typeof jspdf === 'undefined' || !jspdf.jsPDF) {
      alert('PDF export requires jsPDF. Please ensure libs/jspdf.umd.min.js is loaded.');
      return;
    }

    const { jsPDF } = jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const PW = 210, PH = 297;
    const M  = 18; // margin

    const audited    = (meta.passes || 0) + (meta.fails || 0);
    const compliance = audited > 0 ? Math.round(((meta.passes || 0) / audited) * 100) : 100;
    const timestamp  = new Date(meta.timestamp).toLocaleString();
    const fails      = findings.filter(f => f.result === 'FAIL');
    const warnings   = findings.filter(f => f.result === 'WARNING');

    // ─── Color palette ────────────────────────────────────────────────────────
    const C = {
      fail:    [244, 63, 94],
      warn:    [245, 158, 11],
      pass:    [34, 197, 94],
      info:    [56, 189, 248],
      accent:  [99, 102, 241],
      accent2: [168, 85, 247],
      bg:      [13, 15, 26],
      white:   [255, 255, 255],
      gray:    [107, 114, 128],
      light:   [248, 249, 252],
      dark:    [26, 29, 46]
    };

    let y = M;

    function setFont(style, size, color) {
      doc.setFont('helvetica', style);
      doc.setFontSize(size);
      doc.setTextColor(...(color || C.dark));
    }

    function addPage() {
      doc.addPage();
      y = M;
    }

    function checkY(needed = 15) {
      if (y + needed > PH - 20) { addPage(); return true; }
      return false;
    }

    function hRule(color = [229, 231, 235]) {
      doc.setDrawColor(...color);
      doc.setLineWidth(0.3);
      doc.line(M, y, PW - M, y);
      y += 4;
    }

    // ─── Cover Page ──────────────────────────────────────────────────────────
    // Gradient background rectangle (simulate with two rects)
    doc.setFillColor(...C.accent);
    doc.roundedRect(M, M, PW - M*2, 88, 6, 6, 'F');
    doc.setFillColor(...C.accent2);
    doc.roundedRect(M + 80, M + 20, PW - M*2 - 80, 68, 6, 6, 'F');

    setFont('bold', 22, C.white);
    doc.text('WCAG 2.1 SC 1.4.3', M + 10, M + 22);
    setFont('bold', 15, C.white);
    doc.text('Contrast (Minimum) Audit Report', M + 10, M + 31);
    setFont('normal', 9, [220, 220, 255]);
    doc.text('Level AA  •  Accessibility Compliance Audit', M + 10, M + 40);

    setFont('bold', 8, [220, 220, 255]);
    doc.text('Audited URL:', M + 10, M + 52);
    setFont('normal', 7.5, C.white);
    const urlLines = doc.splitTextToSize(meta.url || 'N/A', PW - M*2 - 20);
    doc.text(urlLines.slice(0, 2), M + 10, M + 58);

    setFont('normal', 8, [220, 220, 255]);
    doc.text(`Generated: ${timestamp}`, M + 10, M + 72);
    doc.text(`Tool: Contrast Auditor v1.0.0`, M + 10, M + 78);

    y = M + 100;

    // Compliance score card
    doc.setFillColor(...C.light);
    doc.roundedRect(M, y, PW - M*2, 36, 5, 5, 'F');
    doc.setFillColor(...(compliance >= 90 ? C.pass : compliance >= 70 ? C.warn : C.fail));
    doc.roundedRect(M + 10, y + 7, ((PW - M*2 - 20) * compliance / 100), 8, 3, 3, 'F');
    doc.setFillColor(229, 231, 235);
    doc.roundedRect(M + 10, y + 7, PW - M*2 - 20, 8, 3, 3, 'S');
    setFont('bold', 11, C.dark);
    doc.text(`${compliance}%`, M + 10, y + 24);
    setFont('normal', 8, C.gray);
    doc.text('Overall Compliance Score (PASS / PASS + FAIL)', M + 28, y + 24);
    y += 44;

    // Stats row
    const cards = [
      { label: 'FAIL',     val: meta.fails,    color: C.fail },
      { label: 'WARNING',  val: meta.warnings,  color: C.warn },
      { label: 'PASS',     val: meta.passes,    color: C.pass },
      { label: 'TOTAL',    val: meta.total,     color: C.accent }
    ];
    const cw = (PW - M*2 - 8) / cards.length;
    cards.forEach((card, i) => {
      const cx = M + i * (cw + 2);
      doc.setFillColor(240, 241, 248);
      doc.roundedRect(cx, y, cw, 22, 3, 3, 'F');
      doc.setFillColor(...card.color);
      doc.roundedRect(cx, y, cw, 2.5, 1, 1, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(...card.color);
      doc.text(String(card.val ?? 0), cx + cw/2, y + 13, { align: 'center' });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...C.gray);
      doc.text(card.label, cx + cw/2, y + 19, { align: 'center' });
    });
    y += 30;

    // Info row
    setFont('normal', 8, C.gray);
    doc.text(`Pages Scanned: ${(meta.pages || []).length || 1}  |  Normal Text Threshold: 4.5:1  |  Large Text Threshold: 3:1`, M, y);
    y += 6;

    doc.setFillColor(229, 231, 235);
    doc.rect(M, y, PW - M*2, 0.3, 'F');
    y += 10;

    setFont('normal', 8, C.gray);
    doc.text('WCAG 2.1 SC 1.4.3 requires text to have a contrast ratio of at least 4.5:1 (normal text)', M, y);
    y += 5;
    doc.text('or 3:1 (large text: ≥18pt or ≥14pt bold) against its background.', M, y);
    y += 20;

    setFont('normal', 7.5, [180, 180, 180]);
    doc.text('Page 1 of ' + (Math.ceil(finds_count(findings) / 18) + 2), PW/2, PH - 10, { align: 'center' });

    // ─── Failures Section ─────────────────────────────────────────────────────
    if (fails.length > 0) {
      addPage();
      setFont('bold', 14, C.dark);
      doc.text('FAIL — Contrast Failures', M, y);
      y += 3;
      hRule(C.fail);

      for (const f of fails) {
        checkY(30);
        renderFinding(doc, f, M, y, PW, C, setFont);
        y += 28;
      }
    }

    // ─── Warnings Section ─────────────────────────────────────────────────────
    if (warnings.length > 0) {
      addPage();
      setFont('bold', 14, C.dark);
      doc.text('WARNING — Requires Manual Review', M, y);
      y += 3;
      hRule(C.warn);

      for (const f of warnings) {
        checkY(28);
        renderFinding(doc, f, M, y, PW, C, setFont);
        y += 26;
      }
    }

    // ─── Recommendations ─────────────────────────────────────────────────────
    addPage();
    setFont('bold', 14, C.dark);
    doc.text('Recommendations & Remediation Guidance', M, y);
    y += 3;
    hRule();

    setFont('bold', 11, C.dark);
    doc.text('Thresholds', M, y); y += 5;
    setFont('normal', 9, C.dark);
    doc.text('• Normal text (< 18pt or < 14pt bold): Minimum 4.5:1 contrast ratio required.', M, y); y += 5;
    doc.text('• Large text (≥ 18pt, or ≥ 14pt bold): Minimum 3:1 contrast ratio required.', M, y); y += 8;

    setFont('bold', 11, C.dark);
    doc.text('Common Remediation Strategies', M, y); y += 5;
    setFont('normal', 9, C.dark);
    [
      '1. Darken text: Use near-black (#000 to #222) text on light backgrounds.',
      '2. Lighten text: Use near-white (#fff to #ddd) text on dark backgrounds.',
      '3. Increase font size: Make text ≥ 18pt to qualify for the relaxed 3:1 threshold.',
      '4. Use bold styling: Text ≥ 14pt bold qualifies for the 3:1 threshold.',
      '5. Avoid grey-on-grey: Common CSS grey combinations (e.g. #999 on #fff = 2.85:1) fail.',
      '6. Test placeholder text: Input placeholders are often very low contrast.',
      '7. Review background images: Text over images needs guaranteed contrast at all points.',
      '8. Check hover/focus states: All interactive state colours must also meet contrast requirements.'
    ].forEach(line => {
      checkY(6);
      doc.text(line, M + 4, y); y += 5;
    });

    y += 5;
    setFont('bold', 11, C.dark);
    doc.text('WCAG 2.1 SC 1.4.3 Exceptions (Not Required to Conform)', M, y); y += 5;
    setFont('normal', 9, C.dark);
    [
      '• Incidental text: Text in inactive UI components, decorative text with no informational value.',
      '• Logo / brand text: Text that is part of a logo or brand name.',
      '• Disabled UI components: Form controls and UI with disabled attribute.',
      '• Hidden text: Text with display:none, visibility:hidden, opacity:0, or aria-hidden="true".'
    ].forEach(line => {
      checkY(6);
      doc.text(line, M + 4, y); y += 5;
    });

    y += 8;
    doc.setFillColor(...C.accent);
    doc.roundedRect(M, y, PW - M*2, 0.8, 0, 0, 'F');
    y += 5;
    setFont('normal', 8, C.gray);
    doc.text('Reference: https://www.w3.org/TR/WCAG21/#contrast-minimum', M, y); y += 5;
    doc.text('Tool: Contrast Auditor — WCAG 2.1 SC 1.4.3 v1.0.0', M, y);

    // Footer on all pages
    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...C.gray);
      doc.text(`WCAG 2.1 SC 1.4.3 Contrast Audit  |  Page ${p} of ${totalPages}  |  ${timestamp}`, PW/2, PH - 8, { align: 'center' });
    }

    doc.save(`contrast-audit-${stamp()}.pdf`);
  }

  function finds_count(arr) { return arr.filter(f => f.result === 'FAIL').length; }

  function renderFinding(doc, f, M, y, PW, C, setFont) {
    const ratio   = typeof f.contrastRatio === 'number' ? `${f.contrastRatio.toFixed(2)}:1` : String(f.contrastRatio || '—');
    const req     = `Required: ${f.requiredRatio}:1`;
    const passes  = f.result === 'PASS';

    doc.setFillColor(250, 250, 252);
    doc.roundedRect(M, y, PW - M*2, 26, 3, 3, 'F');
    doc.setDrawColor(...(f.result === 'FAIL' ? C.fail : f.result === 'WARNING' ? C.warn : C.pass));
    doc.setLineWidth(0.6);
    doc.line(M, y + 1, M, y + 25);

    // FG / BG swatches
    try {
      doc.setFillColor(...hexToRgb(f.foregroundColor || '#000'));
      doc.roundedRect(M + 3, y + 3, 8, 8, 1, 1, 'F');
      doc.setFillColor(...hexToRgb(f.backgroundColor || '#fff'));
      doc.roundedRect(M + 13, y + 3, 8, 8, 1, 1, 'F');
    } catch(e) {}

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...(f.result === 'FAIL' ? C.fail : C.warn));
    doc.text(ratio, M + 24, y + 9);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 114, 128);
    doc.text(req, M + 24, y + 14);
    doc.text(f.isLargeText ? 'Large Text' : 'Normal Text', M + 24, y + 19);

    const tagLine = `<${f.tagName || '?'}>  ${(f.visibleText || '').slice(0, 70)}`;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(26, 29, 46);
    doc.text(doc.splitTextToSize(tagLine, 100)[0], M + 55, y + 8);

    const rec = (f.recommendation || '').slice(0, 120);
    doc.setFontSize(7.5);
    doc.setTextColor(107, 114, 128);
    const recLines = doc.splitTextToSize(rec, 100);
    doc.text(recLines.slice(0, 2), M + 55, y + 14);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(180, 180, 180);
    doc.text((f.pageUrl || '').slice(0, 70), M + 55, y + 23);
  }

  function hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result
      ? [parseInt(result[1], 16), parseInt(result[2], 16), parseInt(result[3], 16)]
      : [0, 0, 0];
  }

  function stamp() {
    return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  }

  return { export: exportReport };
})();
