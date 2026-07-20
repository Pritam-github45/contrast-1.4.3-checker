# WCAG 2.1 SC 1.4.3 — Contrast Auditor
## Professional Chrome Extension for Contrast Compliance Auditing

![Version](https://img.shields.io/badge/version-1.0.0-6366f1)
![WCAG](https://img.shields.io/badge/WCAG-2.1%20SC%201.4.3-22c55e)
![Level AA](https://img.shields.io/badge/Level-AA-f59e0b)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-3b82f6)

---

## Overview

A production-ready Chrome Extension dedicated exclusively to evaluating **WCAG 2.1 Success Criterion 1.4.3 – Contrast (Minimum)** compliance. Built for accessibility professionals, government website auditors (GIGW), QA engineers, and organizations performing WCAG/GIGW compliance audits.

---

## WCAG 2.1 SC 1.4.3 Requirements

| Text Type | Minimum Ratio | Size Threshold |
|---|---|---|
| **Normal Text** | **4.5:1** | < 18pt (< 24px) regular |
| **Large Text** | **3:1** | ≥ 18pt (≥ 24px), OR ≥ 14pt bold (≥ 18.5px bold) |

### Exceptions (not required to conform)
- Logotypes / brand name text
- Decorative text (no informational value)
- Disabled UI components
- Hidden text (display:none, visibility:hidden, opacity:0, aria-hidden)
- Text in images / background images

---

## Features

### Scanning
- ✅ Scans ALL visible text elements (p, h1–h6, a, span, button, label, td, th, nav, header, footer, li, div with direct text, SVG text, etc.)
- ✅ Handles transparent/semi-transparent colors with alpha compositing
- ✅ Parent background traversal for inherited backgrounds
- ✅ Detects CSS gradients (marks as WARNING — manual review required)
- ✅ Detects background images (marks as WARNING)
- ✅ WCAG 1.4.3 exception detection (logos, disabled, decorative, hidden)
- ✅ Large vs Normal text classification per WCAG specification
- ✅ Full-site BFS crawler (10, 25, 50, 100, unlimited pages)
- ✅ Pause / Resume / Cancel crawl
- ✅ SPA / dynamic content support (MutationObserver + history patch)
- ✅ Screenshot capture with highlighted element evidence

### UI
- ✅ Right-side fixed sidebar panel (resizable, 320–720px)
- ✅ Welcome screen with scan options
- ✅ Live compliance score (%)
- ✅ FAIL / WARNING / PASS / INFO counts
- ✅ SVG pie chart + bar chart
- ✅ Average contrast ratio, pages scanned, pages failed, scan time
- ✅ Red/Amber/Green page overlay boxes with ratio badges
- ✅ Filter by status (FAIL/WARNING/PASS/INFO) + element category
- ✅ Search by text, tag, XPath, CSS selector, URL
- ✅ Sort by ratio (worst first), DOM order, element type, status
- ✅ Color swatches inline in findings list
- ✅ Detail panel: contrast gauge, color pair preview, typography, XPath, DOM path, recommendation, suggested CSS
- ✅ Bidirectional sync: hover sidebar → highlight page, hover page → highlight sidebar
- ✅ Dark / Light / High-Contrast theme support

### Export
- ✅ **JSON** — Complete machine-readable report
- ✅ **CSV** — 37 columns with all contrast data
- ✅ **HTML** — Self-contained interactive report with color swatches, filter buttons
- ✅ **XLSX** — 7-sheet Excel workbook (Summary, All Findings, Failures, Warnings, Passed, Page Summary, Statistics)
- ✅ **PDF** — Professional multi-page report with cover page, compliance bar, color swatches, recommendations

---

## Installation

### Prerequisites

1. Download vendor libraries and place in `libs/`:
   - **SheetJS (XLSX)**: Download `xlsx.full.min.js` from https://cdn.jsdelivr.net/npm/xlsx/dist/xlsx.full.min.js
   - **jsPDF**: Download `jspdf.umd.min.js` from https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js

2. Place both files in `f:\ERTL_GIGW\GIGW-14TH\libs\`

### Load Extension in Chrome

1. Open Chrome → navigate to `chrome://extensions/`
2. Enable **Developer Mode** (toggle, top right)
3. Click **Load unpacked**
4. Select the folder: `f:\ERTL_GIGW\GIGW-14TH`
5. The extension will appear with a purple "C" icon

### Usage

1. Navigate to any website
2. Click the **Contrast Auditor** icon in the Chrome toolbar
3. The sidebar opens and a scan begins automatically
4. Review findings — RED boxes = failures, AMBER = warnings, GREEN = pass
5. Click any finding for detailed analysis
6. Export report in your preferred format

---

## File Structure

```
GIGW-14TH/
├── manifest.json                         # Chrome Extension Manifest V3
├── background/
│   └── background.js                     # Service Worker (inject, screenshot, download)
├── contrast-engine/
│   ├── colorExtractor.js                 # RGBA extraction, parent traversal, alpha compositing
│   ├── contrastCalculator.js             # WCAG relative luminance + contrast ratio formula
│   ├── textClassifier.js                 # Large text detection (18pt / 14pt bold)
│   └── exceptionDetector.js              # WCAG 1.4.3 exception detection
├── crawler/
│   └── siteCrawler.js                    # BFS site crawler with pause/resume/abort
├── content/
│   ├── highlighter.js                    # Page overlay boxes with ratio badges
│   ├── overlay.js                        # Overlay lifecycle manager
│   ├── sidebar.js                        # Sidebar injection + postMessage bridge
│   └── scanner.js                        # Main audit orchestrator
├── utils/
│   ├── domUtils.js                       # Element collection, link harvesting, batching
│   ├── xpathUtils.js                     # XPath generation
│   ├── selectorUtils.js                  # CSS selector + DOM path generation
│   └── visibilityUtils.js                # Element visibility checking
├── ui/
│   ├── sidebar.html                      # Sidebar HTML structure
│   ├── sidebar.css                       # Full UI stylesheet (dark/light/high-contrast)
│   └── dashboard.js                      # UI controller, charts, filters, detail panel
├── export/
│   ├── jsonExporter.js                   # JSON report
│   ├── csvExporter.js                    # CSV report (37 columns)
│   ├── xlsxExporter.js                   # Excel workbook (7 sheets)
│   ├── htmlExporter.js                   # Interactive HTML report
│   └── pdfExporter.js                    # Professional PDF report
├── libs/                                 # ← ADD vendor files here
│   ├── xlsx.full.min.js                  # SheetJS (for XLSX export)
│   └── jspdf.umd.min.js                  # jsPDF (for PDF export)
└── assets/
    └── icons/
        ├── icon16.png
        ├── icon32.png
        ├── icon48.png
        └── icon128.png
```

---

## Technical Details

### Contrast Formula (WCAG 2.1)

```
Relative Luminance L = 0.2126 * R_lin + 0.7152 * G_lin + 0.0722 * B_lin
  where: c_lin = c/12.92            if c ≤ 0.04045
         c_lin = ((c+0.055)/1.055)^2.4  if c > 0.04045
         c = channel_value / 255

Contrast Ratio = (L1 + 0.05) / (L2 + 0.05)  where L1 ≥ L2
```

### Large Text Definition

| Condition | Threshold |
|---|---|
| Regular weight | ≥ 18pt (≈ 24px at 96dpi) |
| Bold (weight ≥ 700) | ≥ 14pt (≈ 18.67px at 96dpi) |

### Color Extraction Pipeline

1. Extract `computedStyle.color` → parse RGBA
2. Extract `computedStyle.backgroundColor` → if transparent, walk up DOM
3. Apply Porter-Duff "over" alpha compositing
4. Multiply effective opacity from element and all ancestors
5. Detect `backgroundImage` — gradients → WARNING, images → WARNING

---

## Result Classifications

| Result | Meaning |
|---|---|
| **FAIL** | Contrast ratio below threshold (critical/high/medium severity) |
| **WARNING** | Background image or gradient detected — manual review required |
| **PASS** | Contrast ratio meets WCAG 1.4.3 requirement |
| **INFO** | WCAG exception applies (logo, disabled, hidden, decorative) |

---

## Standards Reference

- **WCAG 2.1 SC 1.4.3**: https://www.w3.org/TR/WCAG21/#contrast-minimum
- **Relative Luminance**: https://www.w3.org/TR/WCAG21/#dfn-relative-luminance
- **Contrast Ratio**: https://www.w3.org/TR/WCAG21/#dfn-contrast-ratio
- **GIGW Guidelines**: Government of India Web Guidelines 3.0

---

*Contrast Auditor v1.0.0 — ERTL Accessibility Team*
