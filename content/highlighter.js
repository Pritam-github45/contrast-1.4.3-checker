/**
 * highlighter.js — Real-time visual overlay boxes on the audited page
 * WCAG 2.1 SC 1.4.3 Contrast Auditor
 *
 * Draws non-destructive outline boxes over every scanned text element.
 * Color-coded:  FAIL=red  WARNING=amber  PASS=green  INFO=blue
 * Badge shows the contrast ratio (e.g. "2.8:1") directly on the element.
 */

/* global CA_HIGHLIGHTER */
var CA_HIGHLIGHTER = (function () {
  'use strict';

  // Map: finding.id → { box, finding }
  const _boxes = new Map();
  let _host    = null;
  let _visible = true;

  const STATUS_STYLES = {
    FAIL:    { border: '#ef4444', bg: 'rgba(239,68,68,0.12)',    badge: '#ef4444', icon: '✕' },
    WARNING: { border: '#f59e0b', bg: 'rgba(245,158,11,0.12)',   badge: '#f59e0b', icon: '⚠' },
    PASS:    { border: '#22c55e', bg: 'rgba(34,197,94,0.08)',    badge: '#22c55e', icon: '✓' },
    INFO:    { border: '#3b82f6', bg: 'rgba(59,130,246,0.08)',   badge: '#3b82f6', icon: 'ℹ' }
  };

  // ─── Ensure host container ────────────────────────────────────────────────────
  function _ensureHost() {
    if (_host && document.documentElement.contains(_host)) return _host;

    _host = document.createElement('div');
    _host.id = 'ca143-overlay-host';
    _host.setAttribute('aria-hidden', 'true');
    _host.style.cssText = [
      'position:absolute',
      'top:0',
      'left:0',
      'width:0',
      'height:0',
      'pointer-events:none',
      'z-index:2147483644',
      'overflow:visible'
    ].map(r => r + '!important').join(';') + ';';

    // Inject styles
    const style = document.createElement('style');
    style.textContent = `
      #ca143-overlay-host .ca143-box {
        position: absolute !important;
        box-sizing: border-box !important;
        border-radius: 3px !important;
        pointer-events: auto !important;
        cursor: pointer !important;
        transition: opacity 0.15s ease !important;
        z-index: 2147483643 !important;
      }
      #ca143-overlay-host .ca143-box-fail {
        border: 2px dashed #ef4444 !important;
        background: rgba(239,68,68,0.12) !important;
        box-shadow: 0 0 0 1px rgba(239,68,68,0.3) !important;
        animation: ca143-pulse 2s infinite ease-in-out !important;
      }
      #ca143-overlay-host .ca143-box-warning {
        border: 2px dashed #f59e0b !important;
        background: rgba(245,158,11,0.12) !important;
        box-shadow: 0 0 0 1px rgba(245,158,11,0.3) !important;
        animation: ca143-pulse 2.5s infinite ease-in-out !important;
      }
      #ca143-overlay-host .ca143-box-pass {
        border: 2px solid #22c55e !important;
        background: rgba(34,197,94,0.06) !important;
      }
      #ca143-overlay-host .ca143-box-info {
        border: 2px solid #3b82f6 !important;
        background: rgba(59,130,246,0.06) !important;
      }
      #ca143-overlay-host .ca143-box-active {
        border: 4px solid #6366f1 !important;
        background: rgba(99, 102, 241, 0.25) !important;
        z-index: 2147483647 !important;
        transform: scale(1.02) !important;
        box-shadow: 0 0 0 6px rgba(99, 102, 241, 0.4), 0 0 20px rgba(99, 102, 241, 0.8) !important;
        animation: ca143-active-pulse 1.2s infinite ease-in-out !important;
      }
      @keyframes ca143-active-pulse {
        0%, 100% {
          box-shadow: 0 0 0 4px rgba(99, 102, 241, 0.4), 0 0 15px rgba(99, 102, 241, 0.6) !important;
          border-color: #6366f1 !important;
        }
        50% {
          box-shadow: 0 0 0 8px rgba(99, 102, 241, 0.6), 0 0 25px rgba(99, 102, 241, 0.9) !important;
          border-color: #f43f5e !important;
        }
      }
      .ca143-pulsing-target {
        outline: 4px solid #6366f1 !important;
        outline-offset: 3px !important;
        box-shadow: 0 0 15px rgba(99, 102, 241, 0.8) !important;
        animation: ca143-pulse-glow 1.5s infinite ease-in-out !important;
      }
      @keyframes ca143-pulse-glow {
        0%, 100% { outline-color: #6366f1; box-shadow: 0 0 10px rgba(99, 102, 241, 0.6); }
        50% { outline-color: #f43f5e; box-shadow: 0 0 25px rgba(244, 63, 148, 0.9); }
      }
      #ca143-overlay-host .ca143-badge {
        position: absolute !important;
        top: -11px !important;
        left: 0 !important;
        font-size: 9px !important;
        font-weight: 700 !important;
        font-family: 'Consolas', 'Courier New', monospace !important;
        padding: 1px 4px !important;
        border-radius: 3px !important;
        color: #fff !important;
        pointer-events: none !important;
        white-space: nowrap !important;
        line-height: 1.4 !important;
        letter-spacing: 0.3px !important;
      }
      @keyframes ca143-pulse {
        0%,100% { opacity: 0.85; }
        50% { opacity: 1; }
      }
    `;
    _host.appendChild(style);
    document.documentElement.appendChild(_host);
    return _host;
  }

  // ─── Create one box for a finding ─────────────────────────────────────────────
  function _createBox(finding) {
    const el = finding.element;
    if (!el || !document.documentElement.contains(el)) return null;

    const s = STATUS_STYLES[finding.result] || STATUS_STYLES.INFO;
    const statusClass = `ca143-box-${finding.result.toLowerCase()}`;

    const box = document.createElement('div');
    box.className = `ca143-box ${statusClass}`;
    box.dataset.findingId = finding.id;
    box.setAttribute('role', 'presentation');
    box.setAttribute('title', `${finding.result}: ${finding.contrastRatio}:1 (required ${finding.requiredRatio}:1)`);

    // Badge: ratio + icon
    const badge = document.createElement('span');
    badge.className = 'ca143-badge';
    badge.style.cssText = `background:${s.badge}!important;`;
    const ratioLabel = finding.result === 'INFO'
      ? s.icon
      : `${s.icon} ${finding.contrastRatio}:1`;
    badge.textContent = ratioLabel;
    box.appendChild(badge);

    // Events: hover and click for bidirectional sync
    box.addEventListener('mouseenter', () => {
      _activateBox(finding.id);
      window.__ca143SidebarBridgeHighlight?.(finding.id, true);
    });
    box.addEventListener('mouseleave', () => {
      _deactivateBox(finding.id);
      window.__ca143SidebarBridgeHighlight?.(finding.id, false);
    });
    box.addEventListener('click', e => {
      e.stopPropagation();
      _activateBox(finding.id);
      window.__ca143SidebarBridge?.openFindingDetail(finding.id);
    });

    return box;
  }

  // ─── Position box over element ────────────────────────────────────────────────
  function _positionBox(box, el) {
    const rect = el.getBoundingClientRect();
    const sx = window.scrollX;
    const sy = window.scrollY;

    if (rect.width === 0 || rect.height === 0) {
      // Zero-size: place a small dot at parent
      const parent = el.parentElement;
      if (parent) {
        const pr = parent.getBoundingClientRect();
        box.style.cssText += `top:${pr.top + sy}px!important;left:${pr.right + sx - 18}px!important;width:14px!important;height:14px!important;border-radius:50%!important;`;
      }
      return;
    }

    box.style.cssText += `
      top:${rect.top + sy - 1}px!important;
      left:${rect.left + sx - 1}px!important;
      width:${rect.width + 2}px!important;
      height:${rect.height + 2}px!important;
    `;
  }

  // ─── Public API ───────────────────────────────────────────────────────────────

  function add(finding) {
    if (!finding?.id || !finding.element) return;
    if (_boxes.has(finding.id)) return;

    const host = _ensureHost();
    const box  = _createBox(finding);
    if (!box) return;

    _positionBox(box, finding.element);

    if (!_visible) box.style.display = 'none';
    host.appendChild(box);
    _boxes.set(finding.id, { box, finding });
  }

  function remove(findingId) {
    const entry = _boxes.get(findingId);
    if (entry) {
      entry.box.remove();
      _boxes.delete(findingId);
    }
  }

  function clearAll() {
    _boxes.forEach(({ box }) => box.remove());
    _boxes.clear();
  }

  function setVisible(show) {
    _visible = show;
    _boxes.forEach(({ box }) => { box.style.display = show ? '' : 'none'; });
  }

  function toggleVisibility() {
    setVisible(!_visible);
    return _visible;
  }

  let _activeClickedFindingId = null;

  function _activateBox(findingId, isClick = false) {
    if (isClick) {
      _activeClickedFindingId = findingId ? String(findingId) : null;
    }
    _boxes.forEach(({ box }, id) => {
      const isCurrentHover = findingId && String(id) === String(findingId);
      const isPersistentClick = _activeClickedFindingId && String(id) === String(_activeClickedFindingId);
      box.classList.toggle('ca143-box-active', !!(isCurrentHover || isPersistentClick));
    });
  }

  function _deactivateBox(findingId) {
    if (!findingId) {
      deactivateAll();
      return;
    }
    if (_activeClickedFindingId && String(findingId) === String(_activeClickedFindingId)) return; // preserve clicked highlight
    const key = Array.from(_boxes.keys()).find(k => String(k) === String(findingId));
    if (key) {
      _boxes.get(key)?.box.classList.remove('ca143-box-active');
    }
  }

  function deactivateAll() {
    _activeClickedFindingId = null;
    _boxes.forEach(({ box }) => box.classList.remove('ca143-box-active'));
  }

  function activateHighlight(findingId, isClick = false) { _activateBox(findingId, isClick); }
  function deactivateHighlight(findingId) { _deactivateBox(findingId); }

  function repositionAll() {
    const sx = window.scrollX;
    const sy = window.scrollY;
    _boxes.forEach(({ box, finding }) => {
      const el = finding.element;
      if (!el || !document.documentElement.contains(el)) { box.style.display = 'none'; return; }
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      box.style.setProperty('top',    `${rect.top  + sy - 1}px`, 'important');
      box.style.setProperty('left',   `${rect.left + sx - 1}px`, 'important');
      box.style.setProperty('width',  `${rect.width  + 2}px`, 'important');
      box.style.setProperty('height', `${rect.height + 2}px`, 'important');
    });
  }

  let _rafId = null;
  function _scheduleReposition() {
    if (_rafId) cancelAnimationFrame(_rafId);
    _rafId = requestAnimationFrame(repositionAll);
  }

  window.addEventListener('scroll', _scheduleReposition, { passive: true });
  window.addEventListener('resize', _scheduleReposition, { passive: true });

  return {
    add,
    remove,
    clearAll,
    setVisible,
    toggleVisibility,
    activateHighlight,
    deactivateHighlight,
    deactivateAll,
    repositionAll,
    get isVisible() { return _visible; },
    get count() { return _boxes.size; }
  };
})();
