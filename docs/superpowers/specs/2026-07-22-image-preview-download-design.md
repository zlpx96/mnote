# 图片预览与下载 设计文档

**日期**：2026-07-22
**目标**：在文件列表（FileTree）中，点击图片文件时以 Lightbox 浮层预览，并提供下载按钮。当前非 `.md` 文件被置灰且不可点击。

## 背景与现状

- `FileTree.vue`：非 `.md` 文件（含图片）显示为 `disabled`（置灰、`·` 图标），点击无反应。已有图片**上传**按钮（↑）。
- `MarkdownView.vue`：仅处理文本。Markdown 内嵌图片通过 `raw.githubusercontent.com` URL 渲染，**不支持私库**（raw URL 不带鉴权）。
- `useGitProvider.js`：`getFileContent()` 用 `atob` + `TextDecoder('utf-8')` 解码，**会破坏二进制图片数据**。无任何二进制获取方法。
- App 支持私库（通过 token 鉴权），因此图片获取必须走鉴权 API，不能用 raw URL。

## 范围

- 支持的图片类型：`png / jpg / jpeg / gif / webp / svg / bmp / ico`。
- 预览形式：Lightbox 浮层（点空白/✕ 关闭，移动端无 ESC）。
- 不做列表缩略图，不做 PDF/音视频，不做持久化缓存（图片可达 50MB，localStorage 装不下）。

## 架构

采用「新增 `getFileBlob` API + 独立 `ImageLightbox.vue` 组件 + FileTree 集成」方案，与现有「composable 抽 API、组件各司其职」架构一致。

### 数据流

```
FileTree.handleClick(图片项)
  → openLightbox(item)
  → useGitProvider.getFileBlob(owner, repo, path) → Blob
  → URL.createObjectURL(blob) → blob URL
  → 传给 ImageLightbox :src
  → 用户点下载：用 blob URL + <a download> 触发保存
  → 用户关闭：closeLightbox() → URL.revokeObjectURL()
```

## 组件设计

### 1. `useGitProvider.js` — 新增 `getFileBlob(owner, repo, path)`

返回 `Blob`。**GitHub 与 Gitee 分支必须分开写**，因为返回格式不同：

- **GitHub**：请求加 `Accept: 'application/vnd.github.raw'`，API 直接返回原始二进制字节，`await res.blob()` 即可。不走 base64，省 33% 流量。
- **Gitee**：contents 接口只返回 JSON 包裹的 base64，`res.blob()` 会拿到 JSON 文本而非图片字节。必须 `res.json()` → 取 `content` 字段（先 `.replace(/\n/g, '')`）→ `atob` → `Uint8Array.from(binary, c => c.charCodeAt(0))` → `new Blob([bytes], { type: mime })`。`mime` 由文件扩展名查小映射表得到（`png→image/png`、`jpg/jpeg→image/jpeg`、`gif→image/gif`、`webp→image/webp`、`svg→image/svg+xml`、`bmp→image/bmp`、`ico→image/x-icon`），查不到则省略 type。

**错误处理**：复用现有约定 —— 401 → `throw new Error('UNAUTHORIZED')`；403/429 → `RATE_LIMIT:${reset}`（GitHub）或 `RATE_LIMIT:0`（Gitee/通用）；404 → `Failed to get file: 404`。

注意：现有 `request()` helper 只处理状态码并返回 `res`，本身不读 body。`getFileBlob` 需自行调用 `fetch` 并复用同一套状态码判定逻辑（GitHub raw 分支的 headers 与默认 `_headers` 不同，不能直接套 `request()`）。

### 2. `ImageLightbox.vue` — 纯展示组件

**Props：**
- `src`（String）：blob URL，有图时才非空
- `fileName`（String）：下载文件名
- `loading`（Boolean）：加载中
- `error`（String）：加载失败信息

**Emits：** `close`

**模板：**
```
<div class="lightbox-overlay" @click.self="emit('close')">
  <div class="lightbox-toolbar">
    <span class="lightbox-name">{{ fileName }}</span>
    <button @click="download">下载</button>
    <button @click="emit('close')">✕</button>
  </div>
  <div v-if="loading" class="lightbox-status">加载中...</div>
  <div v-else-if="error" class="lightbox-status lightbox-error">{{ error }}</div>
  <img v-else :src="src" class="lightbox-img" />
</div>
```

**下载实现：** 创建 `<a>`，`href = props.src`，`download = props.fileName`，`appendChild` → `click()` → `remove()`。blob URL 配 `<a download>` 在 iOS Safari 触发「存储到文件」，Android Chrome 触发下载。

**关闭交互：**
- 点遮罩空白（`@click.self`）关闭
- 工具栏 ✕ 按钮关闭
- 不 push 历史项、不监听 popstate（Lightbox 是浮层非路由页，避免与返回键语义冲突）
- 移动端无 ESC，靠点空白和 ✕ 关闭

**样式：** `position: fixed; inset: 0; z-index: 1000;` 黑色半透明遮罩；图片 `max-width: 90vw; max-height: 90vh; object-fit: contain;`；工具栏顶部固定。

**内存管理：** blob URL 的 `createObjectURL` / `revokeObjectURL` 都在**父组件 FileTree** 做，Lightbox 不持有 URL 生命周期。

**安全：** SVG 以 blob URL 在 `<img>` 标签中渲染，`<img>` 不执行脚本，与现有 XSS 防护（`renderer.html = () => ''`、不用 `v-html`）一致。绝不用 `iframe` 或 `v-html` 渲染 SVG。

### 3. `FileTree.vue` 集成

**图片判定 helper（脚本顶部）：**
```js
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|bmp|ico)$/i
const isImage = (name) => IMAGE_EXT.test(name)
```

**列表项改动：**
- 图标：`item.type === 'dir' ? '📁' : isImage(item.name) ? '🖼️' : item.name.endsWith('.md') ? '📄' : '·'`
- disabled 条件：`item.type === 'file' && !item.name.endsWith('.md') && !isImage(item.name)`（图片不再置灰）
- `handleClick`：新增 `else if (isImage(item.name)) { openLightbox(item) }` 分支

**状态与逻辑：**
```js
const lightboxSrc = ref('')
const lightboxName = ref('')
const lightboxLoading = ref(false)
const lightboxError = ref('')

async function openLightbox(item) {
  lightboxLoading.value = true
  lightboxError.value = ''
  lightboxName.value = item.name
  try {
    const { getFileBlob } = useGitProvider(storage.getPlatform(), storage.getToken())
    const blob = await getFileBlob(route.params.owner, route.params.repo, item.path)
    lightboxSrc.value = URL.createObjectURL(blob)
  } catch (e) {
    if (e.message === 'UNAUTHORIZED') { router.push('/setup'); return }
    lightboxError.value = '加载失败：' + e.message
  } finally {
    lightboxLoading.value = false
  }
}

function closeLightbox() {
  if (lightboxSrc.value) URL.revokeObjectURL(lightboxSrc.value)
  lightboxSrc.value = ''
  lightboxName.value = ''
  lightboxError.value = ''
}
```

**切目录前清理：** `navigateTo` 进入新目录前，若 Lightbox 开着，调用 `closeLightbox()`，避免悬空 blob URL。

**模板追加（`<ul>` 之后）：**
```html
<ImageLightbox
  v-if="lightboxSrc || lightboxLoading || lightboxError"
  :src="lightboxSrc"
  :file-name="lightboxName"
  :loading="lightboxLoading"
  :error="lightboxError"
  @close="closeLightbox"
/>
```

import：`import ImageLightbox from './ImageLightbox.vue'`

## 错误处理

| 场景 | 行为 |
|------|------|
| `UNAUTHORIZED`（401） | `router.push('/setup')` |
| `RATE_LIMIT:*` | Lightbox 内显示「API 限流，请稍后重试」 |
| 404 / 网络错误 | Lightbox 内显示「加载失败：xxx」 |
| 下载失败 | 不单独处理，复用 `<a download>` 原生行为 |

## 验证方式

项目无测试套件，手动验证：
1. `npm run dev` 启动 dev server
2. 进入含图片的仓库目录，确认图片项图标为 🖼️、不再置灰、可点击
3. 点击图片 → Lightbox 浮层出现、图片正常显示
4. 点下载按钮 → 触发保存到文件/相册
5. 点空白/✕ → 关闭，blob URL 释放
6. 私库图片能加载（鉴权生效，不走 raw URL）
7. `npm run build` 构建通过

## 不做（YAGNI）

- 列表缩略图（额外流量/限流压力）
- PDF / 音视频预览
- 图片持久化缓存
- MarkdownView 内嵌图片点击放大（本次仅做文件列表入口，但 ImageLightbox 组件可复用）
- 浏览历史项 / popstate 集成
