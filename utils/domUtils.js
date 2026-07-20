/**
 * domUtils.js — DOM traversal and auditable element utilities
 * WCAG 2.1 SC 1.4.3 Contrast Auditor
 */

/* global CA_DOM */
var CA_DOM = (function () {
  'use strict';

  /**
   * All text-bearing element selectors to audit for SC 1.4.3.
   * Covers every visible text element per the specification.
   */
  const TEXT_ELEMENT_SELECTOR = [
    'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'a', 'span', 'strong', 'em', 'b', 'i', 'u', 's', 'mark', 'small', 'abbr', 'cite', 'code', 'kbd', 'samp',
    'li', 'dt', 'dd',
    'td', 'th', 'caption',
    'label', 'legend', 'figcaption',
    'button', 'summary',
    'div', 'section', 'article', 'aside', 'main', 'nav', 'header', 'footer',
    'blockquote', 'pre',
    'address', 'time',
    'details',
    'svg text', 'svg tspan', 'svg title'
  ].join(', ');

  /** Selector for form inputs with visible text values */
  const INPUT_SELECTOR = 'input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input[type="search"], input[type="number"], input[type="password"], input:not([type]), textarea, select';

  /** Extension host element IDs — must be skipped to avoid auditing our own UI */
  const EXTENSION_HOST_IDS = ['ca143-sidebar-host', 'ca143-overlay-host'];

  /**
   * Check if an element belongs to the extension's own injected UI.
   * @param {Element} el
   * @returns {boolean}
   */
  function isExtensionElement(el) {
    if (!el) return false;
    for (const id of EXTENSION_HOST_IDS) {
      if (el.id === id || el.closest('#' + id)) return true;
    }
    return false;
  }

  /**
   * Get the visible text content of an element (direct text only, not children).
   * @param {Element} el
   * @returns {string}
   */
  function getDirectText(el) {
    let text = '';
    for (const node of el.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        text += node.textContent;
      }
    }
    return text.trim();
  }

  function hasSignificantText(el) {
    const tag = el.tagName.toLowerCase();
    
    // Ignore non-text HTML tags
    const ignoredTags = new Set(['script', 'noscript', 'style', 'iframe', 'canvas', 'br', 'hr', 'img', 'head', 'meta', 'link']);
    if (ignoredTags.has(tag)) return false;

    const direct = getDirectText(el);
    
    // For block containers, require at least 2 characters to filter out minor spacing nodes
    const blockContainers = new Set(['div', 'section', 'article', 'aside', 'main', 'nav', 'header', 'footer', 'blockquote', 'details']);
    if (blockContainers.has(tag)) {
      return direct.length >= 2;
    }

    // For inline/semantic tags, require at least 1 character of direct text
    return direct.length >= 1;
  }

  /**
   * Get all auditable text elements in a root element.
   * Returns elements in DOM order.
   * @param {Element|Document} root
   * @returns {Element[]}
   */
  function getAllTextElements(root) {
    const container = root === document ? document.body : root;
    if (!container) return [];

    const nodes = container.querySelectorAll(TEXT_ELEMENT_SELECTOR);
    const result = [];

    for (const el of nodes) {
      if (isExtensionElement(el)) continue;
      if (!hasSignificantText(el)) continue;
      result.push(el);
    }

    return result;
  }

  /**
   * Get all input/form elements for placeholder and value contrast auditing.
   * @param {Element|Document} root
   * @returns {Element[]}
   */
  function getAllInputElements(root) {
    const container = root === document ? document.body : root;
    if (!container) return [];

    const nodes = container.querySelectorAll(INPUT_SELECTOR);
    const result = [];

    for (const el of nodes) {
      if (isExtensionElement(el)) continue;
      result.push(el);
    }

    return result;
  }

  /**
   * Split an array into batches of a given size.
   * @param {Array} arr
   * @param {number} batchSize
   * @returns {Array[]}
   */
  function batchElements(arr, batchSize) {
    const batches = [];
    for (let i = 0; i < arr.length; i += batchSize) {
      batches.push(arr.slice(i, i + batchSize));
    }
    return batches;
  }

  /**
   * Get the outer HTML snippet of an element (truncated for display).
   * @param {Element} el
   * @param {number} [maxLen=300]
   * @returns {string}
   */
  function getOuterHtmlSnippet(el, maxLen = 300) {
    try {
      return (el.outerHTML || '').slice(0, maxLen);
    } catch (e) {
      return '';
    }
  }

  /**
   * Get all internal links in a document for crawling.
   * Filters out external domains, mailto, tel, javascript, pdf, image links.
   * @param {Document} doc
   * @param {string} origin — the same-origin restriction
   * @param {string} baseUrl — base URL for resolving relative links
   * @returns {string[]} — array of absolute URLs
   */
  function collectInternalLinks(doc, origin, baseUrl) {
    const links = doc.querySelectorAll('a[href]');
    const urls = new Set();

    for (const link of links) {
      try {
        const href = link.getAttribute('href');
        if (!href) continue;
        if (href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) continue;

        const absUrl = new URL(href, baseUrl).href;

        // Must be same origin
        if (!absUrl.startsWith(origin)) continue;

        // Remove hash fragment
        const cleanUrl = absUrl.split('#')[0];
        if (!cleanUrl) continue;

        // Skip binary/media files
        if (/\.(pdf|zip|tar|gz|docx?|xlsx?|pptx?|png|jpe?g|gif|svg|webp|mp4|mp3|avi|mov|exe|dmg)(\?.*)?$/i.test(cleanUrl)) continue;

        urls.add(cleanUrl);
      } catch (e) {
        // Invalid URL — skip
      }
    }

    return [...urls];
  }

  return {
    getAllTextElements,
    getAllInputElements,
    collectInternalLinks,
    isExtensionElement,
    getDirectText,
    hasSignificantText,
    batchElements,
    getOuterHtmlSnippet
  };
})();
