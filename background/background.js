/**
 * background.js — Service Worker
 * WCAG 2.1 SC 1.4.3 Contrast Auditor
 *
 * Handles: extension icon click, content script injection,
 *          visible tab screenshot capture, and file download.
 */

'use strict';

const CONTENT_SCRIPTS = [
  'utils/domUtils.js',
  'utils/xpathUtils.js',
  'utils/selectorUtils.js',
  'utils/visibilityUtils.js',
  'contrast-engine/contrastCalculator.js',
  'contrast-engine/colorExtractor.js',
  'contrast-engine/textClassifier.js',
  'contrast-engine/exceptionDetector.js',
  'crawler/siteCrawler.js',
  'content/highlighter.js',
  'content/overlay.js',
  'content/sidebar.js',
  'content/scanner.js'
];

// ─── Extension icon click: inject + toggle sidebar ────────────────────────────
chrome.action.onClicked.addListener(async (tab) => {
  if (!tab?.id) return;

  const url = tab.url || '';
  if (url.startsWith('chrome://') || url.startsWith('chrome-extension://') || url.startsWith('about:') || url.startsWith('edge://')) {
    console.warn('[CA 1.4.3 BG] Cannot inject into this page:', url);
    return;
  }

  try {
    // Check if already injected
    const [{ result: alreadyLoaded }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => typeof window.__ca143AuditorLoaded !== 'undefined'
    });

    if (!alreadyLoaded) {
      console.log('[CA 1.4.3 BG] Injecting content scripts into tab', tab.id);
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: CONTENT_SCRIPTS
      });
      await new Promise(r => setTimeout(r, 300));
    }

    // Toggle the sidebar
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        if (typeof window.__ca143AuditorLoaded?.toggleSidebar === 'function') {
          window.__ca143AuditorLoaded.toggleSidebar();
        } else {
          document.dispatchEvent(new Event('ca143:toggle'));
        }
      }
    });

  } catch (err) {
    console.error('[CA 1.4.3 BG] Injection error:', err.message);
  }
});

// ─── Message router ───────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message?.type) return false;

  switch (message.type) {
    case 'CAPTURE_VISIBLE_TAB':
      captureVisibleTab(sender, sendResponse);
      return true; // keep channel open for async response

    case 'DOWNLOAD_FILE':
      handleDownload(message.dataUrl, message.filename, sendResponse);
      return true;

    case 'GET_TAB_ID':
      sendResponse({ tabId: sender.tab?.id });
      return false;

    case 'FETCH_HTML':
      fetchHtml(message.url, sendResponse);
      return true;

    default:
      return false;
  }
});

function fetchHtml(url, sendResponse) {
  fetch(url)
    .then(res => {
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
      return res.text();
    })
    .then(html => {
      sendResponse({ success: true, html });
    })
    .catch(err => {
      sendResponse({ success: false, error: err.message });
    });
}

// ─── Screenshot capture ───────────────────────────────────────────────────────
function captureVisibleTab(sender, sendResponse) {
  const windowId = sender.tab?.windowId ?? null;
  try {
    chrome.tabs.captureVisibleTab(windowId, { format: 'png', quality: 95 }, (dataUrl) => {
      if (chrome.runtime.lastError) {
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
      } else {
        sendResponse({ success: true, dataUrl });
      }
    });
  } catch (e) {
    sendResponse({ success: false, error: e.message });
  }
}

// ─── File download ────────────────────────────────────────────────────────────
function handleDownload(dataUrl, filename, sendResponse) {
  chrome.downloads.download(
    { url: dataUrl, filename, saveAs: true },
    (downloadId) => {
      if (chrome.runtime.lastError) {
        console.error('[CA 1.4.3 BG] Download error:', chrome.runtime.lastError.message);
        sendResponse?.({ success: false, error: chrome.runtime.lastError.message });
      } else {
        sendResponse?.({ success: true, downloadId });
      }
    }
  );
}

// ─── Installation logging ─────────────────────────────────────────────────────
chrome.runtime.onInstalled.addListener(({ reason }) => {
  console.log(`[CA 1.4.3] Extension ${reason}. Version 1.0.0`);
});
