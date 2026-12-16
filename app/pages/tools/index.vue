<script setup lang="ts">
import { matchesToolQuery, tools, type ToolDefinition } from '~/data/tools'

useSeoMeta({ title: '小工具 · Hollow’s Space', description: '文字识别、JSON 格式化、编码转换、动态验证码与 JavaScript 运行。' })

type Category = '全部' | ToolDefinition['category']
const categories: { name: Category; icon: string }[] = [
  { name: '全部', icon: 'ri-layout-grid-line' },
  { name: '文字与编码', icon: 'ri-text' },
  { name: '开发与安全', icon: 'ri-terminal-box-line' },
  { name: '日常效率', icon: 'ri-flashlight-line' }
]
const query = ref('')
const category = ref<Category>('全部')
const matchingTools = computed(() => tools.filter(tool => matchesToolQuery(tool, query.value)))
const filters = computed(() => categories.map(item => ({
  ...item,
  tools: matchingTools.value.filter(tool => item.name === '全部' || tool.category === item.name)
})))
const filteredTools = computed(() => filters.value.find(item => item.name === category.value)!.tools)

function clearFilters() {
  query.value = ''
  category.value = '全部'
}
</script>

<template>
  <div class="catalog site-width">
    <div class="directory-heading">
      <h1 id="tools-title">小工具<span role="status">共 {{ filteredTools.length }} 个</span></h1>
      <label class="tool-search">
        <i class="ri-search-line" aria-hidden="true" />
        <input v-model="query" type="search" aria-label="搜索工具" placeholder="搜索工具" />
      </label>
    </div>
    <aside class="catalog-sidebar" aria-label="工具筛选">
      <section class="categories" aria-labelledby="categories-title">
        <h2 id="categories-title"><i class="ri-folder-3-line" aria-hidden="true" />工具分类</h2>
        <div class="category-options">
          <button
            v-for="item in filters"
            :key="item.name"
            type="button"
            :aria-pressed="category === item.name"
            @click="category = item.name"
          >
            <i :class="item.icon" aria-hidden="true" />{{ item.name }}
            <span>{{ item.tools.length }}</span>
          </button>
        </div>
      </section>
    </aside>

    <section class="directory" aria-labelledby="tools-title">
      <div v-if="filteredTools.length" class="tool-list">
        <NuxtLink v-for="tool in filteredTools" :key="tool.id" :to="`/tools/${tool.id}`" class="tool-row">
          <ToolIcon :tool="tool" />
          <div>
            <h2>{{ tool.name }}</h2>
            <p>{{ tool.summary }}</p>
          </div>
          <i class="ri-arrow-right-up-line tool-arrow" aria-hidden="true" />
        </NuxtLink>
      </div>
      <div v-else class="empty-state" role="status">
        <i class="ri-search-line" aria-hidden="true" />
        <p>没有找到相关工具</p>
        <button type="button" class="quiet-button" @click="clearFilters">清除筛选</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.catalog {
  --site-max-width: 1280px;
  display: grid;
  grid-template-columns: 248px minmax(0, 1fr);
  grid-template-rows: auto 1fr;
  align-items: start;
  column-gap: 36px;
  padding-top: 30px;
}
.catalog h1, .catalog h2 { letter-spacing: 0; }
.catalog-sidebar {
  grid-area: 1 / 1 / 3 / 2;
  position: sticky;
  top: var(--sticky-top);
  max-height: calc(100dvh - var(--sticky-top) - 24px);
  overflow-y: auto;
  border-right: 1px solid var(--border-color);
  padding: 8px 24px 12px 0;
}
.catalog-sidebar h2 { display: flex; gap: 8px; align-items: center; margin-bottom: 14px; font-size: 16px; }
.catalog-sidebar h2 i { color: var(--text-muted); font-size: 18px; }
.catalog-sidebar button {
  background: none;
  border: 0;
  border-radius: 5px;
  font-size: 15px;
  color: var(--text-secondary);
}
.catalog-sidebar button:focus-visible { outline-offset: -2px; }
.category-options { display: grid; gap: 4px; }
.category-options button {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 42px;
  padding: 7px 12px;
}
.category-options button i { font-size: 18px; line-height: 1; }
.category-options button span { margin-left: auto; font-size: 13px; font-variant-numeric: tabular-nums; }
.category-options button:hover { background: var(--bg-soft); }
.category-options button[aria-pressed="true"] { font-weight: 600; background: var(--accent-soft); color: var(--accent); }
.directory-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border-color);
}
.directory-heading h1 { display: flex; align-items: baseline; gap: 12px; font-size: 22px; }
.directory-heading h1 span { color: var(--text-muted); font-size: 13px; font-weight: 400; }
.tool-search {
  display: flex;
  align-items: center;
  gap: 9px;
  width: min(45%, 276px);
  min-height: 40px;
  padding: 6px 12px;
  border: 1px solid var(--border-color);
  border-radius: 6px;
  background: var(--bg-soft);
  color: var(--text-muted);
}
.tool-search:focus-within { border-color: var(--accent); color: var(--accent); }
.tool-search input {
  width: 100%;
  min-width: 0;
  padding: 0;
  border: 0;
  outline: none;
  background: none;
  color: var(--text-main);
  font-size: 14px;
}
.tool-search input::placeholder { color: var(--text-muted); }
.tool-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 40px; }
.tool-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 15px;
  align-items: center;
  padding: 23px 4px;
  border-bottom: 1px solid var(--border-color);
  overflow-wrap: anywhere;
}
.tool-row h2 { font-size: 18px; font-weight: 600; transition: color .2s; }
.tool-row p { margin-top: 7px; color: var(--text-secondary); font-size: 14px; line-height: 1.65; text-wrap: balance; }
.tool-arrow { color: var(--text-muted); font-size: 18px; line-height: 1.35; transition: color .2s, transform .2s; }
.tool-row:is(:hover, :focus-visible) :is(h2, .tool-arrow) { color: var(--accent); }
.tool-row:is(:hover, :focus-visible) .tool-arrow { transform: translate(2px, -2px); }

@media (max-width: 1150px) {
  .catalog { grid-template-columns: 212px minmax(0, 1fr); column-gap: 26px; }
  .catalog-sidebar { padding-right: 18px; }
  .tool-list { --icon-size: 40px; column-gap: 24px; }
  .tool-row { padding-inline: 0; gap: 12px; }
}
@media (max-width: 950px) {
  .tool-list { grid-template-columns: minmax(0, 1fr); }
  .tool-row { padding-block: 18px; }
}
@media (max-width: 700px) {
  .catalog { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto; padding-top: 18px; }
  .catalog-sidebar { grid-area: auto; position: static; max-height: none; padding: 0; border: 0; }
  .categories h2 { display: none; }
  .category-options { display: flex; justify-content: space-between; border-bottom: 1px solid var(--border-color); }
  .category-options button {
    justify-content: center;
    padding: 6px 4px;
    min-width: 44px;
    min-height: 44px;
    font-size: 14px;
    border-bottom: 2px solid transparent;
    border-radius: 0;
  }
  .category-options button[aria-pressed="true"] { border-color: var(--accent); background: none; }
  .category-options button i, .category-options button span { display: none; }
  .directory-heading { padding-bottom: 10px; gap: 8px; border-bottom: 0; }
  .directory-heading h1 { gap: 8px; font-size: 20px; }
  .directory-heading h1 span { font-size: 12px; }
  .tool-search { width: min(56%, 260px); min-height: 38px; padding: 4px 9px; gap: 6px; }
  .tool-search input { font-size: 16px; }
  .tool-row h2 { font-size: 17px; }
  .tool-row p { margin-top: 5px; }
}
@media (max-width: 360px) {
  .category-options button { font-size: 13px; padding-inline: 2px; }
  .directory-heading h1 { font-size: 18px; }
}
</style>
