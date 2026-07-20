/**
 * selectorUtils.js — CSS Selector & DOM Path generation
 * WCAG 2.1 SC 1.4.3 Contrast Auditor
 */

/* global CA_SELECTOR */
var CA_SELECTOR = (function () {
  'use strict';

  /**
   * Generate a unique CSS selector for an element.
   * Prefers ID-based selectors, falls back to tag+class+nth-child chain.
   * @param {Element} el
   * @returns {string}
   */
  function getCssSelector(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return '';
    if (el === document.documentElement) return 'html';

    // If element has a unique ID, use it
    if (el.id) {
      const escaped = CSS.escape(el.id);
      if (document.querySelectorAll('#' + escaped).length === 1) {
        return '#' + escaped;
      }
    }

    const parts = [];
    let node = el;

    while (node && node !== document.documentElement && node.nodeType === Node.ELEMENT_NODE) {
      let selector = node.tagName.toLowerCase();

      if (node.id) {
        selector = '#' + CSS.escape(node.id);
        parts.unshift(selector);
        break;
      }

      // Add classes (limit to first 2 meaningful classes)
      if (node.classList && node.classList.length > 0) {
        const classes = [...node.classList]
          .filter(c => !/^(hover|focus|active|js-|is-|has-)/.test(c))
          .slice(0, 2);
        if (classes.length > 0) {
          selector += '.' + classes.map(c => CSS.escape(c)).join('.');
        }
      }

      // Add nth-child if needed for uniqueness
      if (node.parentElement) {
        const siblings = [...node.parentElement.children].filter(s => s.tagName === node.tagName);
        if (siblings.length > 1) {
          const idx = siblings.indexOf(node) + 1;
          selector += `:nth-of-type(${idx})`;
        }
      }

      parts.unshift(selector);
      node = node.parentElement;
    }

    return parts.join(' > ');
  }

  /**
   * Generate a readable DOM path (tag names only) for an element.
   * @param {Element} el
   * @returns {string} e.g. "html > body > main > section > p"
   */
  function getDomPath(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return '';

    const parts = [];
    let node = el;

    while (node && node.nodeType === Node.ELEMENT_NODE) {
      parts.unshift(node.tagName.toLowerCase());
      if (node === document.documentElement) break;
      node = node.parentElement;
    }

    return parts.join(' > ');
  }

  return { getCssSelector, getDomPath };
})();
