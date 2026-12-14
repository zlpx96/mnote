<template>
  <div class="page">
    <header class="page-header">
      <h1>我的仓库</h1>
      <div class="header-actions">
        <div class="platform-switch">
          <button
            :class="['plat-btn', platform === 'github' && 'active']"
            @click="switchPlatform('github')"
          >GitHub</button>
          <button
            :class="['plat-btn', platform === 'gitee' && 'active']"
            @click="switchPlatform('gitee')"
          >Gitee</button>
        </div>
        <button class="icon-btn" @click="showFavorites = !showFavorites" title="收藏">★</button>
        <button class="icon-btn" @click="handleAddBtn" :disabled="addingAll">{{ addingAll ? '…' : '＋' }}</button>
        <button class="icon-btn" @click="handleReset" title="重置 Token">⚙</button>
      </div>
    </header>
    <a href="./feedback.html" target="_blank" rel="noopener noreferrer"
       style="display:block;padding:12px 16px;color:var(--primary-color,#086558)">人工介入 · 反馈与确认 ↗</a>

    <p v-if="addAllError" class="add-all-error">{{ addAllError }}</p>

    <!-- 收藏面板 -->
    <div v-if="showFavorites" class="favorites-panel">
      <div class="favorites-header">收藏</div>
      <div v-if="favorites.length === 0" class="favorites-empty">还没有收藏</div>
      <ul v-else class="favorites-list">
        <li
          v-for="fav in favorites"
          :key="fav.owner + fav.repo + fav.path"
          class="fav-item"
          @click="router.push(`/repo/${fav.owner}/${fav.repo}/file/${fav.path}`)"
        >
          <span class="fav-title">{{ fav.title }}</span>
          <span class="fav-repo">{{ fav.owner }}/{{ fav.repo }}</span>
        </li>
      </ul>
    </div>

    <div v-if="repos.length === 0" class="empty">
      <p>还没有添加仓库</p>
      <button @click="handleAddBtn" :disabled="addingAll">{{ addingAll ? '导入中...' : '添加仓库' }}</button>
    </div>

    <ul v-else class="repo-list">
      <li v-for="repo in repos" :key="repo.full_name" class="repo-card">
        <div class="repo-info" @click="router.push(`/repo/${repo.full_name.split('/')[0]}/${repo.full_name.split('/')[1]}`)">
          <div class="repo-name">{{ repo.full_name }}</div>
          <div class="repo-desc">{{ repo.description || '无描述' }}</div>
        </div>
        <button class="remove-btn" @click.stop="handleRemove(repo.full_name)">✕</button>
      </li>
    </ul>

    <!-- 搜索弹窗 -->
    <div v-if="showSearch" class="modal-overlay" @click.self="showSearch = false">
      <div class="modal">
        <h2>添加仓库</h2>
        <input
          v-model="searchQuery"
          placeholder="搜索仓库名..."
          @keyup.enter="handleSearch"
          :disabled="searching"
        />
        <button @click="handleSearch" :disabled="searching || !searchQuery.trim()">
          {{ searching ? '搜索中...' : '搜索' }}
        </button>
        <p v-if="searchError" class="error">{{ searchError }}</p>
        <ul v-if="searchResults.length" class="search-results">
          <li
            v-for="r in searchResults"
            :key="r.full_name"
            @click="handleAdd(r)"
            class="search-result-item"
          >
            <span class="result-name">{{ r.full_name }}</span>
            <span v-if="r.private" class="badge">私有</span>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useStorage } from '../composables/useStorage.js'
import { useGitProvider } from '../composables/useGitProvider.js'

const router = useRouter()
const storage = useStorage()

const platform = ref(storage.getPlatform())
const repos = ref([])
const showSearch = ref(false)
const showFavorites = ref(false)
const favorites = ref([])
const searchQuery = ref('')
const searchResults = ref([])
const searching = ref(false)
const searchError = ref('')
const addingAll = ref(false)
const addAllError = ref('')

function loadData() {
  platform.value = storage.getPlatform()
  repos.value = storage.getRepos()
  favorites.value = storage.getFavorites()
}

onMounted(loadData)

function switchPlatform(p) {
  const token = storage.getToken(p)
  if (!token) {
    router.push('/setup')
    return
  }
  storage.setPlatform(p)
  loadData()
}

function handleRemove(fullName) {
  storage.removeRepo(fullName)
  repos.value = storage.getRepos()
}

function handleReset() {
  if (confirm('重置 Token 后需要重新登录，确认吗？')) {
    storage.clearToken()
    router.push('/setup')
  }
}

function handleAddBtn() {
  if (platform.value === 'gitee') {
    handleAddAll()
  } else {
    showSearch.value = true
  }
}

async function handleAddAll() {
  addingAll.value = true
  addAllError.value = ''
  try {
    const { getUserRepos } = useGitProvider(platform.value, storage.getToken(platform.value))
    const all = await getUserRepos()
    all.forEach(r => storage.addRepo(r))
    repos.value = storage.getRepos()
  } catch (e) {
    if (e.message === 'UNAUTHORIZED') {
      storage.clearToken()
      router.push('/setup')
    } else {
      addAllError.value = '获取仓库失败：' + e.message
    }
  } finally {
    addingAll.value = false
  }
}

async function handleSearch() {
  searching.value = true
  searchError.value = ''
  searchResults.value = []
  try {
    const { searchRepos } = useGitProvider(platform.value, storage.getToken(platform.value))
    searchResults.value = await searchRepos(searchQuery.value.trim())
  } catch (e) {
    if (e.message === 'UNAUTHORIZED') {
      storage.clearToken()
      router.push('/setup')
    } else {
      searchError.value = '搜索失败，请重试'
    }
  } finally {
    searching.value = false
  }
}

function handleAdd(repo) {
  storage.addRepo(repo)
  repos.value = storage.getRepos()
  showSearch.value = false
  searchQuery.value = ''
  searchResults.value = []
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  background: #f5f5f5;
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  background: white;
  border-bottom: 1px solid #e0e0e0;
  position: sticky;
  top: 0;
}

.page-header h1 {
  font-size: 20px;
  font-weight: 700;
}

.header-actions {
  display: flex;
  gap: 8px;
}

.icon-btn {
  background: none;
  border: none;
  font-size: 20px;
  padding: 4px 8px;
  color: #0969da;
}

.empty {
  text-align: center;
  padding: 64px 24px;
  color: #666;
}

.empty button {
  margin-top: 16px;
  padding: 10px 24px;
  background: #0969da;
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 15px;
}

.repo-list {
  list-style: none;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.repo-card {
  background: white;
  border-radius: 10px;
  padding: 14px 12px;
  display: flex;
  align-items: center;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}

.repo-info {
  flex: 1;
  cursor: pointer;
}

.repo-name {
  font-weight: 600;
  font-size: 15px;
}

.repo-desc {
  font-size: 13px;
  color: #666;
  margin-top: 2px;
}

.favorites-panel {
  background: white;
  margin: 12px;
  border-radius: 10px;
  overflow: hidden;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}

.favorites-header {
  font-size: 13px;
  font-weight: 600;
  color: #666;
  padding: 10px 16px 6px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.favorites-empty {
  padding: 16px;
  color: #999;
  font-size: 14px;
}

.favorites-list {
  list-style: none;
}

.fav-item {
  padding: 12px 16px;
  border-top: 1px solid #f0f0f0;
  cursor: pointer;
}

.fav-item:active {
  background: #f5f5f5;
}

.fav-title {
  display: block;
  font-size: 15px;
  font-weight: 500;
}

.fav-repo {
  display: block;
  font-size: 12px;
  color: #999;
  margin-top: 2px;
}

.remove-btn {
  background: none;
  border: none;
  color: #999;
  font-size: 16px;
  padding: 4px 8px;
}

.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,0.4);
  display: flex;
  align-items: flex-end;
  z-index: 100;
}

.modal {
  background: white;
  border-radius: 16px 16px 0 0;
  padding: 24px 16px;
  width: 100%;
  max-height: 70vh;
  overflow-y: auto;
}

.modal h2 {
  font-size: 18px;
  margin-bottom: 16px;
}

.modal input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid #d0d7de;
  border-radius: 8px;
  font-size: 15px;
  margin-bottom: 8px;
  outline: none;
}

.modal button {
  width: 100%;
  padding: 10px;
  background: #0969da;
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 15px;
}

.modal button:disabled {
  opacity: 0.5;
}

.error {
  color: #d1242f;
  font-size: 14px;
  margin-top: 8px;
}

.search-results {
  list-style: none;
  margin-top: 12px;
}

.search-result-item {
  padding: 12px 4px;
  border-bottom: 1px solid #f0f0f0;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
}

.result-name {
  flex: 1;
  font-size: 15px;
}

.badge {
  font-size: 11px;
  background: #f0f0f0;
  padding: 2px 6px;
  border-radius: 4px;
  color: #666;
}

.add-all-error {
  color: #d1242f;
  font-size: 13px;
  padding: 8px 16px 0;
}

.platform-switch {
  display: flex;
  border: 1px solid #d0d7de;
  border-radius: 6px;
  overflow: hidden;
}

.plat-btn {
  padding: 4px 10px;
  border: none;
  background: #f6f8fa;
  font-size: 12px;
  font-weight: 500;
  color: #666;
  cursor: pointer;
}

.plat-btn.active {
  background: #0969da;
  color: white;
}
</style>
