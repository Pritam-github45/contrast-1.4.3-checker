/**
 * visibilityUtils.js — Element visibility checking
 * WCAG 2.1 SC 1.4.3 Contrast Auditor
 */

/* global CA_VISIBILITY */
var CA_VISIBILITY = (function () {
  'use strict';

  /**
   * Check if an element is visually rendered and in the viewport tree.
   * Returns false for truly hidden elements; true for off-screen but rendered elements.
   * (Off-screen elements still need contrast auditing — they may be keyboard accessible.)
   *
   * @param {Element} el
   * @returns {boolean}
   */
  function isVisible(el) {
    if (!el || !el.isConnected) return false;

    // Check display, visibility, and opacity up the parent chain
    let node = el;
    while (node && node !== document.documentElement.parentElement) {
      const s = getComputedStyle(node);
      if (s.display === 'none') return false;
      if (s.visibility === 'hidden') return false;
      
      const op = parseFloat(s.opacity);
      if (!isNaN(op) && op === 0) return false;

      if (node === document.documentElement) break;
      node = node.parentElement;
    }

    // Check clip/clip-path hiding techniques on the element itself
    const style = getComputedStyle(el);
    if (style.clipPath === 'inset(100%)') return false;
    if (style.clip === 'rect(0px, 0px, 0px, 0px)') return false;

    return true;
  }

  /**
   * Get the visibility state as a descriptive string.
   * @param {Element} el
   * @returns {string}
   */
  function getVisibilityState(el) {
    if (!el) return 'unknown';
    const style = getComputedStyle(el);

    if (style.display === 'none') return 'display:none';
    if (style.visibility === 'hidden') return 'visibility:hidden';

    const opacity = parseFloat(style.opacity);
    if (!isNaN(opacity) && opacity === 0) return 'opacity:0';

    if (el.getAttribute('aria-hidden') === 'true') return 'aria-hidden';

    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return 'zero-size';

    return 'visible';
  }

  /**
   * Check if an element has zero-size bounding box.
   * @param {Element} el
   * @returns {boolean}
   */
  function isZeroSize(el) {
    try {
      const rect = el.getBoundingClientRect();
      return rect.width === 0 && rect.height === 0;
    } catch (e) {
      return false;
    }
  }

  return {
    isVisible,
    getVisibilityState,
    isZeroSize
  };
})();
