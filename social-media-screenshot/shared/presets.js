const PLATFORM_PRESETS = [
  {
    platform: '小红书',
    icon: '📕',
    presets: [
      { label: '竖版笔记', ratio: '3:4', width: 1080, height: 1440 },   // 官方首推
      { label: '方形笔记', ratio: '1:1', width: 1080, height: 1080 },
      { label: '横版笔记', ratio: '4:3', width: 1200, height: 900 },
    ]
  },
  {
    platform: '抖音',
    icon: '🎵',
    presets: [
      { label: '竖屏封面', ratio: '9:16', width: 1080, height: 1920 },  // 官方标准
      { label: '横屏封面', ratio: '16:9', width: 1920, height: 1080 },
    ]
  },
  {
    platform: '微信公众号',
    icon: '💬',
    presets: [
      { label: '文章封面', ratio: '2.35:1', width: 900, height: 383 },  // 消息摘要图
      { label: '正文配图', ratio: '1:1',    width: 1080, height: 1080 },
      { label: '头图横版', ratio: '9:5',    width: 900,  height: 500 },  // 文章内顶部大图
    ]
  },
  {
    platform: '微博',
    icon: '🔴',
    presets: [
      { label: '横版配图', ratio: '16:9', width: 1920, height: 1080 },
      { label: '方形配图', ratio: '1:1',  width: 1080, height: 1080 },
      { label: '竖版配图', ratio: '3:4',  width: 1080, height: 1440 },
    ]
  },
  {
    platform: 'Instagram',
    icon: '📷',
    presets: [
      { label: 'Feed 竖版', ratio: '4:5',  width: 1080, height: 1350 }, // 官方推荐
      { label: 'Feed 方形', ratio: '1:1',  width: 1080, height: 1080 },
      { label: 'Story/Reels', ratio: '9:16', width: 1080, height: 1920 },
    ]
  },
  {
    platform: 'Twitter/X',
    icon: '𝕏',
    presets: [
      { label: '推文横图', ratio: '16:9', width: 1200, height: 675 },   // 官方推荐尺寸
      { label: '推文方图', ratio: '1:1',  width: 1200, height: 1200 },
    ]
  },
  {
    platform: 'YouTube',
    icon: '▶️',
    presets: [
      { label: '视频缩略图', ratio: '16:9', width: 1920, height: 1080 }, // 官方推荐 1920×1080
      { label: '频道封面',   ratio: '16:9', width: 2560, height: 1440 },
    ]
  },
  {
    platform: 'Pinterest',
    icon: '📌',
    presets: [
      { label: 'Pin 图',  ratio: '2:3', width: 1000, height: 1500 },   // 官方最优比例
      { label: '方形 Pin', ratio: '1:1', width: 1000, height: 1000 },
    ]
  },
  {
    platform: 'LinkedIn',
    icon: '💼',
    presets: [
      { label: '动态图片', ratio: '1.91:1', width: 1200, height: 628 }, // 官方推荐
      { label: '方形图片', ratio: '1:1',    width: 1200, height: 1200 },
    ]
  },
];

