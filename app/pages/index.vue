<script setup lang="ts">
import { hottaCategories } from '~/data/site'
import { tools } from '~/data/tools'
import type { BlogDateMenuRes, BlogDateListRes, BlogItem } from '~/types/blog'
import { BaseAPI } from '~/utils/api'

useSeoMeta({ title: 'Hollow’s Space', description: 'Hollow 的个人主页：开发笔记、实用工具与幻塔资料查询。' })

const shortcuts = ['ocr', 'json', 'encode', 'image-host', 'color', 'one-line']
  .map(id => tools.find(tool => tool.id === id))
  .filter(tool => tool !== undefined)
const articles = ref<BlogItem[]>([])
const loading = ref(true)
const failed = ref(false)

async function loadArticles() {
  loading.value = true
  failed.value = false
  try {
    const menu = await BaseAPI.apiGet<BlogDateMenuRes>('blog/blog-date-menu')
    const latestMonths = [...(menu.data ?? [])].sort((a, b) => b.yearMonth.localeCompare(a.yearMonth)).slice(0, 3)
    const responses = await Promise.all(latestMonths.map(month =>
      BaseAPI.apiGet<BlogDateListRes>('blog/blog-date-list/' + encodeURIComponent(month.yearMonth))
    ))
    articles.value = responses.flatMap(response => response.data ?? [])
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.blogId - a.blogId)
      .slice(0, 4)
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(loadArticles)
</script>

<template>
  <div class="home-page">
    <HomeProfile />
    <div id="explore" class="home-content site-width">
      <section class="recent" aria-labelledby="recent-title" :aria-busy="loading">
        <div class="home-heading">
          <h2 id="recent-title"><i class="ri-quill-pen-line" aria-hidden="true" />最近文章</h2>
          <NuxtLink to="/blog-page" class="text-link">全部文章<i class="ri-arrow-right-line" aria-hidden="true" /></NuxtLink>
        </div>
        <div v-if="loading" role="status" aria-label="正在加载文章">
          <div v-for="n in 4" :key="n" class="loading-row">
            <span class="skeleton-line" /><span class="skeleton-line" />
          </div>
        </div>
        <div v-else-if="failed || !articles.length" class="recent-empty" role="status">
          <img src="~/assets/images/empty-boat.png" width="108" height="54" alt="" />
          <p>{{ failed ? '文章暂时无法加载' : '暂无文章' }}</p>
          <button v-if="failed" class="quiet-button" type="button" @click="loadArticles">
            <i class="ri-refresh-line" aria-hidden="true" />重新加载
          </button>
        </div>
        <ArticleList v-else :articles="articles" compact />
      </section>

      <aside class="shortcuts" aria-label="常用入口">
        <section aria-labelledby="tools-title">
          <div class="home-heading">
            <h2 id="tools-title"><i class="ri-tools-line" aria-hidden="true" />常用工具</h2>
            <NuxtLink to="/tools" class="text-link">全部工具<i class="ri-arrow-right-line" aria-hidden="true" /></NuxtLink>
          </div>
          <div class="tool-links">
            <NuxtLink v-for="tool in shortcuts" :key="tool.id" :to="`/tools/${tool.id}`">
              <ToolIcon :tool="tool" />{{ tool.name }}
            </NuxtLink>
          </div>
        </section>

        <section aria-labelledby="hotta-title">
          <div class="home-heading">
            <h2 id="hotta-title"><i class="ri-planet-line" aria-hidden="true" />幻塔资料</h2>
            <NuxtLink to="/hotta-page" class="text-link">进入资料库<i class="ri-arrow-right-line" aria-hidden="true" /></NuxtLink>
          </div>
          <div class="hotta-links">
            <NuxtLink v-for="item in hottaCategories" :key="item.slug" :to="`/hotta-page/${item.slug}`">
              <HottaCategoryIcon :category="item" />{{ item.name }}
            </NuxtLink>
          </div>
        </section>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.home-page { --site-max-width: 1240px; }
.home-content {
  display: grid;
  grid-template-columns: minmax(0, 1.8fr) minmax(352px, 1fr);
  gap: clamp(36px, 5vw, 80px);
  align-items: start;
  padding-top: 18px;
}
.home-heading, .home-heading h2 {
  display: flex;
  align-items: center;
  gap: 10px;
}
.home-heading {
  justify-content: space-between;
  padding-bottom: 15px;
  border-bottom: 1px solid var(--border-color);
}
.home-heading h2 { font-size: 19px; letter-spacing: 0; }
.home-heading h2 i { color: var(--accent); font-size: 21px; line-height: 1; }
.home-heading .text-link { font-weight: 500; gap: 5px; }
.recent :deep(.article-row) { padding-block: 20px; }
.recent :deep(h3) { letter-spacing: 0; text-wrap: balance; }
.recent :deep(.article-tags) { overflow-wrap: anywhere; }
.loading-row { display: grid; gap: 16px; padding-block: 25px; }
.loading-row span:first-child { width: 65%; height: 15px; }
.loading-row span:last-child { width: 30%; }
.recent-empty {
  display: grid;
  place-items: center;
  align-content: center;
  min-height: 310px;
  gap: 6px;
  color: var(--text-muted);
  font-size: 15px;
}
.recent-empty img { margin-bottom: 8px; image-rendering: pixelated; }
.recent-empty button { display: flex; align-items: center; gap: 6px; min-height: 38px; font-size: 14px; }
.recent-empty button:hover { color: var(--accent-hover); }
.shortcuts { --icon-size: 36px; display: grid; gap: 34px; }
.tool-links {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 14px;
  padding-top: 12px;
}
.tool-links a, .hotta-links a {
  display: flex;
  align-items: center;
  font-size: 15px;
  font-weight: 500;
  gap: 11px;
  min-height: 52px;
}
.hotta-links { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); padding-top: 16px; }
.hotta-links a { flex-direction: column; justify-content: center; gap: 6px; color: var(--text-secondary); font-size: 14px; }
.hotta-links .category-icon { border-radius: 8px; }
.shortcuts a:hover { color: var(--accent); }
.tool-links a:hover, .hotta-links a:hover { transform: translateY(-2px); }

@media (max-width: 1000px) {
  .home-content { grid-template-columns: minmax(0, 1fr) 316px; gap: 28px; }
  .shortcuts { --icon-size: 32px; }
  .tool-links a { gap: 8px; font-size: 14px; }
}
@media (max-width: 800px) {
  .home-content { grid-template-columns: minmax(0, 1fr); padding-top: 24px; }
  .home-heading { padding-bottom: 12px; }
  .home-heading h2 { font-size: 18px; }
  .recent :deep(.article-row) { padding-block: 16px; }
  .recent-empty { min-height: 172px; gap: 2px; }
  .shortcuts { gap: 24px; }
  .tool-links { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px 12px; }
  .tool-links a { min-height: 46px; }
  .hotta-links .category-icon { --icon-size: auto; color: inherit; background: none; font-size: 22px; line-height: 1.25; }
}
@media (max-width: 540px) {
  .tool-links { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
