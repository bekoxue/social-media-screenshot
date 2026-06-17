document.addEventListener('DOMContentLoaded', () => {
  const urlInput = document.getElementById('urlInput');
  const loadBtn = document.getElementById('loadBtn');
  const ratioBar = document.getElementById('ratioBar');
  const previewWrapper = document.getElementById('previewWrapper');
  const previewFrame = document.getElementById('previewFrame');
  const previewContainer = document.getElementById('previewContainer');
  const loadingState = document.getElementById('loadingState');
  const emptyState = document.getElementById('emptyState');
  const captureBtn = document.getElementById('captureBtn');
  const zoomSlider = document.getElementById('zoomSlider');
  const zoomOut = document.getElementById('zoomOut');
  const zoomIn = document.getElementById('zoomIn');
  const zoomValueEl = document.getElementById('zoomValue');

  let captureZoom = 1.0;
  let activePreset = null;
  let currentUrl = '';
  let isCapturing = false;

  buildRatioChips();

  function syncZoomUI() {
    const pct = Math.round(captureZoom * 100);
    zoomSlider.value = pct;
    zoomValueEl.textContent = pct + '%';
  }

  function applyZoom(newZoom) {
    captureZoom = Math.min(2.0, Math.max(0.30, newZoom));
    syncZoomUI();
    // Only relayout — do NOT reload iframe (would lose user's in-page navigation)
    if (currentUrl && activePreset && !previewWrapper.classList.contains('hidden')) {
      relayoutPreview();
    }
  }

  zoomSlider.addEventListener('input', () => {
    applyZoom(parseInt(zoomSlider.value, 10) / 100);
  });
  zoomOut.addEventListener('click', () => applyZoom(captureZoom - 0.05));
  zoomIn.addEventListener('click', () => applyZoom(captureZoom + 0.05));

  loadBtn.addEventListener('click', loadUrl);
  urlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') loadUrl();
  });

  captureBtn.addEventListener('click', capturePreview);

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.action !== 'previewUrlChanged' || !msg.url || !currentUrl) return;
    if (isCapturing) return;
    let origin;
    try { origin = new URL(currentUrl).origin; } catch { return; }
    if (!msg.url.startsWith(origin)) return;
    currentUrl = msg.url;
    urlInput.value = msg.url;
  });

  const handlePreviewNavigation = (details) => {
    if (!currentUrl || isCapturing || previewWrapper.classList.contains('hidden')) return;
    let origin;
    try { origin = new URL(currentUrl).origin; } catch { return; }
    if (!details.url || !details.url.startsWith(origin)) return;
    currentUrl = details.url;
    urlInput.value = details.url;
  };

  if (chrome.webNavigation) {
    chrome.webNavigation.onCommitted.addListener(handlePreviewNavigation);
    chrome.webNavigation.onHistoryStateUpdated.addListener(handlePreviewNavigation);
    chrome.webNavigation.onReferenceFragmentUpdated.addListener(handlePreviewNavigation);
  }

  function buildRatioChips() {
    const seen = new Set();
    PLATFORM_PRESETS.forEach(group => {
      group.presets.forEach(preset => {
        if (seen.has(preset.ratio)) return;
        seen.add(preset.ratio);

        const chip = document.createElement('button');
        chip.className = 'ratio-chip';
        chip.textContent = preset.ratio;
        chip.title = `${preset.width}×${preset.height}`;
        chip.addEventListener('click', () => {
          document.querySelectorAll('.ratio-chip').forEach(c => c.classList.remove('active'));
          chip.classList.add('active');
          activePreset = preset;
          if (currentUrl) {
            // If already loaded, just relayout (preserves user navigation). Otherwise full load.
            if (previewWrapper.classList.contains('hidden')) {
              applyRatio();
            } else {
              relayoutPreview();
            }
          }
        });
        ratioBar.appendChild(chip);
      });
    });

    // Default to 3:4 ratio
    const defaultChip = Array.from(ratioBar.querySelectorAll('.ratio-chip'))
      .find(c => c.textContent === '3:4');
    if (defaultChip) defaultChip.click();
  }

  function loadUrl() {
    let url = urlInput.value.trim();
    if (!url) return;
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      url = 'https://' + url;
      urlInput.value = url;
    }
    if (!activePreset) {
      showToast('请先选择一个比例');
      return;
    }
    currentUrl = url;
    applyRatio();
  }

  function applyRatio() {
    if (!currentUrl || !activePreset) return;

    emptyState.classList.add('hidden');
    loadingState.classList.remove('hidden');
    previewWrapper.classList.add('hidden');
    captureBtn.disabled = true;

    relayoutPreview();

    chrome.runtime.sendMessage({ action: 'enableFrameHeaders' }, () => {
      previewFrame.src = currentUrl;
    });

    previewFrame.onload = () => {
      loadingState.classList.add('hidden');
      previewWrapper.classList.remove('hidden');
      captureBtn.disabled = false;
      chrome.runtime.sendMessage({ action: 'disableFrameHeaders' });
    };
    previewFrame.onerror = () => {
      loadingState.classList.add('hidden');
      emptyState.classList.remove('hidden');
      chrome.runtime.sendMessage({ action: 'disableFrameHeaders' });
      showToast('页面加载失败');
    };

    setTimeout(() => {
      if (!previewWrapper.classList.contains('hidden')) return;
      loadingState.classList.add('hidden');
      previewWrapper.classList.remove('hidden');
      captureBtn.disabled = false;
      chrome.runtime.sendMessage({ action: 'disableFrameHeaders' });
    }, 12000);
  }

  // Update layout/transform WITHOUT reloading iframe.
  function relayoutPreview() {
    if (!activePreset) return;
    const containerRect = previewContainer.getBoundingClientRect();
    const availW = containerRect.width - 28;
    const availH = containerRect.height - 28;
    const ratio = activePreset.width / activePreset.height;
    const viewport = getPreviewViewport(activePreset);

    let displayH = availH;
    let displayW = displayH * ratio;
    if (displayW > availW) {
      displayW = availW;
      displayH = displayW / ratio;
    }

    const baseScale = displayW / viewport.width;
    const scale = captureZoom > 1.0 ? baseScale * captureZoom : baseScale;

    previewWrapper.style.width = displayW + 'px';
    previewWrapper.style.height = displayH + 'px';

    previewFrame.style.width = viewport.width + 'px';
    previewFrame.style.height = viewport.height + 'px';
    const marginLeft = (displayW - viewport.width) / 2;
    previewFrame.style.marginLeft = marginLeft + 'px';
    previewFrame.style.transform = `scale(${scale})`;
    previewFrame.style.transformOrigin = 'top center';
  }

  // Get the iframe's current scroll position. Same-origin: read directly.
  // Cross-origin: ask the injected content script via postMessage (with timeout fallback).
  function getIframeScroll() {
    return new Promise((resolve) => {
      try {
        const w = previewFrame.contentWindow;
        const sx = w.scrollX;
        const sy = w.scrollY;
        if (typeof sx === 'number' && typeof sy === 'number') {
          resolve({ scrollX: Math.round(sx), scrollY: Math.round(sy) });
          return;
        }
      } catch (e) {
        // cross-origin — fall through to postMessage
      }

      let settled = false;
      const onMsg = (event) => {
        const d = event.data;
        if (!d || d.__smsScreenshot !== 'scrollResult') return;
        settled = true;
        window.removeEventListener('message', onMsg);
        resolve({ scrollX: d.scrollX || 0, scrollY: d.scrollY || 0 });
      };
      window.addEventListener('message', onMsg);
      try {
        previewFrame.contentWindow.postMessage({ __smsScreenshot: 'getScroll' }, '*');
      } catch (e) {
        // ignore
      }
      setTimeout(() => {
        if (settled) return;
        window.removeEventListener('message', onMsg);
        resolve({ scrollX: 0, scrollY: 0 });
      }, 400);
    });
  }

  async function capturePreview() {
    if (!activePreset) return;
    // Try to read current iframe URL (same-origin only); fallback to tracked currentUrl
    let captureUrl = currentUrl;
    try {
      const liveUrl = previewFrame.contentWindow.location.href;
      if (liveUrl && liveUrl !== 'about:blank') {
        captureUrl = liveUrl;
        currentUrl = liveUrl;
        urlInput.value = liveUrl;
      }
    } catch (e) {
      // Cross-origin: use last known currentUrl (updated by the preview URL bridge)
    }
    showToast('正在截图...');
    isCapturing = true;

    const { scrollX, scrollY } = await getIframeScroll();

    chrome.runtime.sendMessage({
      action: 'captureUrlPreview',
      url: captureUrl,
      preset: activePreset,
      viewport: getPreviewViewport(activePreset),
      captureZoom,
      scrollX,
      scrollY,
    }, (response) => {
      isCapturing = false;
      if (chrome.runtime.lastError || !response?.ok) {
        showToast('截图失败: ' + (chrome.runtime.lastError?.message || response?.error || '未知错误'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = activePreset.width;
        canvas.height = activePreset.height;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        const rect = response.rect;
        const dpr = rect?.dpr || 1;
        ctx.drawImage(img, rect.x * dpr, rect.y * dpr, rect.width * dpr, rect.height * dpr,
          0, 0, activePreset.width, activePreset.height);
        const url = canvas.toDataURL('image/png');
        const now = new Date();
        const date = now.toISOString().slice(0, 10);
        const time = now.toTimeString().slice(0, 8).replace(/:/g, '');
        const safeRatio = activePreset.ratio.replace(':', 'x');
        chrome.runtime.sendMessage({ action: 'download', url, filename: `preview_${safeRatio}_${date}_${time}.png` });
        showToast('截图已保存!');
      };
      img.src = response.dataUrl;
    });
  }

  function getPreviewViewport(preset) {
    const width = Math.max(preset.width, Math.round(preset.width / captureZoom));
    return {
      width,
      height: Math.round(width * preset.height / preset.width),
    };
  }

  function showToast(message) {
    const existing = document.querySelector('.error-toast');
    if (existing) existing.remove();
    const toast = document.createElement('div');
    toast.className = 'error-toast';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
  }
});
