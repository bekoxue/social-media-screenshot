# 自媒体截图助手

> Chrome MV3 浏览器扩展 · 按自媒体平台比例一键截图导出

---

## 项目简介

**自媒体截图助手** 是一款 Chrome 浏览器扩展，专为内容创作者设计。支持在当前网页上直接框选区域，按各大自媒体平台的官方推荐尺寸裁剪并导出高清图片。同时提供侧面板 URL 预览截图功能，可加载任意网址、调整缩放比例后精准截图。

---

## 功能特性

### 📸 Popup — 当前页面截图
- 点击工具栏图标打开 Popup
- 选择目标平台和尺寸规格，在当前页面拖拽框选截图区域
- 自动按平台尺寸裁剪并以 `screenshot_平台_比例_时间戳.png` 命名保存
- 覆盖 9 大主流平台，共 22 种官方推荐尺寸

### 🖥️ 侧面板 — URL 预览截图
- 点击 Popup 右上角按钮打开侧面板
- 输入任意 URL 加载页面预览（自动绕过 X-Frame-Options / CSP 限制）
- 选择输出比例（内置全平台预设），支持 30%～200% 缩放，**默认 100%**
- 预览加载后可在 iframe 内自由浏览（点击导航、切换 Tab 等），输入框 URL 实时同步当前页
- 点击"截图保存"始终截取当前预览页面，而非初始加载的 URL
- 支持滚动后截图：在预览内向下滚动到目标位置，截图会精准捕获滚动后的视图（而非页面顶部）

---

## 支持平台与尺寸

| 平台 | 规格 | 尺寸（px） |
|------|------|-----------|
| 小红书 | 竖版笔记 (3:4) | 1080 × 1440 |
| 小红书 | 方形笔记 (1:1) | 1080 × 1080 |
| 小红书 | 横版笔记 (4:3) | 1200 × 900 |
| 抖音 | 竖屏封面 (9:16) | 1080 × 1920 |
| 抖音 | 横屏封面 (16:9) | 1920 × 1080 |
| 微信公众号 | 文章封面 (2.35:1) | 900 × 383 |
| 微信公众号 | 正文配图 (1:1) | 1080 × 1080 |
| 微信公众号 | 头图横版 (9:5) | 900 × 500 |
| 微博 | 横版配图 (16:9) | 1920 × 1080 |
| 微博 | 方形配图 (1:1) | 1080 × 1080 |
| 微博 | 竖版配图 (3:4) | 1080 × 1440 |
| Instagram | Feed 竖版 (4:5) | 1080 × 1350 |
| Instagram | Feed 方形 (1:1) | 1080 × 1080 |
| Instagram | Story/Reels (9:16) | 1080 × 1920 |
| Twitter/X | 推文横图 (16:9) | 1200 × 675 |
| Twitter/X | 推文方图 (1:1) | 1200 × 1200 |
| YouTube | 视频缩略图 (16:9) | 1920 × 1080 |
| YouTube | 频道封面 (16:9) | 2560 × 1440 |
| Pinterest | Pin 图 (2:3) | 1000 × 1500 |
| Pinterest | 方形 Pin (1:1) | 1000 × 1000 |
| LinkedIn | 动态图片 (1.91:1) | 1200 × 628 |
| LinkedIn | 方形图片 (1:1) | 1200 × 1200 |

---

## 项目结构

```
social-media-screenshot/
├── manifest.json              # MV3 配置
├── icons/                     # 扩展图标
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── background/
│   └── service-worker.js      # 后台 Service Worker
│                              # 处理截图、下载、URL预览、CSP绕过
├── content/
│   ├── overlay.js             # 注入页面的选区蒙层脚本
│   ├── overlay.css            # 选区蒙层样式
│   └── preview-url-bridge.js  # iframe 内 URL 同步桥接脚本
├── popup/
│   ├── popup.html             # 扩展弹窗页面
│   ├── popup.css              # iOS 卡片风格样式
│   └── popup.js               # 弹窗逻辑，渲染平台按钮
├── sidepanel/
│   ├── sidepanel.html         # 侧面板页面
│   ├── sidepanel.css          # 与 Popup 统一的 iOS 卡片样式
│   └── sidepanel.js           # 侧面板逻辑（URL加载、比例选择、缩放、截图）
└── shared/
    ├── presets.js             # 平台预设数据（PLATFORM_PRESETS 常量）
    ├── platform-icons.js      # 9 大平台品牌 SVG 图标 + 品牌色
    └── utils.js               # 通用工具函数
```

---

## 技术架构

### Chrome MV3 扩展
- **Manifest V3**：使用 Service Worker 替代 Background Page
- **权限**：`activeTab`、`debugger`、`declarativeNetRequest`、`downloads`、`sidePanel`、`scripting`、`webNavigation`
- **CSP 绕过**：通过 `declarativeNetRequest` 动态规则移除 `X-Frame-Options` 和 `Content-Security-Policy` 响应头，使侧面板 iframe 可加载任意 URL

### 截图流程（当前页面）
```
用户点击按钮 → content/overlay.js 注入蒙层 →
用户拖拽框选 → 计算选区坐标（含 devicePixelRatio）→
service-worker.js captureVisibleTab() → Canvas 裁剪 →
按平台目标尺寸 drawImage → base64 → chrome.downloads
```

### URL 预览截图流程
```
用户输入 URL → enableFrameHeaders（移除CSP）→
iframe 加载页面 → 用户在 iframe 内浏览导航（URL 实时同步）+ 滚动到目标位置 →
用户选择比例+缩放 → getIframeScroll（postMessage 取实时滚动位置）→
captureUrlPreview（按当前 URL + scrollY 截图）→ debugger.attach →
scrollTo（触发懒加载）→ Page.captureScreenshot（clip.y=scrollY + captureBeyondViewport）→
Canvas 按 clip 区域裁剪 → 居中截取 → 导出 PNG
```

### URL 实时同步原理
侧面板 iframe 加载页面后，用户可以继续在预览里点击链接跳转，截图时需要用当前页而非初始 URL。这通过三重机制保障：

1. **内容脚本桥接** (`content/preview-url-bridge.js`)：注入所有 iframe 中，监听 `popstate`/`hashchange`、拦截 `pushState/replaceState`、监听链接点击，通过 `chrome.runtime.sendMessage` 把实时 URL 上报给侧栏
2. **webNavigation 兜底**：侧栏同时监听 `onCommitted`、`onHistoryStateUpdated`、`onReferenceFragmentUpdated`，覆盖内容脚本未触达的场景
3. **`isCapturing` 保护锁**：截图期间后台会临时打开新标签页加载 URL，这会触发同源导航事件；用 `isCapturing` 标记屏蔽截图过程中的 URL 更新，防止 `currentUrl` 被污染回旧页面

### 缩放与布局分离原理
侧面板预览有两种操作：**加载页面**（`applyRatio()`）和**调整布局**（`relayoutPreview()`）。  
早期 zoom 和比例切换都调 `applyRatio()`，会重置 `iframe.src`，导致 iframe 内的导航被清空跳回初始页。

**正确方案**：抽取 `relayoutPreview()` 只做 wrapper 尺寸 + CSS transform 调整，**不修改 src**：
- `applyRatio()` = 全量加载（设置 src、显示 loading、重设 onload/onerror），仅在点击"加载"按钮时触发
- `relayoutPreview()` = 纯布局更新，zoom 调整和比例切换（已加载时）均调此函数，保留 iframe 内用户导航状态

---

## 设计规范

整体遵循 **iOS 系统卡片风格**，Popup 与侧面板设计统一。

| 设计元素 | 值 |
|---------|-----|
| 页面背景 | `#F2F2F7`（iOS 系统灰） |
| 卡片背景 | `#FFFFFF` |
| 卡片圆角 | `12px` |
| 卡片阴影 | `0 1px 3px rgba(0,0,0,0.05)` |
| 主强调色 | `#E8282B`（红色，参考小红书品牌色） |
| 深色按钮 | `#1a1a2e` |
| 禁用色 | `#C7C7CC` |
| 字体 | `-apple-system, BlinkMacSystemFont, 'PingFang SC'` |

平台按钮 hover 时变为各平台品牌色（通过 CSS 变量 `--brand` 传递）。

---

## 安装方法

1. 打开 Chrome，进入 `chrome://extensions/`
2. 开启右上角「开发者模式」
3. 点击「加载已解压的扩展程序」
4. 选择 `social-media-screenshot/` 目录
5. 工具栏出现扩展图标即安装成功

---

## 使用方法

### 当前页面截图
1. 打开任意网页，调整好页面显示内容
2. 点击工具栏中的扩展图标
3. 选择目标平台，点击对应的尺寸规格按钮
4. 在页面上拖拽选择截图区域（会出现红色蒙层辅助框选）
5. 松开鼠标，自动裁剪并下载图片

### URL 预览截图
1. 点击 Popup 右上角的侧面板按钮，打开侧面板
2. 在输入框粘贴目标网址，点击「加载」
3. 选择输出比例（默认选中 3:4）
4. 使用缩放滑块调整页面显示比例（30%～200%，默认 100%）
5. 点击「📸 截图保存」导出图片

---

## 关键问题与解决记录

### 1. Service Worker 初始化失败
**问题**：MV3 Service Worker 在某些情况下无法正常响应消息  
**解决**：在 service-worker.js 顶部确保事件监听器在 install/activate 之前注册，避免 SW 休眠后消息丢失

### 2. 截图分辨率低
**问题**：早期截图模糊，实际像素与设备像素不匹配  
**解决**：在内容脚本中使用 `window.devicePixelRatio` 缩放坐标，Canvas 使用目标分辨率（如 1080px）进行高清绘制

### 3. 选区与截图不一致
**问题**：框选区域与最终截图内容偏移  
**解决**：统一坐标系，将页面 CSS 像素坐标乘以 `devicePixelRatio` 后再传给 Service Worker 进行裁剪

### 4. iframe 无法加载部分网页
**问题**：飞书、Notion 等网站有严格的 `X-Frame-Options: SAMEORIGIN`  
**解决**：使用 `declarativeNetRequest` 动态注入规则，在响应头级别移除 `x-frame-options` 和 `content-security-policy`

### 5. 侧边栏截图丢失左侧目录
**问题**：截图时 clip 区域从左上角开始，导致超宽 iframe 左侧内容被截断  
**解决**：将 clip.x 改为居中计算：`clipX = (preset.width - clipW) / 2`

### 7. 预览 iframe 导航后截图仍为初始页面
**问题**：在 URL 预览侧栏中，用户点击页面内链接跳转后，截图依然保存的是最初加载的 URL 对应的页面，而非当前浏览的页面  
**根本原因**：跨域 iframe 不允许直接读取 `contentWindow.location.href`，且 `webNavigation` 事件在后台截图时也会被后台标签页的同源导航事件所污染  
**解决**：三重机制协同保障 URL 实时同步：  
- `content/preview-url-bridge.js`（`all_frames: true`）注入所有 iframe，用 `window.self !== window.top` 判断是否在 iframe 中，监听页面导航事件并上报 URL  
- `webNavigation` 兜底监听所有导航事件  
- `isCapturing` 标记在截图期间屏蔽 URL 更新，防止后台截图标签页的导航事件污染 `currentUrl`

### 8. zoom/比例切换导致 iframe 重置导航
**问题**：调整缩放或切换比例后，iframe 自动刷新回初始 URL，丢失用户在预览内的导航状态  
**根本原因**：`applyRatio()` 会设置 `iframe.src`，早期 zoom 和比例切换都复用这个函数，每次操作都触发 src 赋值  
**解决**：抽取 `relayoutPreview()` 纯布局函数，只更新 wrapper 尺寸和 CSS transform，**绝不修改 src**；zoom 调整和已加载时的比例切换均改调 `relayoutPreview()`

### 9. 滚动预览后截图仍为页面顶部
**问题**：在预览 iframe 内向下滚动到目标位置后点击截图，导出的图片依然是页面刚加载时的顶部内容，没有反映滚动后的视图  
**根本原因**：截图时后台会新建标签页**重新加载** URL，新标签页始终从页面顶部开始，完全忽略了用户在 iframe 内的滚动位置  

**两个踩坑点（第一版修复无效的原因）**：
1. **MV3 Service Worker 是临时的**——曾尝试让内容脚本把滚动位置上报给 SW 缓存（`lastPreviewScroll`），但 SW 会在空闲后被销毁，缓存随时丢失，截图时读到的往往是 0
2. **`window.scrollTo` 后再截图不可靠**——曾尝试在后台标签页执行 `scrollTo` 再 `Page.captureScreenshot`，但 `captureScreenshot` 的渲染 surface 不一定同步反映滚动状态（`captureBeyondViewport: false` 时），截出来还是顶部

**最终方案（两处协同）**：
- **滚动位置获取改用 postMessage 实时索取**：点击截图的瞬间，`sidepanel.js` 的 `getIframeScroll()` 向 iframe 内的内容脚本发 `postMessage`（专为跨域设计，跨域页面也能取值），内容脚本回传当前 `scrollX/scrollY`，带 400ms 超时兜底；同源页面则直接读 `contentWindow.scrollY`。不再依赖会丢失的 SW 缓存
- **截图改用 `clip.y = scrollY` 裁取整页**：`finishUrlPreviewCapture()` 改用 `captureBeyondViewport: true` + `clip`，直接从整页中裁取从 `y = scrollY` 起的区域，**不依赖可视区滚动状态**，确定性更强；同时仍先执行一次 `scrollTo`（触发懒加载图片渲染），等 600ms 后再截

---

## 文件关键逻辑速查

| 文件 | 关键函数/位置 | 说明 |
|------|-------------|------|
| `background/service-worker.js` | `captureUrlPreview()` | URL预览截图主流程（debugger attach → screenshot → clip） |
| `background/service-worker.js` | `finishUrlPreviewCapture()` | 截图裁剪逻辑：先 `scrollTo` 触发懒加载，再用 `clip.y = scrollY` + `captureBeyondViewport` 裁取滚动后区域 |
| `content/preview-url-bridge.js` | `message` 监听（`__smsScreenshot`） | 响应侧栏 postMessage，回传 iframe 实时滚动位置（跨域安全） |
| `sidepanel/sidepanel.js` | `getIframeScroll()` | 截图前实时获取 iframe 滚动位置（同源直读 / 跨域 postMessage + 超时兜底） |
| `content/overlay.js` | `startOverlay()` | 注入蒙层、处理鼠标拖拽选区 |
| `content/preview-url-bridge.js` | `window.self !== window.top` 检测 | iframe 内 URL 实时同步桥接，拦截导航事件上报给侧栏 |
| `sidepanel/sidepanel.js` | `relayoutPreview()` | 纯布局更新（不修改 src），保留 iframe 导航状态 |
| `sidepanel/sidepanel.js` | `applyRatio()` | iframe缩放居中逻辑（marginLeft + transformOrigin），仅加载时调用 |
| `sidepanel/sidepanel.js` | `buildRatioChips()` | 渲染比例选项，默认选中 3:4 |
| `popup/popup.js` | `renderPlatforms()` | 渲染平台列表，注入品牌 SVG 和颜色 |
| `shared/presets.js` | `PLATFORM_PRESETS` | 所有平台的尺寸数据源 |
| `shared/platform-icons.js` | `PLATFORM_ICONS` | 9个平台的品牌色和 inline SVG |

---

## 开源协议

本项目基于 [MIT License](LICENSE) 开源。

---

*最后更新：2026-06-03（新增滚动后截图支持：postMessage 取滚动位置 + clip.y 裁取整页）*
