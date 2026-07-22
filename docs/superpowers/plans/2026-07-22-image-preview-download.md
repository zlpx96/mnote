# 图片预览与下载 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在文件列表（FileTree）中点击图片文件时，以 Lightbox 浮层预览图片并支持下载，含私库鉴权。

**Architecture:** 在 `useGitProvider.js` 新增 `getFileBlob`（GitHub 走 raw Accept、Gitee 走 base64 解码，分支分开）；新建纯展示组件 `ImageLightbox.vue`（blob URL 展示 + 下载 + 关闭）；`FileTree.vue` 识别图片扩展名、点击打开 Lightbox、关闭时 `revokeObjectURL` 释放内存。

**Tech Stack:** Vue 3 (Composition API, `<script setup>`)、Vite 8、GitHub/Gitee Contents API。

## Global Constraints

- UI 文本为简体中文（错误提示、按钮文案），与现有代码一致。
- 2 空格缩进、Composition API `<script setup>` 模式。
- 私库必须走鉴权 API，**禁止**用 `raw.githubusercontent.com` 之类的 raw URL（不带 token，私库 404）。
- SVG 必须用 `<img>` 渲染，**禁止** `iframe` / `v-html`（防 XSS）。
- 项目无测试套件 / 无 linter；每个任务的验证门是 `npm run build` 通过 + 手动验证。
- 提交信息用小写前缀（`feat:` / `fix:`），与 git log 现有风格一致。

**Spec:** `docs/superpowers/specs/2026-07-22-image-preview-download-design.md`

---

## File Structure

| 文件 | 职责 | 动作 |
|------|------|------|
| `src/composables/useGitProvider.js` | 新增 `getFileBlob` + mime 映射 helper，返回二进制 `Blob` | 修改 |
| `src/views/ImageLightbox.vue` | 纯展示组件：blob URL 图片 + 下载按钮 + loading/error 态 + 关闭 | 新建 |
| `src/views/FileTree.vue` | 图片判定、列表图标/disabled、点击打开 Lightbox、blob URL 生命周期 | 修改 |

---

### Task 1: `getFileBlob` 数据层

**Files:**
- Modify: `src/composables/useGitProvider.js`

**Interfaces:**
- Produces: `getFileBlob(owner: string, repo: string, path: string) => Promise<Blob>`，并加入 `useGitProvider` 的 return 对象。错误约定与现有一致：401→`Error('UNAUTHORIZED')`，403/429→`Error('RATE_LIMIT:<reset>')` 或 `Error('RATE_LIMIT:0')`，404→`Error('Failed to get file: 404')`。

- [ ] **Step 1: 在 `useGitProvider.js` 顶部（`_headers` 函数之后、`export function useGitProvider` 之前）加 mime 映射 helper**

在 `src/composables/useGitProvider.js` 的第 22 行（`_headers` 函数闭合的 `}` 之后）插入：

```js
const MIME_BY_EXT = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
}

function extToMime(name) {
  const m = name.toLowerCase().match(/\.([a-z0-9]+)$/)
  return m ? (MIME_BY_EXT[m[1]] || null) : null
}
```

- [ ] **Step 2: 在 `useGitProvider` 内部、`getFileSha` 函数之后（`_writeFile` 之前）加 `getFileBlob` 函数**

在 `getFileSha` 函数（约第 90-99 行）闭合之后、`_writeFile`（约第 101 行）之前插入：

```js
  async function getFileBlob(owner, repo, path) {
    if (platform === 'gitee') {
      // Gitee 只返回 JSON 包裹的 base64，res.blob() 会拿到 JSON 文本，需手动解码
      const url = `${BASE}/repos/${owner}/${repo}/contents/${path}?access_token=${token}`
      const res = await fetch(url, { headers })
      if (res.status === 401) throw new Error('UNAUTHORIZED')
      if (res.status === 403 || res.status === 429) throw new Error('RATE_LIMIT:0')
      if (res.status === 404) throw new Error('Failed to get file: 404')
      if (!res.ok) throw new Error(`Failed to get file: ${res.status}`)
      const data = await res.json()
      const binary = atob(data.content.replace(/\n/g, ''))
      const bytes = Uint8Array.from(binary, c => c.charCodeAt(0))
      const mime = extToMime(path)
      return mime ? new Blob([bytes], { type: mime }) : new Blob([bytes])
    }
    // GitHub: 用 raw Accept 直接拿原始字节，不走 base64
    const url = `${BASE}/repos/${owner}/${repo}/contents/${path}`
    const ghHeaders = { ...headers, Accept: 'application/vnd.github.raw' }
    const res = await fetch(url, { headers: ghHeaders })
    if (res.status === 401) throw new Error('UNAUTHORIZED')
    if (res.status === 403 || res.status === 429) {
      const data = await res.clone().json().catch(() => ({}))
      const msg = data.message || ''
      if (msg.includes('rate limit')) {
        const reset = res.headers.get('X-RateLimit-Reset')
        throw new Error(`RATE_LIMIT:${reset}`)
      }
      throw new Error('RATE_LIMIT:0')
    }
    if (res.status === 404) throw new Error('Failed to get file: 404')
    if (!res.ok) throw new Error(`Failed to get file: ${res.status}`)
    return await res.blob()
  }
```

- [ ] **Step 3: 把 `getFileBlob` 加入 return 对象**

把 `useGitProvider` 末尾的 return 语句（约第 148 行）：

```js
  return { validateToken, searchRepos, getUserRepos, getContents, getFileContent, putFile, getFileSha, uploadFile }
```

改为：

```js
  return { validateToken, searchRepos, getUserRepos, getContents, getFileContent, putFile, getFileSha, uploadFile, getFileBlob }
```

- [ ] **Step 4: 构建验证**

Run: `npm run build`
Expected: 构建成功，无错误（`getFileBlob` 已导出，语法正确）。

- [ ] **Step 5: Commit**

```bash
git add src/composables/useGitProvider.js
git commit -m "feat: add getFileBlob for binary image fetch (github raw + gitee base64)"
```

---

### Task 2: `ImageLightbox.vue` 组件

**Files:**
- Create: `src/views/ImageLightbox.vue`

**Interfaces:**
- Consumes: 无（纯展示，由父组件传入 blob URL）
- Produces: 默认导出的 `ImageLightbox.vue` SFC。Props: `src: String`、`fileName: String`、`loading: Boolean`、`error: String`。Emits: `close`。

- [ ] **Step 1: 创建 `src/views/ImageLightbox.vue`**

完整文件内容：

```vue
<template>
  <div class="lightbox-overlay" @click.self="emit('close')">
    <div class="lightbox-toolbar">
      <span class="lightbox-name">{{ fileName }}</span>
      <button class="lightbox-download" @click="download" :disabled="!src">下载</button>
      <button class="lightbox-close" @click="emit('close')">✕</button>
    </div>
    <div v-if="loading" class="lightbox-status">加载中...</div>
    <div v-else-if="error" class="lightbox-status lightbox-error">{{ error }}</div>
    <img v-else :src="src" class="lightbox-img" :alt="fileName" />
  </div>
</template>

<script setup>
const props = defineProps({
  src: { type: String, default: '' },
  fileName: { type: String, default: '' },
  loading: { type: Boolean, default: false },
  error: { type: String, default: '' },
})

const emit = defineEmits(['close'])

function download() {
  if (!props.src) return
  const a = document.createElement('a')
  a.href = props.src
  a.download = props.fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
}
</script>

<style scoped>
.lightbox-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(0, 0, 0, 0.9);
  display: flex;
  flex-direction: column;
}

.lightbox-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  color: white;
  flex-shrink: 0;
}

.lightbox-name {
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}

.lightbox-download {
  background: rgba(255, 255, 255, 0.15);
  border: none;
  color: white;
  font-size: 14px;
  padding: 6px 14px;
  border-radius: 6px;
}

.lightbox-download:disabled {
  opacity: 0.4;
}

.lightbox-close {
  background: none;
  border: none;
  color: white;
  font-size: 20px;
  padding: 4px 8px;
}

.lightbox-status {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  font-size: 15px;
}

.lightbox-error {
  color: #ff8b8b;
}

.lightbox-img {
  max-width: 90vw;
  max-height: 85vh;
  object-fit: contain;
  margin: auto;
}
</style>
```

- [ ] **Step 2: 构建验证**

Run: `npm run build`
Expected: 构建成功（组件语法正确，尚无引用方，但 SFC 本身可编译）。

- [ ] **Step 3: Commit**

```bash
git add src/views/ImageLightbox.vue
git commit -m "feat: add ImageLightbox component for image preview & download"
```

---

### Task 3: `FileTree.vue` 集成

**Files:**
- Modify: `src/views/FileTree.vue`

**Interfaces:**
- Consumes: Task 1 的 `getFileBlob`、Task 2 的 `ImageLightbox.vue`。

- [ ] **Step 1: 加 import**

在 `src/views/FileTree.vue` 第 79 行（`import { useGitProvider } from '../composables/useGitProvider.js'`）之后加一行：

```js
import ImageLightbox from './ImageLightbox.vue'
```

- [ ] **Step 2: 加图片判定 helper**

在 `const storage = useStorage()`（约第 91 行）之后加：

```js
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|bmp|ico)$/i
const isImage = (name) => IMAGE_EXT.test(name)
```

- [ ] **Step 3: 改列表项图标**

把模板里（约第 65 行）：

```html
<span class="file-icon">{{ item.type === 'dir' ? '📁' : item.name.endsWith('.md') ? '📄' : '·' }}</span>
```

改为：

```html
<span class="file-icon">{{ item.type === 'dir' ? '📁' : isImage(item.name) ? '🖼️' : item.name.endsWith('.md') ? '📄' : '·' }}</span>
```

- [ ] **Step 4: 改 disabled 条件**

把 `<li>` 的 `:class`（约第 62 行）：

```html
:class="{ disabled: item.type === 'file' && !item.name.endsWith('.md') }"
```

改为：

```html
:class="{ disabled: item.type === 'file' && !item.name.endsWith('.md') && !isImage(item.name) }"
```

- [ ] **Step 5: 在 `copyPath` 函数之后加 Lightbox 状态与 open/close 逻辑**

在 `copyPath` 函数（约第 194-198 行）闭合之后插入：

```js
// 图片预览 Lightbox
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
    if (e.message === 'UNAUTHORIZED') {
      router.push('/setup')
      return
    }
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

- [ ] **Step 6: 在 `handleClick` 加图片分支**

把 `handleClick`（约第 242-248 行）：

```js
function handleClick(item) {
  if (item.type === 'dir') {
    navigateTo(item.path)
  } else if (item.name.endsWith('.md')) {
    router.push(`/repo/${route.params.owner}/${route.params.repo}/file/${item.path}`)
  }
}
```

改为：

```js
function handleClick(item) {
  if (item.type === 'dir') {
    navigateTo(item.path)
  } else if (item.name.endsWith('.md')) {
    router.push(`/repo/${route.params.owner}/${route.params.repo}/file/${item.path}`)
  } else if (isImage(item.name)) {
    openLightbox(item)
  }
}
```

- [ ] **Step 7: 在 `navigateTo` 开头关闭 Lightbox**

把 `navigateTo`（约第 237-240 行）：

```js
function navigateTo(path) {
  currentPath.value = path
  loadContents(path)
}
```

改为：

```js
function navigateTo(path) {
  closeLightbox()
  currentPath.value = path
  loadContents(path)
}
```

（`closeLightbox` 是 `function` 声明，会提升，在 `navigateTo` 中调用安全。）

- [ ] **Step 8: 在模板 `</ul>` 之后加 Lightbox 组件**

把模板末尾（约第 71 行 `</ul>` 之后、`</div>` 之前）：

```html
    </ul>
  </div>
</template>
```

改为：

```html
    </ul>

    <ImageLightbox
      v-if="lightboxSrc || lightboxLoading || lightboxError"
      :src="lightboxSrc"
      :file-name="lightboxName"
      :loading="lightboxLoading"
      :error="lightboxError"
      @close="closeLightbox"
    />
  </div>
</template>
```

- [ ] **Step 9: 构建验证**

Run: `npm run build`
Expected: 构建成功，无错误。

- [ ] **Step 10: Commit**

```bash
git add src/views/FileTree.vue
git commit -m "feat: preview & download images via lightbox in file tree"
```

---

### Task 4: 端到端手动验证

**Files:** 无（仅验证）

- [ ] **Step 1: 启动 dev server**

Run: `npm run dev`
Expected: Vite 启动，输出 `http://localhost:5173/mnote/`（base path `/mnote/`）。

- [ ] **Step 2: 验证公库图片预览**

在浏览器打开 dev server 地址，登录 token，进入一个含图片文件的仓库目录：
- 预期：图片项图标为 🖼️，**不再置灰**，可点击；其它非 md 文件仍置灰。
- 点击图片项 → Lightbox 浮层出现，图片正常显示。
- 点「下载」→ 触发浏览器保存（iOS Safari「存储到文件」，Android 下载）。
- 点空白处或 ✕ → 浮层关闭。

- [ ] **Step 3: 验证私库图片预览（若有私库 token）**

进入一个私有仓库的图片目录，点击图片：
- 预期：图片能正常加载（走鉴权 API，不走 raw URL）。若无私库可跳过本步。

- [ ] **Step 4: 验证错误态**

断网或用一个不存在的图片路径（如在浏览器手动触发）：
- 预期：Lightbox 浮层显示「加载失败：...」红色提示，可关闭。
- token 失效场景：跳转 `/setup`（复用现有 UNAUTHORIZED 流程）。

- [ ] **Step 5: 验证内存释放**

打开图片 → 关闭 → 再次打开另一张图片，反复几次：
- 预期：浏览器 DevTools Memory 无 blob URL 泄漏（`closeLightbox` 每次 revoke）。
- 切换目录时若 Lightbox 开着，浮层应关闭（`navigateTo` 调 `closeLightbox`）。

- [ ] **Step 6: 最终构建确认**

Run: `npm run build`
Expected: 构建成功，输出 `dist/`，无警告错误。

- [ ] **Step 7: 无需额外提交（本任务无代码改动）**

---

## Self-Review 记录

- **Spec coverage**：spec 的「数据层 / Lightbox 组件 / FileTree 集成 / 错误处理 / 验证 / 不做项」全部映射到 Task 1-4。mime 映射、Gitee 分支、GitHub raw、revoke、切目录清理、SVG 安全均覆盖。
- **Placeholder**：无 TBD/TODO；每步含完整代码或确切命令。
- **Type consistency**：`getFileBlob` 签名在 Task 1 定义、Task 3 消费一致；`ImageLightbox` 的 props（`src`/`fileName`/`loading`/`error`）在 Task 2 定义、Task 3 绑定一致；`closeLightbox`/`openLightbox`/`isImage` 命名前后一致。
