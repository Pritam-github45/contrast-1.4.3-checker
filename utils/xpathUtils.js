/**
 * xpathUtils.js — XPath generation for DOM elements
 * WCAG 2.1 SC 1.4.3 Contrast Auditor
 */

/* global CA_XPATH */
var CA_XPATH = (function () {
  'use strict';

  /**
   * Generate an XPath expression that uniquely identifies an element.
   * @param {Element} el
   * @returns {string}
   */
  function getXPath(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return '';
    if (el === document.documentElement) return '/html';

    // If the element has a unique ID, use that for brevity and reliability
    if (el.id && document.querySelectorAll('#' + CSS.escape(el.id)).length === 1) {
      return `//*[@id="${el.id}"]`;
    }

    const parts = [];
    let node = el;

    while (node && node.nodeType === Node.ELEMENT_NODE) {
      const tag = node.tagName.toLowerCase();
      let index = 1;

      let sibling = node.previousSibling;
      while (sibling) {
        if (sibling.nodeType === Node.ELEMENT_NODE && sibling.tagName.toLowerCase() === tag) {
          index++;
        }
        sibling = sibling.previousSibling;
      }

      const hasMultipleSiblings = (() => {
        let count = 0;
        let s = node.parentElement ? node.parentElement.firstChild : null;
        while (s) {
          if (s.nodeType === Node.ELEMENT_NODE && s.tagName.toLowerCase() === tag) count++;
          s = s.nextSibling;
        }
        return count > 1;
      })();

      parts.unshift(hasMultipleSiblings ? `${tag}[${index}]` : tag);

      if (node.parentElement === document.documentElement) {
        parts.unshift('html');
        break;
      }
      node = node.parentElement;
    }

    return '/' + parts.join('/');
  }

  return { getXPath };
})();
