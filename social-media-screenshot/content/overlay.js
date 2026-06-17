(() => {
  if (window.__smsOverlayLoaded) return;
  window.__smsOverlayLoaded = true;

  let overlay = null;
  let cropBox = null;
  let infoBar = null;
  let currentPreset = null;
  let currentPlatform = '';

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === 'startOverlay') {
      currentPlatform = msg.platform;
      currentPreset = msg.preset;
      showOverlay();
      sendResponse({ ok: true });
    }
    if (msg.action === 'captureResult') {
      cropAndDownload(msg.dataUrl);
      sendResponse({ ok: true });
    }
    if (msg.action === 'captureError') {
      console.error('[SMS] capture error:', msg.error);
      alert('截图失败：' + msg.error);
      removeOverlay();
      sendResponse({ ok: true });
    }
  });

  function showOverlay() {
    removeOverlay();

    const ratio = parseRatioStr(currentPreset.ratio);
    const dpr = window.devicePixelRatio || 1;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Default = preset pixels ÷ DPR → exact 1:1 native pixel match on this screen
    let boxW = Math.round(currentPreset.width / dpr);
    let boxH = Math.round(currentPreset.height / dpr);

    // Scale down only if box + infoBar(36px above) doesn't fit (toolbar is now at overlay bottom, not below cropBox)
    const maxW = vw * 0.96;
    const maxH = vh - 44; // only infoBar above + small padding
    if (boxW > maxW || boxH > maxH) {
      const scale = Math.min(maxW / boxW, maxH / boxH);
      boxW = Math.round(boxW * scale);
      boxH = Math.round(boxH * scale);
    }

    const boxX = Math.round((vw - boxW) / 2);
    const boxY = Math.round((vh - boxH) / 2);

    overlay = document.createElement('div');
    overlay.id = 'sms-overlay';

    const backdrop = document.createElement('div');
    backdrop.id = 'sms-backdrop';
    overlay.appendChild(backdrop);

    cropBox = document.createElement('div');
    cropBox.id = 'sms-crop-box';
    cropBox.style.left = boxX + 'px';
    cropBox.style.top = boxY + 'px';
    cropBox.style.width = boxW + 'px';
    cropBox.style.height = boxH + 'px';

    ['tl', 'tr', 'bl', 'br'].forEach(pos => {
      const handle = document.createElement('div');
      handle.className = `sms-handle sms-handle-${pos}`;
      handle.dataset.handle = pos;
      cropBox.appendChild(handle);
    });

    infoBar = document.createElement('div');
    infoBar.id = 'sms-info-bar';
    cropBox.appendChild(infoBar);

    const toolbar = document.createElement('div');
    toolbar.id = 'sms-toolbar';

    // Proportional resize control — values in native device pixels (matches infoBar)
    const maxNativeW = Math.round(vw * 0.98 * dpr);
    const sizeControl = document.createElement('div');
    sizeControl.id = 'sms-size-control';
    sizeControl.innerHTML =
      `<span class="sms-sc-label">W</span>` +
      `<input id="sms-width-input" type="number" min="60" max="${maxNativeW}" step="10">` +
      `<span class="sms-sc-label">px</span>`;
    toolbar.appendChild(sizeControl);

    const captureBtn = document.createElement('button');
    captureBtn.id = 'sms-btn-capture';
    captureBtn.textContent = '✓ 截图';
    captureBtn.addEventListener('click', requestCapture);

    const cancelBtn = document.createElement('button');
    cancelBtn.id = 'sms-btn-cancel';
    cancelBtn.textContent = '✕ 取消';
    cancelBtn.addEventListener('click', removeOverlay);

    toolbar.appendChild(captureBtn);
    toolbar.appendChild(cancelBtn);

    overlay.appendChild(cropBox);
    overlay.appendChild(toolbar); // toolbar at overlay bottom, independent of cropBox height
    document.body.appendChild(overlay);

    updateInfoBar();
    updateWidthInput();
    bindDrag();
    bindKeyboard();
    bindWidthInput();
  }

  // W input shows/accepts native device pixels (same unit as infoBar)
  function updateWidthInput() {
    const input = document.getElementById('sms-width-input');
    const dpr = window.devicePixelRatio || 1;
    if (input && cropBox) input.value = Math.round(cropBox.offsetWidth * dpr);
  }

  function bindWidthInput() {
    const input = document.getElementById('sms-width-input');
    if (!input) return;

    const applyWidth = () => {
      const nativeW = parseInt(input.value);
      if (!nativeW || nativeW < 60 || !cropBox) return;
      const dpr = window.devicePixelRatio || 1;
      const ratio = parseRatioStr(currentPreset.ratio);
      // Convert from native px back to CSS px
      const newW = Math.round(nativeW / dpr);
      const newH = Math.round(newW / ratio);
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (newW > vw || newH > vh) return;

      // Resize from center
      const cx = cropBox.offsetLeft + cropBox.offsetWidth / 2;
      const cy = cropBox.offsetTop + cropBox.offsetHeight / 2;
      const newLeft = Math.max(0, Math.min(Math.round(cx - newW / 2), vw - newW));
      const newTop  = Math.max(0, Math.min(Math.round(cy - newH / 2), vh - newH));

      cropBox.style.width  = newW + 'px';
      cropBox.style.height = newH + 'px';
      cropBox.style.left   = newLeft + 'px';
      cropBox.style.top    = newTop  + 'px';
      updateInfoBar();
    };

    input.addEventListener('change', applyWidth);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { applyWidth(); input.blur(); }
      e.stopPropagation();
    });
    // Prevent drag handler from stealing mouse events on the input
    input.addEventListener('mousedown', (e) => e.stopPropagation());
  }

  function parseRatioStr(str) {
    const [w, h] = str.split(':').map(Number);
    return w / h;
  }

  // Compute actual output dimensions: downscale to preset if larger, keep native if smaller
  function getOutputDims(srcW, srcH) {
    const presetW = currentPreset.width;
    const presetH = currentPreset.height;
    if (srcW >= presetW && srcH >= presetH) {
      return { outW: presetW, outH: presetH };
    }
    // Keep native pixels — no upscale to avoid quality loss
    return { outW: srcW, outH: srcH };
  }

  function updateInfoBar() {
    if (!infoBar || !cropBox) return;
    const w = Math.round(cropBox.offsetWidth);
    const h = Math.round(cropBox.offsetHeight);
    const dpr = window.devicePixelRatio || 1;
    const srcW = Math.round(w * dpr);
    const srcH = Math.round(h * dpr);
    const { outW, outH } = getOutputDims(srcW, srcH);
    const presetW = currentPreset.width;
    const presetH = currentPreset.height;
    const belowPreset = srcW < presetW || srcH < presetH;
    const hint = belowPreset
      ? ` <span class="sms-hint">↑ 拉大选框可达 ${presetW}×${presetH}</span>`
      : '';
    infoBar.innerHTML = `
      <span class="sms-ratio">${currentPreset.ratio}</span>
      <span>${currentPlatform} · ${currentPreset.label}</span>
      <span>${outW}×${outH}px${hint}</span>
    `;
  }

  function bindDrag() {
    let mode = null;
    let startX, startY, startLeft, startTop, startW, startH;

    const onMouseDown = (e) => {
      if (e.target.dataset.handle) {
        mode = e.target.dataset.handle;
      } else if (e.target === cropBox || cropBox.contains(e.target)) {
        if (e.target.id === 'sms-btn-capture' || e.target.id === 'sms-btn-cancel') return;
        mode = 'move';
      } else {
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      startX = e.clientX;
      startY = e.clientY;
      startLeft = cropBox.offsetLeft;
      startTop = cropBox.offsetTop;
      startW = cropBox.offsetWidth;
      startH = cropBox.offsetHeight;

      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    };

    const onMouseMove = (e) => {
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const ratio = parseRatioStr(currentPreset.ratio);
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      if (mode === 'move') {
        let newLeft = startLeft + dx;
        let newTop = startTop + dy;
        newLeft = Math.max(0, Math.min(newLeft, vw - startW));
        newTop = Math.max(0, Math.min(newTop, vh - startH));
        cropBox.style.left = newLeft + 'px';
        cropBox.style.top = newTop + 'px';
      } else {
        let newW = startW;
        let newH = startH;
        let newLeft = startLeft;
        let newTop = startTop;

        if (mode === 'br') {
          newW = Math.max(80, startW + dx);
          newH = newW / ratio;
        } else if (mode === 'bl') {
          newW = Math.max(80, startW - dx);
          newH = newW / ratio;
          newLeft = startLeft + startW - newW;
        } else if (mode === 'tr') {
          newW = Math.max(80, startW + dx);
          newH = newW / ratio;
          newTop = startTop + startH - newH;
        } else if (mode === 'tl') {
          newW = Math.max(80, startW - dx);
          newH = newW / ratio;
          newLeft = startLeft + startW - newW;
          newTop = startTop + startH - newH;
        }

        if (newLeft >= 0 && newTop >= 0 && newLeft + newW <= vw && newTop + newH <= vh) {
          cropBox.style.width = newW + 'px';
          cropBox.style.height = newH + 'px';
          cropBox.style.left = newLeft + 'px';
          cropBox.style.top = newTop + 'px';
        }
      }

      updateInfoBar();
    };

    const onMouseUp = () => {
      mode = null;
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      updateWidthInput();
    };

    overlay.addEventListener('mousedown', onMouseDown);
  }

  function bindKeyboard() {
    const handler = (e) => {
      if (e.key === 'Escape') {
        removeOverlay();
        document.removeEventListener('keydown', handler);
      } else if (e.key === 'Enter') {
        requestCapture();
        document.removeEventListener('keydown', handler);
      }
    };
    document.addEventListener('keydown', handler);
  }

  function requestCapture() {
    if (!cropBox) return;
    const rect = cropBox.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    // captureVisibleTab returns a bitmap at device pixels (DPR × viewport CSS px).
    // Record the crop rect in device pixels — pixel-perfect match to selection.
    window.__smsCropRect = {
      sx: rect.left * dpr,
      sy: rect.top * dpr,
      sw: rect.width * dpr,
      sh: rect.height * dpr,
    };

    overlay.style.display = 'none';
    setTimeout(() => {
      chrome.runtime.sendMessage({ action: 'capture' });
    }, 80);
  }

  // Crop the captured viewport bitmap at native device pixels.
  // Downscale to preset if selection is larger (improves quality).
  // Output native pixels if selection is smaller (avoids upscale blur).
  function cropAndDownload(dataUrl) {
    const { sx, sy, sw, sh } = window.__smsCropRect;

    removeOverlay();

    const img = new Image();
    img.onload = () => {
      // Clamp to image bounds.
      const srcX = Math.max(0, Math.min(Math.round(sx), img.width - 1));
      const srcY = Math.max(0, Math.min(Math.round(sy), img.height - 1));
      const srcW = Math.max(1, Math.min(Math.round(sw), img.width - srcX));
      const srcH = Math.max(1, Math.min(Math.round(sh), img.height - srcY));

      const { outW, outH } = getOutputDims(srcW, srcH);

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, outW, outH);

      const dataUrlResult = canvas.toDataURL('image/png');
      const filename = generateScreenshotFilename(currentPlatform, currentPreset.ratio);
      chrome.runtime.sendMessage({
        action: 'download',
        url: dataUrlResult,
        filename: filename,
      });
    };
    img.onerror = () => alert('截图加载失败');
    img.src = dataUrl;
  }

  function generateScreenshotFilename(platform, ratio) {
    const now = new Date();
    const date = now.toISOString().slice(0, 10);
    const time = now.toTimeString().slice(0, 8).replace(/:/g, '');
    const safePlatform = platform.replace(/[/\\]/g, '-');
    const safeRatio = ratio.replace(':', 'x');
    return `screenshot_${safePlatform}_${safeRatio}_${date}_${time}.png`;
  }

  function removeOverlay() {
    if (overlay) {
      overlay.remove();
      overlay = null;
      cropBox = null;
      infoBar = null;
    }
  }
})();
