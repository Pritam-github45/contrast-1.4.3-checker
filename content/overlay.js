/**
 * overlay.js — Overlay manager
 * WCAG 2.1 SC 1.4.3 Contrast Auditor
 *
 * Wraps CA_HIGHLIGHTER to manage the full overlay lifecycle:
 * add findings, filter by result type, toggle visibility, sync with sidebar.
 */

/* global CA_OVERLAY, CA_HIGHLIGHTER */
var CA_OVERLAY = (function () {
  'use strict';

  let _enabled = true;

  function addFinding(finding) {
    if (!_enabled) return;
    CA_HIGHLIGHTER.add(finding);
  }

  function highlightFinding(findingId, isClick = false) {
    CA_HIGHLIGHTER.activateHighlight(findingId, isClick);
  }

  function unhighlightFinding(findingId) {
    CA_HIGHLIGHTER.deactivateHighlight(findingId);
  }

  function toggle() {
    _enabled = !_enabled;
    CA_HIGHLIGHTER.setVisible(_enabled);
    return _enabled;
  }

  function show() {
    _enabled = true;
    CA_HIGHLIGHTER.setVisible(true);
  }

  function hide() {
    _enabled = false;
    CA_HIGHLIGHTER.setVisible(false);
  }

  function clear() {
    CA_HIGHLIGHTER.clearAll();
  }

  /**
   * Render (or re-render) a set of findings on the overlay.
   * @param {Array} findings
   */
  function render(findings) {
    CA_HIGHLIGHTER.clearAll();
    for (const f of findings) {
      CA_HIGHLIGHTER.add(f);
    }
  }

  return {
    addFinding,
    highlightFinding,
    unhighlightFinding,
    toggle,
    show,
    hide,
    clear,
    render,
    get isEnabled() { return _enabled; }
  };
})();
