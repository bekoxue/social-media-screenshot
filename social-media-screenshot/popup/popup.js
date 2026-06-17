document.addEventListener('DOMContentLoaded', () => {
  const presetList = document.getElementById('presetList');

  PLATFORM_PRESETS.forEach(group => {
    const iconData = (typeof PLATFORM_ICONS !== 'undefined' && PLATFORM_ICONS[group.platform])
      ? PLATFORM_ICONS[group.platform]
      : { color: '#666', svg: `<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"/></svg>` };

    const div = document.createElement('div');
    div.className = 'platform-group';

    const header = document.createElement('div');
    header.className = 'platform-header';
    header.innerHTML = `
      <div class="platform-icon" style="color: ${iconData.color}">${iconData.svg}</div>
      <span class="platform-name">${group.platform}</span>
    `;
    div.appendChild(header);

    const btns = document.createElement('div');
    btns.className = 'preset-btns';

    group.presets.forEach(preset => {
      const btn = document.createElement('button');
      btn.className = 'btn';
      btn.style.setProperty('--brand', iconData.color);
      btn.innerHTML = `${preset.label} <span class="ratio-tag">${preset.ratio}</span>`;
      btn.title = `${preset.width}×${preset.height}px`;
      btn.addEventListener('click', () => {
        startCapture(group.platform, preset);
      });
      btns.appendChild(btn);
    });

    div.appendChild(btns);
    presetList.appendChild(div);
  });

  document.getElementById('customBtn').addEventListener('click', () => {
    const w = parseInt(document.getElementById('customW').value) || 3;
    const h = parseInt(document.getElementById('customH').value) || 4;
    const preset = {
      label: '自定义',
      ratio: `${w}:${h}`,
      width: Math.round(1080 * (w > h ? 1 : 1)),
      height: Math.round(1080 * (w > h ? h / w : w > h ? 1 : h / w)),
    };
    if (w > h) {
      preset.width = 1080;
      preset.height = Math.round(1080 * h / w);
    } else {
      preset.height = 1080;
      preset.width = Math.round(1080 * w / h);
    }
    startCapture('自定义', preset);
  });

  document.getElementById('sidepanelBtn').addEventListener('click', () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.sidePanel.open({ tabId: tabs[0].id });
        window.close();
      }
    });
  });
});

function showError(msg) {
  const tip = document.getElementById('errorTip');
  if (!tip) {
    alert(msg);
    return;
  }
  tip.textContent = msg;
  tip.hidden = false;
}

function isRestrictedUrl(url) {
  if (!url) return true;
  return /^(chrome|edge|brave|opera|vivaldi|about|view-source|chrome-extension|moz-extension|devtools):/i.test(url)
    || url.startsWith('https://chrome.google.com/webstore')
    || url.startsWith('https://chromewebstore.google.com');
}

async function startCapture(platform, preset) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) {
      showError('未找到当前标签页');
      return;
    }
    if (isRestrictedUrl(tab.url)) {
      showError('当前页面是浏览器内部页面（如 chrome:// 或扩展商店），无法在此截图。请切换到普通网页后再试。');
      return;
    }

    await chrome.scripting.insertCSS({
      target: { tabId: tab.id },
      files: ['content/overlay.css'],
    });
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['shared/presets.js', 'content/overlay.js'],
    });

    await new Promise(r => setTimeout(r, 100));
    await chrome.tabs.sendMessage(tab.id, {
      action: 'startOverlay',
      platform,
      preset,
    });

    window.close();
  } catch (err) {
    console.error('startCapture failed:', err);
    showError('截图启动失败：' + (err?.message || err));
  }
}
