chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === 'capture') {
    chrome.tabs.captureVisibleTab(null, { format: 'png' }, (dataUrl) => {
      if (chrome.runtime.lastError) {
        console.error('captureVisibleTab error:', chrome.runtime.lastError.message);
        if (sender.tab?.id) {
          chrome.tabs.sendMessage(sender.tab.id, {
            action: 'captureError',
            error: chrome.runtime.lastError.message,
          });
        }
        return;
      }
      chrome.tabs.sendMessage(sender.tab.id, {
        action: 'captureResult',
        dataUrl: dataUrl,
      });
    });
    sendResponse({ ok: true });
    return true;
  }

  if (msg.action === 'download') {
    chrome.downloads.download({
      url: msg.url,
      filename: msg.filename,
      saveAs: false,
    }, (downloadId) => {
      if (chrome.runtime.lastError) {
        console.error('download error:', chrome.runtime.lastError.message);
      }
    });
    sendResponse({ ok: true });
    return true;
  }

  if (msg.action === 'captureUrlPreview') {
    captureUrlPreview(msg.url, msg.preset, msg.viewport, msg.captureZoom || 1.0, sendResponse, msg.scrollX || 0, msg.scrollY || 0);
    return true;
  }

  if (msg.action === 'openSidePanel') {
    chrome.sidePanel.open({ tabId: sender.tab.id });
    sendResponse({ ok: true });
    return true;
  }

  // Strip X-Frame-Options & frame-ancestors CSP so sidepanel iframe can load any URL
  if (msg.action === 'enableFrameHeaders') {
    chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: [9001],
      addRules: [{
        id: 9001,
        priority: 1,
        action: {
          type: 'modifyHeaders',
          responseHeaders: [
            { header: 'x-frame-options', operation: 'remove' },
            { header: 'content-security-policy', operation: 'remove' },
          ],
        },
        condition: {
          resourceTypes: ['sub_frame'],
        },
      }],
    }, () => {
      sendResponse({ ok: true });
    });
    return true;
  }

  if (msg.action === 'disableFrameHeaders') {
    chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: [9001],
    });
    sendResponse({ ok: true });
    return true;
  }
});

const previewCaptures = new Map();

function captureUrlPreview(url, preset, viewport, captureZoom, sendResponse, scrollX, scrollY) {
  chrome.tabs.create({
    url: 'about:blank',
    active: false,
  }, (createdTab) => {
    if (chrome.runtime.lastError || !createdTab?.id) {
      sendResponse({
        ok: false,
        error: chrome.runtime.lastError?.message || '无法创建预览标签页',
      });
      return;
    }

    const tabId = createdTab.id;
    const captureViewport = getPreviewViewport(preset, viewport);
    previewCaptures.set(tabId, {
      sendResponse,
      target: { tabId },
      preset,
      captureZoom: captureZoom || 1.0,
      renderViewport: captureViewport,
      scrollX: scrollX || 0,
      scrollY: scrollY || 0,
    });

    chrome.debugger.attach({ tabId }, '1.3', () => {
      if (chrome.runtime.lastError) {
        previewCaptures.delete(tabId);
        chrome.tabs.remove(tabId);
        sendResponse({ ok: false, error: chrome.runtime.lastError.message });
        return;
      }

      chrome.debugger.sendCommand({ tabId }, 'Emulation.setDeviceMetricsOverride', {
        width: captureViewport.width,
        height: captureViewport.height,
        deviceScaleFactor: 1,
        mobile: false,
      }, () => {
        if (chrome.runtime.lastError) {
          closePreviewCapture(tabId);
          sendResponse({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        chrome.tabs.update(tabId, { url });
      });
    });

    chrome.tabs.onUpdated.addListener(function onUpdated(updatedTabId, info) {
      if (updatedTabId !== tabId || info.status !== 'complete') return;
      chrome.tabs.onUpdated.removeListener(onUpdated);
      finishUrlPreviewCapture(tabId);
    });

    setTimeout(() => {
      if (!previewCaptures.has(tabId)) return;
      closePreviewCapture(tabId);
      sendResponse({ ok: false, error: '预览加载超时' });
    }, 15000);
  });
}

function getPreviewViewport(preset, requestedViewport) {
  const presetWidth = Math.max(1, Math.round(Number(preset?.width) || 1));
  const presetHeight = Math.max(1, Math.round(Number(preset?.height) || 1));
  const requestedWidth = Math.round(Number(requestedViewport?.width));
  // Allow any width >= 1 (including narrower than preset for zoom > 100%)
  const width = Number.isFinite(requestedWidth) && requestedWidth >= 1
    ? requestedWidth
    : presetWidth;

  return {
    width,
    height: Math.round(width * presetHeight / presetWidth),
  };
}

function finishUrlPreviewCapture(tabId, readyResponse) {
  const pending = previewCaptures.get(tabId);
  if (!pending) {
    if (readyResponse) readyResponse({ ok: false });
    return;
  }
  previewCaptures.delete(tabId);

  const zoom = pending.captureZoom || 1.0;
  const preset = pending.preset;
  const renderViewport = pending.renderViewport;

  const scrollX = pending.scrollX || 0;
  const scrollY = pending.scrollY || 0;

  setTimeout(() => {
    // Scroll first so lazy-loaded content (images, etc.) below the fold renders,
    // then capture a clipped region anchored at scrollY. Clipping (instead of relying
    // on the post-scroll visible surface) avoids scroll-render timing mismatches.
    const scrollToPosition = (next) => {
      if (scrollX === 0 && scrollY === 0) {
        next();
        return;
      }
      chrome.debugger.sendCommand(pending.target, 'Runtime.evaluate', {
        expression: `window.scrollTo(${scrollX}, ${scrollY})`,
        awaitPromise: false,
      }, () => {
        setTimeout(next, 600);
      });
    };

    const takeScreenshot = () => {
      const screenshotParams = {
        format: 'png',
        fromSurface: true,
        captureBeyondViewport: true,
      };

      if (zoom > 1.0) {
        const clipW = Math.round(preset.width / zoom);
        const clipH = Math.round(preset.height / zoom);
        const clipX = Math.round((preset.width - clipW) / 2);
        screenshotParams.clip = {
          x: clipX,
          y: scrollY,
          width: clipW,
          height: clipH,
          scale: zoom,
        };
      } else {
        screenshotParams.clip = {
          x: 0,
          y: scrollY,
          width: renderViewport.width,
          height: renderViewport.height,
          scale: 1,
        };
      }

      chrome.debugger.sendCommand(pending.target, 'Page.captureScreenshot', screenshotParams, (result) => {
        const error = chrome.runtime.lastError?.message;
        closePreviewCapture(tabId);
        if (error || !result?.data) {
          pending.sendResponse({ ok: false, error: error || '截图失败' });
          if (readyResponse) readyResponse({ ok: false });
          return;
        }

        const rect = zoom > 1.0
          ? { x: 0, y: 0, width: preset.width, height: preset.height, dpr: 1 }
          : { x: 0, y: 0, width: renderViewport.width, height: renderViewport.height, dpr: 1 };

        pending.sendResponse({ ok: true, dataUrl: `data:image/png;base64,${result.data}`, rect });
        if (readyResponse) readyResponse({ ok: true });
      });
    };

    scrollToPosition(takeScreenshot);
  }, 3000);
}

function closePreviewCapture(tabId) {
  chrome.debugger.detach({ tabId }, () => {
    chrome.tabs.remove(tabId);
  });
  previewCaptures.delete(tabId);
}
