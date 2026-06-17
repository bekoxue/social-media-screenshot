function parseRatio(ratioStr) {
  const [w, h] = ratioStr.split(':').map(Number);
  return { w, h, value: w / h };
}

function generateFilename(platform, ratio) {
  const now = new Date();
  const date = now.toISOString().slice(0, 10);
  const time = now.toTimeString().slice(0, 8).replace(/:/g, '');
  const safePlatform = platform.replace(/[/\\]/g, '-');
  return `${safePlatform}_${ratio}_${date}_${time}.png`;
}
