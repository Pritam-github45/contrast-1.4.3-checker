/**
 * exceptionDetector.js
 * WCAG 2.1 SC 1.4.3 — Exception Detection
 *
 * Detects elements that are explicitly EXEMPT from the 1.4.3 contrast requirement:
 *
 *   1. LOGO / BRAND TEXT — Text that is part of a logo or brand name
 *   2. DECORATIVE TEXT   — Text that is purely decorative with no informational value
 *   3. DISABLED CONTROLS — Inactive/disabled UI components
 *   4. HIDDEN TEXT       — Text not visible to users (display:none, visibility:hidden, opacity:0, aria-hidden)
 *   5. INCIDENTAL TEXT   — Text in photos or images of text (background image)
 *
 * Each detected exception returns an {type, label, reason} object.
 * Elements with exceptions are classified as INFO instead of PASS/FAIL.
 */

/* global CA_EXCEPTION_DETECTOR */
var CA_EXCEPTION_DETECTOR = (function () {
  'use strict';

  /** Exception type constants */
  const EXCEPTIONS = {
    LOGO:       'LOGO',
    DECORATIVE: 'DECORATIVE',
    DISABLED:   'DISABLED',
    HIDDEN:     'HIDDEN',
    INCIDENTAL: 'INCIDENTAL'
  };

  /**
   * Check if an element is hidden from accessibility tree and visual users.
   * @param {Element} el
   * @returns {{ isException: boolean, type: string|null, reason: string|null }}
   */
  function checkHidden(el) {
    const style = getComputedStyle(el);

    if (style.display === 'none') {
      return { isException: true, type: EXCEPTIONS.HIDDEN, reason: 'Element is display:none — not visible to any user.' };
    }
    if (style.visibility === 'hidden') {
      return { isException: true, type: EXCEPTIONS.HIDDEN, reason: 'Element is visibility:hidden — not rendered.' };
    }
    const opacity = parseFloat(style.opacity);
    if (!isNaN(opacity) && opacity === 0) {
      return { isException: true, type: EXCEPTIONS.HIDDEN, reason: 'Element has opacity:0 — visually invisible.' };
    }
    if (el.getAttribute('aria-hidden') === 'true') {
      return { isException: true, type: EXCEPTIONS.HIDDEN, reason: 'Element has aria-hidden="true" — hidden from assistive technologies.' };
    }

    return { isException: false, type: null, reason: null };
  }

  /**
   * Check if an element is a disabled UI control.
   * @param {Element} el
   * @returns {{ isException: boolean, type: string|null, reason: string|null }}
   */
  function checkDisabled(el) {
    const tag = el.tagName.toLowerCase();
    const interactiveTags = ['input', 'button', 'select', 'textarea', 'option', 'optgroup', 'fieldset', 'a'];

    if (interactiveTags.includes(tag)) {
      if (el.disabled || el.hasAttribute('disabled')) {
        return { isException: true, type: EXCEPTIONS.DISABLED, reason: 'Disabled form control — WCAG 1.4.3 explicitly exempts disabled UI components.' };
      }
      if (el.getAttribute('aria-disabled') === 'true') {
        return { isException: true, type: EXCEPTIONS.DISABLED, reason: 'aria-disabled="true" — control is presented as disabled.' };
      }
    }

    // Check for common CSS-disabled patterns
    const style = getComputedStyle(el);
    if (style.pointerEvents === 'none' && style.cursor === 'default') {
      const classList = el.className || '';
      if (/disabled|inactive|muted/i.test(classList)) {
        return { isException: true, type: EXCEPTIONS.DISABLED, reason: 'Element appears visually disabled (pointer-events:none + disabled class name).' };
      }
    }

    return { isException: false, type: null, reason: null };
  }

  /**
   * Check if an element is part of a logo or brand name.
   * Uses heuristics: proximity to <header>, class/id patterns, role="img".
   * @param {Element} el
   * @returns {{ isException: boolean, type: string|null, reason: string|null }}
   */
  function checkLogo(el) {
    // role="img" on a text element indicates decorative/logo use
    if (el.getAttribute('role') === 'img') {
      return { isException: true, type: EXCEPTIONS.LOGO, reason: 'Element has role="img" — treated as image, exempt from contrast requirement.' };
    }

    // Check own class/id for logo/brand keywords
    const ownClass = (el.className || '').toLowerCase();
    const ownId = (el.id || '').toLowerCase();
    const logoPattern = /\b(logo|brand|trademark|wordmark|site-?name|org-?name|company-?name)\b/;

    if (logoPattern.test(ownClass) || logoPattern.test(ownId)) {
      return { isException: true, type: EXCEPTIONS.LOGO, reason: 'Element class/id contains logo or brand keyword — exempt from contrast requirement per WCAG 1.4.3.' };
    }

    // Check parent elements (up to 3 levels) for logo patterns
    let ancestor = el.parentElement;
    for (let i = 0; i < 3 && ancestor; i++) {
      const ancClass = (ancestor.className || '').toLowerCase();
      const ancId    = (ancestor.id || '').toLowerCase();
      const ancRole  = (ancestor.getAttribute('role') || '').toLowerCase();

      if (logoPattern.test(ancClass) || logoPattern.test(ancId)) {
        return { isException: true, type: EXCEPTIONS.LOGO, reason: `Ancestor <${ancestor.tagName.toLowerCase()}> has logo/brand class — text is part of brand identity, exempt from contrast requirement.` };
      }
      if (ancRole === 'img') {
        return { isException: true, type: EXCEPTIONS.LOGO, reason: `Ancestor has role="img" — treated as an image.` };
      }

      ancestor = ancestor.parentElement;
    }

    // Check if element is an actual image
    const tag = el.tagName.toLowerCase();
    if (tag === 'img' || tag === 'svg') {
      return { isException: true, type: EXCEPTIONS.LOGO, reason: 'Element is an image/SVG — not subject to text contrast requirements.' };
    }

    return { isException: false, type: null, reason: null };
  }

  /**
   * Check if text is decorative (no meaningful content).
   * @param {Element} el
   * @returns {{ isException: boolean, type: string|null, reason: string|null }}
   */
  function checkDecorative(el) {
    // aria-label="" or aria-labelledby pointing to empty = purely decorative
    if (el.getAttribute('aria-label') === '' && el.getAttribute('role') === 'presentation') {
      return { isException: true, type: EXCEPTIONS.DECORATIVE, reason: 'Element has empty aria-label and role="presentation" — purely decorative.' };
    }
    if (el.getAttribute('role') === 'presentation' || el.getAttribute('role') === 'none') {
      return { isException: true, type: EXCEPTIONS.DECORATIVE, reason: 'Element has role="presentation" or role="none" — treated as decorative.' };
    }

    // Check for zero-size text (font-size: 0 is sometimes used for decorative text)
    const style = getComputedStyle(el);
    const fontSize = parseFloat(style.fontSize);
    if (!isNaN(fontSize) && fontSize === 0) {
      return { isException: true, type: EXCEPTIONS.DECORATIVE, reason: 'Element has font-size:0 — text is not visible.' };
    }

    return { isException: false, type: null, reason: null };
  }

  /**
   * Master exception check — runs all checks in priority order.
   * Returns the FIRST matching exception, or a "no exception" result.
   *
   * @param {Element} el
   * @returns {{
   *   isException: boolean,
   *   type: string|null,
   *   label: string|null,
   *   reason: string|null
   * }}
   */
  function detect(el) {
    const labels = {
      [EXCEPTIONS.HIDDEN]:     'Hidden Text',
      [EXCEPTIONS.DISABLED]:   'Disabled Control',
      [EXCEPTIONS.LOGO]:       'Logo / Brand Name',
      [EXCEPTIONS.DECORATIVE]: 'Decorative Text',
      [EXCEPTIONS.INCIDENTAL]: 'Incidental / Image Text'
    };

    // Check in order of WCAG exception priority
    const checks = [
      checkHidden(el),
      checkDisabled(el),
      checkLogo(el),
      checkDecorative(el)
    ];

    for (const check of checks) {
      if (check.isException) {
        return {
          ...check,
          label: labels[check.type] || check.type
        };
      }
    }

    return { isException: false, type: null, label: null, reason: null };
  }

  return {
    detect,
    checkHidden,
    checkDisabled,
    checkLogo,
    checkDecorative,
    EXCEPTIONS
  };
})();
