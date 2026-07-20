/**
 * textClassifier.js
 * WCAG 2.1 SC 1.4.3 — Text Size & Weight Classification
 *
 * Determines whether text is "large text" under WCAG 1.4.3:
 *   • Normal text  → requires 4.5:1 contrast ratio
 *   • Large text   → requires 3:1 contrast ratio
 *
 * WCAG definition of Large Text:
 *   - At least 18pt (≈ 24px) in normal weight, OR
 *   - At least 14pt (≈ 18.67px) in bold (font-weight >= 700)
 */

/* global CA_TEXT_CLASSIFIER */
var CA_TEXT_CLASSIFIER = (function () {
  'use strict';

  /** Required contrast ratios per WCAG 2.1 SC 1.4.3 */
  const RATIO_NORMAL = 4.5;
  const RATIO_LARGE  = 3.0;

  /** Size thresholds in CSS pixels */
  const PX_LARGE_NORMAL = 24;     // 18pt ÷ 72pt/in × 96dpi ≈ 24px
  const PX_LARGE_BOLD   = 18.67;  // 14pt ÷ 72pt/in × 96dpi ≈ 18.67px

  /**
   * Parse a CSS font-size value to pixels.
   * Handles: px, pt, rem, em, % (relative to parent).
   * @param {string} fontSizeStr — computed font-size string (usually "16px")
   * @returns {number} size in px
   */
  function parseFontSizePx(fontSizeStr) {
    if (!fontSizeStr) return 16;

    const numericVal = parseFloat(fontSizeStr);
    if (isNaN(numericVal)) return 16;

    if (fontSizeStr.endsWith('px')) return numericVal;
    if (fontSizeStr.endsWith('pt')) return numericVal * (96 / 72);
    if (fontSizeStr.endsWith('rem')) {
      const rootFontSize = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      return numericVal * rootFontSize;
    }

    // Fallback: treat as px (computed styles return px)
    return numericVal;
  }

  /**
   * Parse a CSS font-weight value to a numeric weight (100–900).
   * Handles: "normal"→400, "bold"→700, numeric strings.
   * @param {string} fontWeightStr — computed font-weight string
   * @returns {number} numeric weight
   */
  function parseFontWeight(fontWeightStr) {
    if (!fontWeightStr) return 400;
    if (fontWeightStr === 'normal') return 400;
    if (fontWeightStr === 'bold')   return 700;
    if (fontWeightStr === 'bolder') return 700;
    if (fontWeightStr === 'lighter') return 300;
    const num = parseInt(fontWeightStr, 10);
    return isNaN(num) ? 400 : num;
  }

  /**
   * Determine if an element's text is "large text" under WCAG 1.4.3.
   *
   * @param {Element} el
   * @returns {{
   *   isLargeText: boolean,
   *   requiredRatio: number,
   *   fontSizePx: number,
   *   fontWeightNum: number,
   *   fontSizeCss: string,
   *   fontWeightCss: string,
   *   fontSizePt: number,
   *   classification: 'LARGE' | 'NORMAL'
   * }}
   */
  function classify(el) {
    const style = getComputedStyle(el);

    const fontSizeCss   = style.fontSize   || '16px';
    const fontWeightCss = style.fontWeight || '400';

    const fontSizePx   = parseFontSizePx(fontSizeCss);
    const fontWeightNum = parseFontWeight(fontWeightCss);
    const fontSizePt   = Math.round((fontSizePx * 72 / 96) * 100) / 100;

    const isBold = fontWeightNum >= 700;

    // WCAG large text criteria
    const isLargeText =
      fontSizePx >= PX_LARGE_NORMAL ||
      (isBold && fontSizePx >= PX_LARGE_BOLD);

    return {
      isLargeText,
      requiredRatio:  isLargeText ? RATIO_LARGE : RATIO_NORMAL,
      fontSizePx:     Math.round(fontSizePx * 100) / 100,
      fontSizePt,
      fontWeightNum,
      fontSizeCss,
      fontWeightCss,
      isBold,
      classification: isLargeText ? 'LARGE' : 'NORMAL'
    };
  }

  return {
    classify,
    parseFontSizePx,
    parseFontWeight,
    RATIO_NORMAL,
    RATIO_LARGE
  };
})();
