/**
 * sidebar.js — Sidebar injection and postMessage bridge
 * WCAG 2.1 SC 1.4.3 Contrast Auditor
 *
 * Injects the auditor sidebar as a fixed panel on the right side of the page.
 * Manages the postMessage communication channel between:
 *   - The sidebar iframe (ui/sidebar.html + dashboard.js)
 *   - The content scripts running on the host page
 */

/* global CA_SIDEBAR, CA_OVERLAY, CA_HIGHLIGHTER */
var CA_SIDEBAR = (function () {
  'use strict';

  const DEFAULT_WIDTH = 440;
  const MIN_WIDTH     = 320;
  const MAX_WIDTH     = 720;

  let _host        = null;
  let _iframe      = null;
  let _isOpen      = false;
  let _width       = DEFAULT_WIDTH;
  let _resizing    = false;
  let _resizeStartX = 0;
  let _resizeStartW = 0;
  let _origBodyStyle = {};

  // ─── Open / Close ─────────────────────────────────────────────────────────────
  function open() {
    if (_isOpen) return;

    chrome.storage.local.get(['ca143_sidebarWidth'], res => {
      _width = res.ca143_sidebarWidth || DEFAULT_WIDTH;
      _inject();
    });
  }

  function close() {
    if (!_isOpen) return;
    if (_host) _host.style.setProperty('display', 'none', 'important');
    _restoreBody();
    _isOpen = false;
    window.__ca143SidebarBridge = null;
    window.__ca143SidebarBridgeHighlight = null;
  }

  function _inject() {
    if (!_host) _buildHost();
    _host.style.setProperty('display', 'flex', 'important');
    _shrinkBody(_width);
    _isOpen = true;

    // Expose communication bridges for overlay ↔ sidebar sync
    window.__ca143SidebarBridge = {
      openFindingDetail: (findingId) => _post({ type: 'OPEN_FINDING', findingId })
    };
    window.__ca143SidebarBridgeHighlight = (findingId, on) => {
      _post({ type: on ? 'HIGHLIGHT_FINDING' : 'UNHIGHLIGHT_FINDING', findingId });
    };
  }

  // ─── Build the sidebar DOM ────────────────────────────────────────────────────
  function _buildHost() {
    _host = document.createElement('div');
    _host.id = 'ca143-sidebar-host';
    _host.setAttribute('role', 'complementary');
    _host.setAttribute('aria-label', 'WCAG 1.4.3 Contrast Auditor Sidebar');
    _host.style.cssText = [
      `position:fixed`,
      `top:0`,
      `right:0`,
      `width:${_width}px`,
      `height:100vh`,
      `z-index:2147483647`,
      `display:flex`,
      `flex-direction:row`,
      `overflow:hidden`,
      `box-shadow:-4px 0 32px rgba(0,0,0,0.22)`,
      `background:transparent`,
      `border-left:1px solid rgba(0,0,0,0.1)`
    ].map(p => p + '!important').join(';') + ';';

    // Resize handle
    const handle = document.createElement('div');
    handle.id = 'ca143-resize-handle';
    handle.setAttribute('role', 'separator');
    handle.setAttribute('aria-orientation', 'vertical');
    handle.setAttribute('aria-label', 'Drag to resize sidebar');
    handle.setAttribute('tabindex', '0');
    handle.style.cssText = [
      'width:5px',
      'height:100%',
      'cursor:col-resize',
      'background:transparent',
      'flex-shrink:0',
      'transition:background 0.15s'
    ].map(p => p + '!important').join(';') + ';';

    handle.addEventListener('mouseenter', () => { handle.style.setProperty('background', 'rgba(99,102,241,0.4)', 'important'); });
    handle.addEventListener('mouseleave', () => { if (!_resizing) handle.style.setProperty('background', 'transparent', 'important'); });

    // Sidebar iframe
    _iframe = document.createElement('iframe');
    _iframe.id = 'ca143-sidebar-frame';
    _iframe.src = chrome.runtime.getURL('ui/sidebar.html');
    _iframe.setAttribute('title', 'WCAG 1.4.3 Contrast Audit Results');
    _iframe.setAttribute('aria-label', 'Contrast audit results sidebar');
    _iframe.style.cssText = [
      'flex:1',
      'width:100%',
      'height:100%',
      'border:none',
      'background:#fff'
    ].map(p => p + '!important').join(';') + ';';

    // Message bridge
    window.addEventListener('message', _handleMessage);

    // Init handshake on load
    _iframe.addEventListener('load', () => {
      _post({ type: 'INIT', url: window.location.href, version: '1.0.0' });
    });

    _host.appendChild(handle);
    _host.appendChild(_iframe);
    document.documentElement.appendChild(_host);

    _initResize(handle);
  }

  // ─── Resize logic ─────────────────────────────────────────────────────────────
  function _initResize(handle) {
    handle.addEventListener('mousedown', e => {
      e.preventDefault();
      _resizing = true;
      _resizeStartX = e.clientX;
      _resizeStartW = _width;
      handle.style.setProperty('background', 'rgba(99,102,241,0.6)', 'important');
      document.body.style.userSelect = 'none';
    });

    handle.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft')  { _resize(_width + 20); e.preventDefault(); }
      if (e.key === 'ArrowRight') { _resize(_width - 20); e.preventDefault(); }
    });

    document.addEventListener('mousemove', e => {
      if (!_resizing) return;
      const delta = _resizeStartX - e.clientX;
      _resize(_resizeStartW + delta);
    }, { passive: true });

    document.addEventListener('mouseup', () => {
      if (_resizing) {
        _resizing = false;
        handle.style.setProperty('background', 'transparent', 'important');
        document.body.style.userSelect = '';
      }
    });
  }

  function _resize(newWidth) {
    _width = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, newWidth));
    if (_host) _host.style.setProperty('width', `${_width}px`, 'important');
    document.body.style.setProperty('margin-right', `${_width}px`, 'important');
    chrome.storage.local.set({ ca143_sidebarWidth: _width });
  }

  // ─── Body shrink / restore ────────────────────────────────────────────────────
  function _shrinkBody(width) {
    _origBodyStyle = {
      marginRight: document.body.style.marginRight,
      transition: document.body.style.transition
    };
    document.body.style.setProperty('margin-right', `${width}px`, 'important');
    document.body.style.setProperty('transition', 'margin-right 0.2s ease', 'important');
  }

  function _restoreBody() {
    document.body.style.marginRight = _origBodyStyle.marginRight || '';
    document.body.style.transition  = _origBodyStyle.transition  || '';
  }

  // ─── postMessage helpers ──────────────────────────────────────────────────────
  function _post(data) {
    _iframe?.contentWindow?.postMessage({ source: 'ca143-host', ...data }, '*');
  }

  // ─── Handle messages FROM sidebar iframe ─────────────────────────────────────
  function _handleMessage(event) {
    if (!event.data || event.data.source !== 'ca143-sidebar') return;
    const { type } = event.data;

    switch (type) {
      case 'IFRAME_READY':
        _post({ type: 'INIT', url: window.location.href, version: '1.0.0' });
        break;

      case 'RUN_SCAN':
        window.__ca143AuditorLoaded?.runScan({
          crawlMode: event.data.crawlMode,
          maxPages:  event.data.maxPages
        });
        break;

      case 'STOP_SCAN':
        window.__ca143AuditorLoaded?.stopScan();
        break;

      case 'PAUSE_SCAN':
        window.__ca143AuditorLoaded?.pauseScan();
        break;

      case 'RESUME_SCAN':
        window.__ca143AuditorLoaded?.resumeScan();
        break;

      case 'CLEAR_RESULTS':
        window.__ca143AuditorLoaded?.clearResults();
        break;

      case 'TOGGLE_OVERLAY':
        const enabled = CA_OVERLAY.toggle();
        _post({ type: 'OVERLAY_STATE', enabled });
        break;

      case 'HOVER_FINDING':
        CA_OVERLAY.highlightFinding(event.data.findingId, false);
        break;

      case 'UNHOVER_FINDING':
        if (!event.data.findingId) {
          document.querySelectorAll('.ca143-pulsing-target').forEach(el => {
            el.classList.remove('ca143-pulsing-target');
          });
        }
        CA_OVERLAY.unhighlightFinding(event.data.findingId);
        break;

      case 'CLICK_FINDING':
        document.querySelectorAll('.ca143-pulsing-target').forEach(el => {
          el.classList.remove('ca143-pulsing-target');
        });

        const findingId = event.data.findingId;
        const finding = window.__ca143AuditorLoaded?.getFindingById(findingId);
        if (!finding) break;

        // Clean URLs to compare (ignore hashes and query params for base page check)
        const currentCleanUrl = window.location.href.split('#')[0].split('?')[0];
        const findingCleanUrl = finding.pageUrl.split('#')[0].split('?')[0];

        if (currentCleanUrl !== findingCleanUrl) {
          // Navigate active tab to target page with auto-highlight query parameter
          const separator = finding.pageUrl.includes('?') ? '&' : '?';
          window.location.href = finding.pageUrl + separator + 'ca143_highlight=' + encodeURIComponent(finding.xpath);
          break;
        }

        CA_OVERLAY.highlightFinding(findingId, true);
        // Scroll to the element on the page
        if (finding.element) {
          finding.element.classList.add('ca143-pulsing-target');
          try {
            finding.element.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
          } catch (e) {
            finding.element.scrollIntoView(false);
          }
        }
        break;

      case 'CLOSE_SIDEBAR':
        window.__ca143AuditorLoaded?.toggleSidebar();
        break;

      case 'DOWNLOAD_FILE':
        chrome.runtime.sendMessage({
          type: 'DOWNLOAD_FILE',
          dataUrl: event.data.dataUrl,
          filename: event.data.filename
        });
        break;

      default:
        break;
    }
  }

  // ─── Scanner callback hooks ───────────────────────────────────────────────────
  function onScanStart() {
    _post({ type: 'SCAN_START' });
  }

  function onScanProgress(data) {
    _post({ type: 'SCAN_PROGRESS', ...data });
  }

  function onScanComplete(findings) {
    const serialized = findings.map(_serializeFinding);
    _post({ type: 'SCAN_COMPLETE', findings: serialized });
  }

  function onClear() {
    _post({ type: 'CLEARED' });
  }

  function showMutationBanner() {
    // disabled
  }

  function onCrawlPageStart(data) {
    _post({ type: 'CRAWL_PAGE_START', ...data });
  }

  function onScanPaused() {
    _post({ type: 'SCAN_PAUSED' });
  }

  function onScanResumed() {
    _post({ type: 'SCAN_RESUMED' });
  }

  // ─── Serialize finding (strip DOM element refs before postMessage) ────────────
  function _serializeFinding(f) {
    const { element, ...rest } = f;
    return {
      ...rest,
      boundingRect: f.boundingRect ? { ...f.boundingRect } : null
    };
  }

  function showFindingDetail(findingId) {
    _post({ type: 'OPEN_DETAIL', findingId });
  }

  return {
    open,
    close,
    onScanStart,
    onScanProgress,
    onScanComplete,
    onClear,
    showMutationBanner,
    onCrawlPageStart,
    onScanPaused,
    onScanResumed,
    showFindingDetail,
    get isOpen() { return _isOpen; }
  };
})();
