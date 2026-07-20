/**
 * scanner.js — Main Contrast Scanning Orchestrator
 * WCAG 2.1 SC 1.4.3 Contrast (Minimum) Auditor
 *
 * Coordinates the full contrast audit pipeline:
 *   1. Collects auditable text elements
 *   2. Runs the contrast engine on each element
 *   3. Classifies results (PASS / FAIL / WARNING / INFO)
 *   4. Feeds findings to the overlay and sidebar
 *   5. Supports single-page scan and full-site crawl
 *   6. Handles screenshots of failing elements
 */

/* global CA_SCANNER, CA_DOM, CA_VISIBILITY, CA_XPATH, CA_SELECTOR,
          CA_COLOR_EXTRACTOR, CA_CONTRAST_CALC, CA_TEXT_CLASSIFIER,
          CA_EXCEPTION_DETECTOR, CA_CRAWLER, CA_OVERLAY, CA_SIDEBAR */

// Guard: prevent double-injection
if (window.__ca143AuditorLoaded) {
  window.__ca143AuditorLoaded.toggleSidebar();
} else {

(function () {
  'use strict';

  // ─── State ────────────────────────────────────────────────────────────────────
  let _findings      = [];
  let _isScanning    = false;
  let _sidebarOpen   = false;
  let _mutationObs   = null;
  let _mutationTimer = null;
  let _idCounter     = 0;

  const BATCH_SIZE = 80;

  // ─── ID generator ─────────────────────────────────────────────────────────────
  function _nextId() {
    return `CA143-${++_idCounter}`;
  }

  // ─── Yield to main thread ─────────────────────────────────────────────────────
  function _yield() {
    return new Promise(r => {
      if (typeof requestIdleCallback !== 'undefined') {
        requestIdleCallback(r, { timeout: 500 });
      } else {
        setTimeout(r, 0);
      }
    });
  }

  // ─── Build one finding object ─────────────────────────────────────────────────
  function _buildFinding(el, pageUrl, pageTitle) {
    // 1. Visibility check
    const visState = CA_VISIBILITY.getVisibilityState(el);
    if (!CA_VISIBILITY.isVisible(el)) {
      return null; // Skip truly hidden elements
    }

    // 2. Exception detection (logo, disabled, decorative, aria-hidden)
    const exception = CA_EXCEPTION_DETECTOR.detect(el);
    if (exception.isException) {
      return null;
    }

    // 3. Text classification (large vs normal text)
    const textInfo = CA_TEXT_CLASSIFIER.classify(el);

    // 4. Color extraction
    let colorInfo;
    try {
      colorInfo = CA_COLOR_EXTRACTOR.extract(el);
    } catch (e) {
      return null; // Cannot extract colors — skip
    }

    // 5. Contrast calculation
    let contrastInfo = { ratio: 0, L1: 0, L2: 0, luminanceFg: 0, luminanceBg: 0 };
    if (!exception.isException) {
      try {
        contrastInfo = CA_CONTRAST_CALC.contrastRatio(colorInfo.foreground, colorInfo.background);
      } catch (e) {
        return null;
      }
    }

    // 6. Result classification
    let result, severity, issueDescription, recommendation, suggestedCss;

    if (colorInfo.isWarningDueToImage || colorInfo.isWarningDueToGradient) {
      result   = 'WARNING';
      severity = 'MEDIUM';
      issueDescription = colorInfo.isWarningDueToImage
        ? 'Element is placed over a background image. Automatic contrast calculation is unreliable. Manual review required.'
        : 'Element is placed over a CSS gradient background. Contrast may vary across the element. Manual review required.';
      recommendation = 'Manually verify the contrast ratio across all parts of the element on its background image/gradient. Ensure contrast ratio meets ' + textInfo.requiredRatio + ':1 at all points.';
      suggestedCss   = '';
    } else {
      const passes = contrastInfo.ratio >= textInfo.requiredRatio;
      result   = passes ? 'PASS' : 'FAIL';
      severity = passes
        ? 'INFO'
        : (textInfo.requiredRatio === 4.5
          ? (contrastInfo.ratio < 2.0 ? 'CRITICAL' : contrastInfo.ratio < 3.0 ? 'HIGH' : 'MEDIUM')
          : (contrastInfo.ratio < 1.5 ? 'CRITICAL' : contrastInfo.ratio < 2.0 ? 'HIGH' : 'MEDIUM'));

      if (!passes) {
        issueDescription = `Text contrast ratio of ${contrastInfo.ratio}:1 fails the WCAG 2.1 SC 1.4.3 requirement of ${textInfo.requiredRatio}:1 for ${textInfo.classification.toLowerCase()} text. Foreground: ${colorInfo.foregroundHex}, Background: ${colorInfo.backgroundHex}.`;
        const suggestedFgDark  = _suggestDarkerColor(colorInfo.foreground,  colorInfo.background, textInfo.requiredRatio);
        const suggestedFgLight = _suggestLighterColor(colorInfo.foreground, colorInfo.background, textInfo.requiredRatio);
        recommendation = `Increase the text contrast ratio to at least ${textInfo.requiredRatio}:1. Consider:\n• Darker foreground: ${suggestedFgDark || 'increase darkness'}\n• Lighter background or darker text\n• Use a high-contrast color pair.`;
        suggestedCss   = `color: ${suggestedFgDark || '#000000'}; /* Suggested: ≥${textInfo.requiredRatio}:1 contrast */`;
      } else {
        issueDescription = `Text contrast ratio of ${contrastInfo.ratio}:1 meets the WCAG 2.1 SC 1.4.3 requirement of ${textInfo.requiredRatio}:1 for ${textInfo.classification.toLowerCase()} text.`;
        recommendation   = 'No action required. This element passes the contrast requirement.';
        suggestedCss     = '';
      }
    }

    // 7. Collect element metadata
    const tag     = el.tagName.toLowerCase();
    const elId    = el.id   || '';
    const elClass = [...(el.classList || [])].join(' ');
    const visText = (el.textContent || '').trim().slice(0, 200);
    const rect    = el.getBoundingClientRect();

    return {
      id:        _nextId(),
      pageUrl,
      pageTitle,
      timestamp: new Date().toISOString(),

      // Element identity
      tagName:       tag,
      elementId:     elId,
      elementClasses: elClass,
      cssSelector:   CA_SELECTOR.getCssSelector(el),
      xpath:         CA_XPATH.getXPath(el),
      domPath:       CA_SELECTOR.getDomPath(el),
      htmlSnippet:   CA_DOM.getOuterHtmlSnippet(el, 400),

      // Text
      visibleText:   visText,
      textContent:   visText,

      // Colors
      foregroundColor:  colorInfo.foregroundHex,
      backgroundColor:  colorInfo.backgroundHex,
      foregroundRGBA:   colorInfo.foreground,
      backgroundRGBA:   colorInfo.background,
      foregroundCss:    colorInfo.foregroundCss,
      backgroundCss:    colorInfo.backgroundCss,
      hasBackgroundImage: colorInfo.hasBackgroundImage,
      hasGradient:      colorInfo.hasGradient,

      // Contrast
      contrastRatio:   exception.isException ? '—' : contrastInfo.ratio,
      requiredRatio:   exception.isException ? '—' : textInfo.requiredRatio,
      luminanceFg:     contrastInfo.luminanceFg,
      luminanceBg:     contrastInfo.luminanceBg,

      // Text classification
      isLargeText:    textInfo.isLargeText,
      textSizeClass:  textInfo.classification,
      fontSizePx:     textInfo.fontSizePx,
      fontSizePt:     textInfo.fontSizePt,
      fontWeightNum:  textInfo.fontWeightNum,
      fontSizeCss:    textInfo.fontSizeCss,
      fontWeightCss:  textInfo.fontWeightCss,
      isBold:         textInfo.isBold,

      // Exception
      exceptionType:  exception.type,
      exceptionLabel: exception.label,
      exceptionReason: exception.reason,

      // Result
      result,
      severity,
      issueDescription,
      recommendation,
      suggestedCss,
      wcagCriterion:  'WCAG 2.1 SC 1.4.3',
      wcagLevel:      'AA',

      // Metadata
      visibilityState: visState,
      effectiveOpacity: colorInfo.effectiveOpacity,
      boundingRect: {
        x: Math.round(rect.left + window.scrollX),
        y: Math.round(rect.top  + window.scrollY),
        width:  Math.round(rect.width),
        height: Math.round(rect.height)
      },

      // Screenshot added later
      screenshot: null,
      screenshotFilename: null,

      // For DOM ordering
      domOrder: 0,
      element: el  // stripped before postMessage
    };
  }

  /**
   * Suggest a darker foreground color that achieves the required contrast.
   * Simple binary search darkening.
   */
  function _suggestDarkerColor(fg, bg, requiredRatio) {
    try {
      let r = fg.r, g = fg.g, b = fg.b;
      for (let step = 0; step < 30; step++) {
        r = Math.max(0, r - 8);
        g = Math.max(0, g - 8);
        b = Math.max(0, b - 8);
        const ratio = CA_CONTRAST_CALC.contrastRatio({ r, g, b }, bg).ratio;
        if (ratio >= requiredRatio) {
          return CA_CONTRAST_CALC.rgbToHex({ r, g, b });
        }
      }
      return '#000000'; // Fallback to black
    } catch (e) {
      return null;
    }
  }

  function _suggestLighterColor(fg, bg, requiredRatio) {
    try {
      let r = fg.r, g = fg.g, b = fg.b;
      for (let step = 0; step < 30; step++) {
        r = Math.min(255, r + 8);
        g = Math.min(255, g + 8);
        b = Math.min(255, b + 8);
        const ratio = CA_CONTRAST_CALC.contrastRatio({ r, g, b }, bg).ratio;
        if (ratio >= requiredRatio) {
          return CA_CONTRAST_CALC.rgbToHex({ r, g, b });
        }
      }
      return '#ffffff';
    } catch (e) {
      return null;
    }
  }

  // ─── Scan a page document ─────────────────────────────────────────────────────
  async function _scanDocument(doc, pageUrl, pageTitle, isCurrentPage) {
    const elements = CA_DOM.getAllTextElements(doc);
    const inputs   = CA_DOM.getAllInputElements(doc);
    const allEls   = [...elements, ...inputs];
    const batches  = CA_DOM.batchElements(allEls, BATCH_SIZE);
    const pageFindings = [];

    for (let bi = 0; bi < batches.length; bi++) {
      const batch = batches[bi];
      for (const el of batch) {
        if (CA_DOM.isExtensionElement(el)) continue;
        try {
          const finding = _buildFinding(el, pageUrl, pageTitle);
          if (finding) {
            finding.domOrder = _findings.length + pageFindings.length;
            pageFindings.push(finding);
            if (isCurrentPage) {
              CA_OVERLAY.addFinding(finding);
            }
          }
        } catch (e) {
          // Silently continue on individual element failure
        }
      }

      // Report progress
      const progress = Math.round(((bi + 1) / batches.length) * 100);
      CA_SIDEBAR.onScanProgress({
        progress,
        processed: Math.min((bi + 1) * BATCH_SIZE, allEls.length),
        total: allEls.length,
        message: `Scanning elements… ${Math.min((bi + 1) * BATCH_SIZE, allEls.length)} / ${allEls.length}`
      });

      await _yield();
    }

    return pageFindings;
  }

  // ─── Main scan entry point ────────────────────────────────────────────────────
  async function runScan({ crawlMode = false, maxPages = 10 } = {}) {
    if (_isScanning) {
      console.log('[CA 1.4.3] Scan in progress — stopping previous scan first.');
      stopScan();
      await new Promise(r => setTimeout(r, 200));
    }

    _isScanning = true;
    _findings   = [];
    _idCounter  = 0;

    document.querySelectorAll('.ca143-pulsing-target').forEach(el => {
      el.classList.remove('ca143-pulsing-target');
    });
    CA_SIDEBAR.onScanStart();
    CA_OVERLAY.clear();

    try {
      if (!crawlMode) {
        // ── Single Page Mode ──
        CA_SIDEBAR.onScanProgress({
          progress: 0, processed: 0, total: 0,
          message: 'Scanning current page…',
          mode: 'page'
        });

        const pageFindings = await _scanDocument(document, window.location.href, document.title, true);
        _findings = pageFindings;

      } else {
        // ── Site Crawl Mode ──
        let pageIndex = 0;

        await CA_CRAWLER.crawl({
          maxPages,
          onPageStart: (url, index, total) => {
            pageIndex = index;
            CA_SIDEBAR.onScanProgress({
              progress: Math.round((index / Math.max(total, 1)) * 90),
              processed: index,
              total,
              message: `Scanning page ${index} of ${total}: ${url}`,
              mode: 'crawl',
              currentUrl: url
            });
            CA_SIDEBAR.onCrawlPageStart({ url, index, total });
          },

          onPageComplete: async (url, doc, index, total, isCurrentPage) => {
            if (!_isScanning) return;
            const title = doc?.title || url;
            const pageFindings = await _scanDocument(doc, url, title, isCurrentPage);
            _findings.push(...pageFindings);
          },

          onPageError: (url, error) => {
            console.log(`[CA 1.4.3 Crawler] Failed: ${url}`, error.message);
          },

          onProgress: (visited, queueLen, total) => {
            CA_SIDEBAR.onScanProgress({
              progress: Math.round((visited / Math.max(total, 1)) * 90),
              processed: visited,
              total,
              message: `Scanning page ${visited} of ${total || '?'}…`,
              mode: 'crawl'
            });
          },

          onComplete: (visitedUrls) => {
            console.log(`[CA 1.4.3] Crawl done. Pages visited: ${visitedUrls.length}`);
          }
        });
      }

      // Assign final DOM order indices
      _findings.forEach((f, i) => { f.domOrder = i; });

      // Screenshot pass for FAIL/WARNING findings on current page
      CA_SIDEBAR.onScanProgress({
        progress: 92,
        processed: 0, total: 0,
        message: 'Capturing screenshots…'
      });
      await _captureScreenshots();

      _isScanning = false;
      CA_SIDEBAR.onScanComplete(_findings);
      _triggerAutoHighlightPending();

      console.log(`[CA 1.4.3] Scan complete. ${_findings.length} findings.`);
      console.log(`  FAIL: ${_findings.filter(f => f.result === 'FAIL').length}`);
      console.log(`  WARNING: ${_findings.filter(f => f.result === 'WARNING').length}`);
      console.log(`  PASS: ${_findings.filter(f => f.result === 'PASS').length}`);
      console.log(`  INFO: ${_findings.filter(f => f.result === 'INFO').length}`);

    } catch (err) {
      console.error('[CA 1.4.3 Scanner] Critical scan error:', err);
      _isScanning = false;
      CA_SIDEBAR.onScanComplete(_findings);
      _triggerAutoHighlightPending();
    }
  }

  // ─── Screenshot capture ───────────────────────────────────────────────────────
  async function _captureScreenshots() {
    const targets = _findings.filter(f =>
      (f.result === 'FAIL' || f.result === 'WARNING') &&
      f.pageUrl === window.location.href &&
      f.element &&
      document.documentElement.contains(f.element)
    );

    if (targets.length === 0) return;

    const origX = window.scrollX;
    const origY = window.scrollY;

    for (let i = 0; i < targets.length && _isScanning; i++) {
      const f = targets[i];
      try {
        f.element.scrollIntoView({ block: 'center', inline: 'center' });
        await new Promise(r => setTimeout(r, 180));

        const rect = f.element.getBoundingClientRect();
        const dataUrl = await _requestScreenshot();

        if (dataUrl) {
          const cropped = await _cropToElement(dataUrl, rect);
          if (cropped) {
            f.screenshot = cropped;
            f.screenshotFilename = `${f.id}.png`;
          }
        }
      } catch (e) {
        // Screenshot failure is non-fatal
      }
    }

    window.scrollTo(origX, origY);
  }

  function _requestScreenshot() {
    return new Promise(resolve => {
      chrome.runtime.sendMessage({ type: 'CAPTURE_VISIBLE_TAB' }, res => {
        resolve((res?.success && res?.dataUrl) ? res.dataUrl : null);
      });
    });
  }

  function _cropToElement(dataUrl, rect) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        try {
          const dpr = window.devicePixelRatio || 1;
          const pad = 20;
          const x  = Math.max(0, (rect.left - pad) * dpr);
          const y  = Math.max(0, (rect.top  - pad) * dpr);
          const w  = Math.min(img.width  - x, (rect.width  + pad * 2) * dpr);
          const h  = Math.min(img.height - y, (rect.height + pad * 2) * dpr);

          const canvas = document.createElement('canvas');
          canvas.width  = Math.max(1, w);
          canvas.height = Math.max(1, h);

          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, x, y, w, h, 0, 0, w, h);

          // Draw red/amber highlight rectangle
          const status = _findings.find(f => f.element && f.element.getBoundingClientRect().left === rect.left)?.result;
          const color = status === 'FAIL' ? 'rgba(239,68,68,0.6)' : 'rgba(245,158,11,0.6)';
          ctx.strokeStyle = color;
          ctx.lineWidth = 3;
          ctx.strokeRect(pad * dpr, pad * dpr, rect.width * dpr, rect.height * dpr);

          resolve(canvas.toDataURL('image/png'));
        } catch (e) {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  }

  // ─── Scan control ─────────────────────────────────────────────────────────────
  function stopScan() {
    _isScanning = false;
    CA_CRAWLER.abort();
    console.log('[CA 1.4.3] Scan stopped by user.');
  }

  function pauseScan() {
    CA_CRAWLER.pause();
    CA_SIDEBAR.onScanPaused();
    console.log('[CA 1.4.3] Scan paused.');
  }

  function resumeScan() {
    CA_CRAWLER.resume();
    CA_SIDEBAR.onScanResumed();
    console.log('[CA 1.4.3] Scan resumed.');
  }

  function clearResults() {
    _findings  = [];
    _idCounter = 0;
    document.querySelectorAll('.ca143-pulsing-target').forEach(el => {
      el.classList.remove('ca143-pulsing-target');
    });
    CA_OVERLAY.clear();
    CA_SIDEBAR.onClear();
  }

  // ─── Sidebar toggle ───────────────────────────────────────────────────────────
  function toggleSidebar() {
    if (_sidebarOpen) {
      CA_SIDEBAR.close();
      CA_OVERLAY.hide();
      _stopMutationObserver();
      _sidebarOpen = false;
    } else {
      CA_SIDEBAR.open();
      CA_OVERLAY.show();
      _startMutationObserver();
      _sidebarOpen = true;

      if (_findings.length === 0) {
        setTimeout(() => runScan({ crawlMode: false }), 350);
      } else {
        // Re-render existing findings overlay
        CA_OVERLAY.render(_findings.filter(f => f.element));
      }
    }
  }

  // ─── MutationObserver (SPA / dynamic content) ─────────────────────────────────
  function _startMutationObserver() {
    // SPA route change detection
    const _handleRouteChange = () => {
      if (!_isScanning && _sidebarOpen && _findings.length > 0) {
        clearTimeout(_mutationTimer);
        _mutationTimer = setTimeout(() => runScan({ crawlMode: false }), 700);
      }
    };

    window.addEventListener('popstate', _handleRouteChange);
    window.addEventListener('hashchange', _handleRouteChange);

    if (!window.__ca143HistoryPatched) {
      window.__ca143HistoryPatched = true;
      const origPush = history.pushState;
      history.pushState = function(...args) {
        origPush.apply(this, args);
        window.dispatchEvent(new Event('ca143-routechange'));
      };
      const origReplace = history.replaceState;
      history.replaceState = function(...args) {
        origReplace.apply(this, args);
        window.dispatchEvent(new Event('ca143-routechange'));
      };
    }
    window.addEventListener('ca143-routechange', _handleRouteChange);
  }

  function _stopMutationObserver() {
    if (_mutationObs) { _mutationObs.disconnect(); _mutationObs = null; }
    clearTimeout(_mutationTimer);
  }

  // ─── Public API ───────────────────────────────────────────────────────────────
  const api = {
    toggleSidebar,
    runScan,
    stopScan,
    pauseScan,
    resumeScan,
    clearResults,
    getFindingById: (id) => _findings.find(f => String(f.id) === String(id)) || null,
    getAllFindings:  ()   => _findings,
    get findings()  { return _findings; },
    get isScanning() { return _isScanning; }
  };

  let _pendingHighlightXpath = null;

  function _triggerAutoHighlightPending() {
    if (!_pendingHighlightXpath) return;
    const xpath = _pendingHighlightXpath;
    _pendingHighlightXpath = null; // consume it

    try {
      const result = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
      const el = result.singleNodeValue;
      if (el) {
        // Highlight it physically on the page
        el.classList.add('ca143-pulsing-target');
        try {
          el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
        } catch (e) {
          el.scrollIntoView(false);
        }

        // Open details in the sidebar
        const found = _findings.find(f => f.element === el);
        if (found) {
          CA_SIDEBAR.showFindingDetail(found.id);
        }
      }
    } catch (e) {
      console.log('[CA 1.4.3 AutoHighlight] Trigger error:', e.message);
    }
  }

  function _checkAutoHighlight() {
    try {
      const params = new URLSearchParams(window.location.search);
      const xpath = params.get('ca143_highlight');
      if (xpath) {
        _pendingHighlightXpath = xpath;
        // Auto-open sidebar
        setTimeout(() => {
          if (!_sidebarOpen) {
            toggleSidebar();
          }
        }, 500);
      }
    } catch (e) {
      console.log('[CA 1.4.3 AutoHighlight] Parse error:', e.message);
    }
  }

  window.__ca143AuditorLoaded = api;

  // Listen for toggle event from background.js
  document.addEventListener('ca143:toggle', toggleSidebar);

  // Run on load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _checkAutoHighlight);
  } else {
    _checkAutoHighlight();
  }

  console.log('[CA 1.4.3] Contrast Auditor loaded. Click the extension icon to start.');
})();

} // end guard
