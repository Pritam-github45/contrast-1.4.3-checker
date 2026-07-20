/**
 * siteCrawler.js — BFS Site Crawler
 * WCAG 2.1 SC 1.4.3 Contrast Auditor
 *
 * Crawls the current website starting from the active URL.
 * Discovers internal links via BFS, loads each page in a hidden iframe,
 * and yields each document for contrast scanning.
 */

/* global CA_CRAWLER, CA_DOM */
var CA_CRAWLER = (function () {
  'use strict';

  // Crawl state
  let _aborted  = false;
  let _paused   = false;
  let _pausePromise = null;
  let _pauseResolve = null;

  /**
   * Reset crawl control flags before a new crawl.
   */
  function _reset() {
    _aborted = false;
    _paused  = false;
    _pausePromise = null;
    _pauseResolve = null;
  }

  /**
   * Abort a running crawl.
   */
  function abort() {
    _aborted = true;
    if (_pauseResolve) _pauseResolve(); // unblock paused crawl
  }

  /**
   * Pause a running crawl.
   */
  function pause() {
    if (!_paused) {
      _paused = true;
      _pausePromise = new Promise(resolve => { _pauseResolve = resolve; });
    }
  }

  /**
   * Resume a paused crawl.
   */
  function resume() {
    if (_paused && _pauseResolve) {
      _paused = false;
      _pauseResolve();
      _pauseResolve = null;
      _pausePromise = null;
    }
  }

  /**
   * Wait if the crawl is paused (call this between page scans).
   */
  async function _checkPause() {
    if (_paused && _pausePromise) {
      await _pausePromise;
    }
  }

  /**
   * Load a URL in a hidden iframe and return its document.
   * Returns null if CORS blocks access or load times out.
   *
   * @param {string} url
   * @param {number} [timeoutMs=10000]
   * @returns {Promise<Document|null>}
   */
  async function _loadPageInIframe(url) {
    return new Promise(resolve => {
      chrome.runtime.sendMessage({ type: 'FETCH_HTML', url }, response => {
        if (response && response.success && response.html) {
          try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(response.html, 'text/html');
            resolve(doc);
          } catch (e) {
            resolve(null);
          }
        } else {
          resolve(null);
        }
      });
    });
  }

  /**
   * Main crawl function.
   * Performs BFS crawl starting from the current page.
   *
   * @param {object} options
   * @param {number}   options.maxPages        — maximum pages to crawl (0 = unlimited)
   * @param {Function} options.onPageStart      — called(url, index, total) when page starts
   * @param {Function} options.onPageComplete   — called(url, doc, index, total) when page loaded
   * @param {Function} options.onPageError      — called(url, error) on failure
   * @param {Function} options.onProgress       — called(visitedCount, queueLength, totalEstimate) for progress
   * @param {Function} options.onComplete       — called(visitedUrls[]) when crawl finishes
   * @returns {Promise<void>}
   */
  async function crawl(options = {}) {
    _reset();

    const {
      maxPages      = 10,
      onPageStart   = () => {},
      onPageComplete= () => {},
      onPageError   = () => {},
      onProgress    = () => {},
      onComplete    = () => {}
    } = options;

    const origin     = window.location.origin;
    const startUrl   = window.location.href.split('#')[0];
    const visited    = new Set();
    const queue      = [startUrl];
    const visitedArr = [];

    console.log(`[CA Crawler] Starting BFS crawl from ${startUrl}. Max pages: ${maxPages || 'unlimited'}`);

    while (queue.length > 0 && !_aborted) {
      // Enforce max pages limit
      if (maxPages > 0 && visited.size >= maxPages) break;

      const currentUrl = queue.shift();
      if (visited.has(currentUrl)) continue;
      visited.add(currentUrl);
      visitedArr.push(currentUrl);

      const visitedCount = visited.size;
      const totalEstimate = maxPages > 0 ? Math.min(maxPages, visited.size + queue.length) : visited.size + queue.length;

      onProgress(visitedCount, queue.length, totalEstimate);
      onPageStart(currentUrl, visitedCount, totalEstimate);

      try {
        let doc = null;
        let isCurrentPage = (currentUrl === startUrl || currentUrl === window.location.href);

        if (isCurrentPage) {
          // Use the current page's document directly
          doc = document;
        } else {
          doc = await _loadPageInIframe(currentUrl);
        }

        if (_aborted) break;
        await _checkPause();
        if (_aborted) break;

        if (doc) {
          // Discover more internal links from this page
          const newLinks = CA_DOM.collectInternalLinks(doc, origin, currentUrl);
          for (const link of newLinks) {
            if (!visited.has(link) && !queue.includes(link)) {
              if (maxPages <= 0 || (visited.size + queue.length) < maxPages * 2) {
                queue.push(link);
              }
            }
          }

          onPageComplete(currentUrl, doc, visitedCount, totalEstimate, isCurrentPage);
        } else {
          onPageError(currentUrl, new Error('Failed to load page (CORS or timeout)'));
        }
      } catch (err) {
        console.log(`[CA Crawler] Error on ${currentUrl}:`, err.message);
        onPageError(currentUrl, err);
      }

      // Yield to main thread between pages
      await new Promise(r => setTimeout(r, 0));
    }

    console.log(`[CA Crawler] Crawl complete. Visited ${visitedArr.length} pages.`);
    onComplete(visitedArr);
  }

  return {
    crawl,
    abort,
    pause,
    resume,
    get isPaused()  { return _paused; },
    get isAborted() { return _aborted; }
  };
})();
