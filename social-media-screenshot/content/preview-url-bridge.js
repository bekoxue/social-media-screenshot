(() => {
  let isFramed = false;
  try {
    isFramed = window.self !== window.top;
  } catch (error) {
    isFramed = true;
  }

  if (!isFramed) return;

  let lastUrl = '';
  const reportUrl = (nextUrl = window.location.href) => {
    const url = new URL(nextUrl, window.location.href).href;
    if (!url || url === lastUrl) return;
    lastUrl = url;
    chrome.runtime.sendMessage({
      action: 'previewUrlChanged',
      url,
    });
  };

  const wrapHistory = (methodName) => {
    const original = history[methodName];
    history[methodName] = function (...args) {
      const result = original.apply(this, args);
      if (args[2]) reportUrl(args[2]);
      window.setTimeout(reportUrl, 0);
      return result;
    };
  };

  wrapHistory('pushState');
  wrapHistory('replaceState');

  document.addEventListener('click', (event) => {
    const link = event.target?.closest?.('a[href]');
    if (!link) return;
    const href = link.getAttribute('href');
    if (!href || href.startsWith('javascript:')) return;
    reportUrl(link.href);
    window.setTimeout(reportUrl, 0);
    window.setTimeout(reportUrl, 300);
  }, true);

  // Respond to scroll-position requests from the sidepanel (cross-origin safe via postMessage).
  const readScroll = () => ({
    scrollX: Math.round(window.scrollX || document.documentElement.scrollLeft || document.body.scrollLeft || 0),
    scrollY: Math.round(window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0),
  });
  window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || data.__smsScreenshot !== 'getScroll') return;
    const { scrollX, scrollY } = readScroll();
    const target = event.source || window.parent;
    try {
      target.postMessage({ __smsScreenshot: 'scrollResult', scrollX, scrollY }, '*');
    } catch (e) {
      // ignore
    }
  });

  reportUrl();
  window.addEventListener('hashchange', reportUrl);
  window.addEventListener('popstate', reportUrl);
  window.setInterval(reportUrl, 500);
})();
