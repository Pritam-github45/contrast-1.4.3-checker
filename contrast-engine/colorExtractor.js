/**
 * colorExtractor.js
 * WCAG 2.1 SC 1.4.3 — Foreground & Background Color Extractor
 *
 * Resolves the actual rendered foreground and background colors of any DOM element
 * using computed styles, parent traversal, and alpha compositing.
 *
 * Handles: rgba transparency, parent background traversal, opacity inheritance,
 *          CSS gradients, background-image detection.
 */

/* global CA_COLOR_EXTRACTOR */
var CA_COLOR_EXTRACTOR = (function () {
  'use strict';

  /**
   * Parse a CSS color string (rgb/rgba) into {r,g,b,a} object.
   * Returns null if the string is transparent or unparseable.
   * @param {string} cssColor
   * @returns {{r:number, g:number, b:number, a:number}|null}
   */
  function parseCssColor(cssColor) {
    if (!cssColor || cssColor === 'transparent') return null;

    // Match rgb(r, g, b)
    const rgbMatch = cssColor.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
    if (rgbMatch) {
      return {
        r: parseInt(rgbMatch[1], 10),
        g: parseInt(rgbMatch[2], 10),
        b: parseInt(rgbMatch[3], 10),
        a: 1
      };
    }

    // Match rgba(r, g, b, a)
    const rgbaMatch = cssColor.match(/^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/i);
    if (rgbaMatch) {
      return {
        r: parseInt(rgbaMatch[1], 10),
        g: parseInt(rgbaMatch[2], 10),
        b: parseInt(rgbaMatch[3], 10),
        a: parseFloat(rgbaMatch[4])
      };
    }

    // Match hex #rrggbb or #rgb
    const hexMatch6 = cssColor.match(/^#([0-9a-f]{6})$/i);
    if (hexMatch6) {
      const hex = hexMatch6[1];
      return {
        r: parseInt(hex.slice(0,2), 16),
        g: parseInt(hex.slice(2,4), 16),
        b: parseInt(hex.slice(4,6), 16),
        a: 1
      };
    }
    const hexMatch3 = cssColor.match(/^#([0-9a-f]{3})$/i);
    if (hexMatch3) {
      const h = hexMatch3[1];
      return {
        r: parseInt(h[0]+h[0], 16),
        g: parseInt(h[1]+h[1], 16),
        b: parseInt(h[2]+h[2], 16),
        a: 1
      };
    }

    return null;
  }

  /**
   * Alpha-composite foreground color over background color.
   * Uses the Porter-Duff "over" operation.
   * @param {{r,g,b,a}} fg — foreground (may be semi-transparent)
   * @param {{r,g,b,a}} bg — background (should be fully opaque)
   * @returns {{r,g,b,a}} composited fully-opaque result
   */
  function alphaComposite(fg, bg) {
    const alpha = fg.a;
    const invAlpha = 1 - alpha;
    return {
      r: Math.round(alpha * fg.r + invAlpha * bg.r),
      g: Math.round(alpha * fg.g + invAlpha * bg.g),
      b: Math.round(alpha * fg.b + invAlpha * bg.b),
      a: 1
    };
  }

  /**
   * Walk up the DOM tree collecting background-color values.
   * Stops when an opaque (alpha=1) background is found, or at <html>.
   * @param {Element} startEl — element whose parent chain to walk
   * @returns {{r,g,b,a}} resolved opaque background color
   */
  function resolveBackgroundColor(startEl) {
    let composite = { r: 255, g: 255, b: 255, a: 1 }; // default: white
    const stack = [];

    // Collect bg colors from element upward
    let el = startEl;
    while (el && el !== document.documentElement.parentElement) {
      const style = getComputedStyle(el);
      const bgStr = style.backgroundColor;
      const parsed = parseCssColor(bgStr);

      if (parsed && parsed.a > 0) {
        stack.push(parsed);
        if (parsed.a === 1) break; // opaque — stop traversal
      }

      if (el === document.documentElement) break;
      
      let parent = el.parentElement;
      if (!parent && el.getRootNode) {
        const root = el.getRootNode();
        if (root && root.host) {
          parent = root.host;
        }
      }
      el = parent;
    }

    // Composite from bottom (outermost) up to top (innermost)
    // Start with white as the canvas
    let result = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = stack.length - 1; i >= 0; i--) {
      result = alphaComposite(stack[i], result);
    }

    return result;
  }

  /**
   * Detect if element or any ancestor has a background-image (non-gradient).
   * @param {Element} el
   * @returns {boolean}
   */
  function hasBackgroundImage(el) {
    let node = el;
    while (node && node !== document.documentElement.parentElement) {
      const bgImg = getComputedStyle(node).backgroundImage;
      if (bgImg && bgImg !== 'none' && !bgImg.startsWith('linear-gradient') && !bgImg.startsWith('radial-gradient') && !bgImg.startsWith('conic-gradient')) {
        return true;
      }
      if (node === document.documentElement) break;
      
      let parent = node.parentElement;
      if (!parent && node.getRootNode) {
        const root = node.getRootNode();
        if (root && root.host) parent = root.host;
      }
      node = parent;
    }
    return false;
  }

  /**
   * Detect if element or any ancestor has a CSS gradient background.
   * @param {Element} el
   * @returns {boolean}
   */
  function hasGradientBackground(el) {
    let node = el;
    while (node && node !== document.documentElement.parentElement) {
      const bgImg = getComputedStyle(node).backgroundImage;
      if (bgImg && (bgImg.startsWith('linear-gradient') || bgImg.startsWith('radial-gradient') || bgImg.startsWith('conic-gradient'))) {
        return true;
      }
      if (node === document.documentElement) break;
      
      let parent = node.parentElement;
      if (!parent && node.getRootNode) {
        const root = node.getRootNode();
        if (root && root.host) parent = root.host;
      }
      node = parent;
    }
    return false;
  }

  /**
   * Compute the effective opacity of an element (product of self + ancestors).
   * @param {Element} el
   * @returns {number} 0..1
   */
  function effectiveOpacity(el) {
    let opacity = 1;
    let node = el;
    while (node && node !== document.documentElement.parentElement) {
      const op = parseFloat(getComputedStyle(node).opacity);
      if (!isNaN(op)) opacity *= op;
      if (node === document.documentElement) break;

      let parent = node.parentElement;
      if (!parent && node.getRootNode) {
        const root = node.getRootNode();
        if (root && root.host) parent = root.host;
      }
      node = parent;
    }
    return opacity;
  }

  /**
   * Main entry point: extract foreground and background colors for a text element.
   *
   * @param {Element} el
   * @returns {{
   *   foreground: {r,g,b,a},
   *   background: {r,g,b,a},
   *   foregroundHex: string,
   *   backgroundHex: string,
   *   foregroundCss: string,
   *   backgroundCss: string,
   *   hasBackgroundImage: boolean,
   *   hasGradient: boolean,
   *   effectiveOpacity: number,
   *   isWarningDueToImage: boolean,
   *   isWarningDueToGradient: boolean
   * }}
   */
  function extract(el) {
    const style = getComputedStyle(el);

    // 1. Foreground (text) color — always on the element itself
    const fgRaw = parseCssColor(style.color) || { r: 0, g: 0, b: 0, a: 1 };

    // 2. Effective opacity
    const opacity = effectiveOpacity(el);

    // Apply opacity to foreground alpha
    const fg = { ...fgRaw, a: fgRaw.a * opacity };

    // 3. Background: walk up DOM tree
    const bg = resolveBackgroundColor(el);

    // 4. If fg has alpha < 1, composite it over bg
    const finalFg = fg.a < 1 ? alphaComposite(fg, bg) : { r: fg.r, g: fg.g, b: fg.b, a: 1 };

    // 5. Detect background image / gradient
    const bgImage = hasBackgroundImage(el);
    const bgGradient = hasGradientBackground(el);

    return {
      foreground: finalFg,
      background: bg,
      foregroundHex: CA_CONTRAST_CALC.rgbToHex(finalFg),
      backgroundHex: CA_CONTRAST_CALC.rgbToHex(bg),
      foregroundCss: CA_CONTRAST_CALC.rgbaToCss(fg),
      backgroundCss: CA_CONTRAST_CALC.rgbaToCss(bg),
      hasBackgroundImage: bgImage,
      hasGradient: bgGradient,
      effectiveOpacity: Math.round(opacity * 100) / 100,
      isWarningDueToImage: bgImage,
      isWarningDueToGradient: bgGradient
    };
  }

  return {
    extract,
    parseCssColor,
    alphaComposite,
    resolveBackgroundColor,
    hasBackgroundImage,
    hasGradientBackground,
    effectiveOpacity
  };
})();
