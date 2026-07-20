/**
 * contrastCalculator.js
 * Official WCAG 2.1 Relative Luminance and Contrast Ratio implementation.
 * Reference: https://www.w3.org/TR/WCAG21/#dfn-relative-luminance
 *            https://www.w3.org/TR/WCAG21/#dfn-contrast-ratio
 *
 * This module NEVER estimates. It implements the exact mathematical formula
 * defined in the WCAG specification.
 */

/* global CA_CONTRAST_CALC */
var CA_CONTRAST_CALC = (function () {
  'use strict';

  /**
   * Convert a single 8-bit sRGB channel value (0–255) to linear light component.
   * Applies the sRGB inverse companding (gamma correction reversal).
   * @param {number} val8bit — integer 0..255
   * @returns {number} linear light value 0..1
   */
  function channelToLinear(val8bit) {
    const c = val8bit / 255;
    return c <= 0.04045
      ? c / 12.92
      : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  /**
   * Compute WCAG 2.1 relative luminance of an RGB color.
   * @param {number} r — red   0..255
   * @param {number} g — green 0..255
   * @param {number} b — blue  0..255
   * @returns {number} relative luminance 0..1
   */
  function relativeLuminance(r, g, b) {
    const R = channelToLinear(r);
    const G = channelToLinear(g);
    const B = channelToLinear(b);
    return 0.2126 * R + 0.7152 * G + 0.0722 * B;
  }

  /**
   * Compute WCAG 2.1 contrast ratio between two RGB colors.
   * The formula is: (L1 + 0.05) / (L2 + 0.05) where L1 >= L2.
   * @param {{r,g,b}} color1
   * @param {{r,g,b}} color2
   * @returns {{ ratio: number, L1: number, L2: number }}
   */
  function contrastRatio(color1, color2) {
    const lum1 = relativeLuminance(color1.r, color1.g, color1.b);
    const lum2 = relativeLuminance(color2.r, color2.g, color2.b);

    const lighter = Math.max(lum1, lum2);
    const darker  = Math.min(lum1, lum2);

    const ratio = (lighter + 0.05) / (darker + 0.05);

    return {
      ratio: Math.round(ratio * 100) / 100,   // 2 decimal places
      L1: Math.round(lighter * 10000) / 10000,
      L2: Math.round(darker  * 10000) / 10000,
      luminanceFg: Math.round(lum1 * 10000) / 10000,
      luminanceBg: Math.round(lum2 * 10000) / 10000
    };
  }

  /**
   * Format a contrast ratio for display.
   * @param {number} ratio
   * @returns {string} e.g. "4.52 : 1"
   */
  function formatRatio(ratio) {
    return `${ratio.toFixed(2)} : 1`;
  }

  /**
   * Convert an RGB object to a hex string.
   * @param {{r,g,b}} color
   * @returns {string} e.g. "#1a2b3c"
   */
  function rgbToHex(color) {
    const toHex = n => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0');
    return `#${toHex(color.r)}${toHex(color.g)}${toHex(color.b)}`;
  }

  /**
   * Convert an RGBA object to CSS rgba() string.
   * @param {{r,g,b,a}} color
   * @returns {string}
   */
  function rgbaToCss(color) {
    const r = Math.round(color.r);
    const g = Math.round(color.g);
    const b = Math.round(color.b);
    const a = typeof color.a === 'number' ? color.a : 1;
    return a === 1
      ? `rgb(${r}, ${g}, ${b})`
      : `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
  }

  return {
    relativeLuminance,
    contrastRatio,
    formatRatio,
    rgbToHex,
    rgbaToCss,
    channelToLinear
  };
})();
