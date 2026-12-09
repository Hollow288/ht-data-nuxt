<script setup lang="ts">
import { createArticleTocMarkdown, renderArticleSummary } from '~/utils/articleMarkdown'
import { BaseAPI } from '~/utils/api'
import { markdownHeadingId, markdownHeadingText } from '~/utils/markdown'
import type { BlogPost, BlogPostRes } from '~/types/blog'

const route = useRoute()
const articleId = computed(() => typeof route.query.articleId === 'string' ? route.query.articleId : '')
const post = ref<BlogPost | null>(null)
const loading = ref(true)
const failed = ref(false)
const notFound = ref(false)
const activeHeading = ref('')
const desktopTocNav = ref<HTMLElement | null>(null)
const mobileTocDialog = ref<HTMLDialogElement | null>(null)
const mobileTocOpen = ref(false)
const tocMarkdown = createArticleTocMarkdown()
let version = 0
let scrollFrame = 0
let tocFollowTimer: ReturnType<typeof setTimeout> | undefined
let previousBodyOverflow: string | null = null
let mobileTocViewport: MediaQueryList | undefined
const content = computed(() => {
  const raw = post.value?.content ?? ''
  const lines = raw.split('\n')
  if (lines[0]?.replace(/^#\s+/, '').trim() === post.value?.title.trim()) return lines.slice(1).join('\n')
  return raw
})
const toc = computed(() => {
  const env = {}
  const tokens = tocMarkdown.parse(content.value, env)
  const counts = new Map<string, number>()
  return tokens.flatMap((token, index) => {
    if (token.type !== 'heading_open') return []
    const inline = tokens[index + 1]
    return [{
      id: markdownHeadingId(markdownHeadingText(inline), counts),
      level: Number(token.tag.slice(1)),
      html: tocMarkdown.renderer.renderInline(inline?.children ?? [], tocMarkdown.options, env)
    }]
  })
})
const readingTime = computed(() => Math.max(1, Math.ceil((post.value?.content.length ?? 0) / 450)))
const postTags = computed(() => (post.value?.tags ?? '').split(',').map(tag => tag.trim()).filter(Boolean))
const summaryHtml = computed(() => post.value?.summary ? renderArticleSummary(post.value.summary) : '')
useSeoMeta({ title: () => post.value ? post.value.title + ' · Hollow’s Space' : '阅读 · Hollow’s Space', description: () => post.value?.summary ?? 'Hollow 的文章与记录。' })

function resetMobileToc() {
  mobileTocOpen.value = false
  if (previousBodyOverflow !== null) {
    document.body.style.overflow = previousBodyOverflow
    previousBodyOverflow = null
  }
}
function closeMobileToc() {
  mobileTocDialog.value?.close()
  resetMobileToc()
}
async function openMobileToc() {
  const dialog = mobileTocDialog.value
  if (!dialog || dialog.open || !mobileTocViewport?.matches) return
  dialog.showModal()
  previousBodyOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  mobileTocOpen.value = true
  await nextTick()
  dialog.querySelector('[aria-current="location"]')?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
}
function onTocViewportChange(event: MediaQueryListEvent) {
  if (!event.matches) closeMobileToc()
}
async function selectHeading(id: string) {
  closeMobileToc()
  await navigateTo({ path: route.path, query: route.query, hash: '#' + id })
  await nextTick()
  // Numbered headings are not valid CSS selectors for Nuxt's default hash offset lookup.
  requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'auto' }))
}
function onHeadingLink(event: MouseEvent) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href^="#"]')
  if (!link) return
  let id = link.hash.slice(1)
  try { id = decodeURIComponent(id) } catch { /* Keep literal percent signs in heading IDs. */ }
  if (!document.getElementById(id)) return
  event.preventDefault()
  selectHeading(id)
}
async function loadPost() {
  closeMobileToc()
  clearTimeout(tocFollowTimer)
  activeHeading.value = ''
  const current = ++version
  loading.value = true
  failed.value = false
  notFound.value = false
  post.value = null
  if (!articleId.value) { loading.value = false; notFound.value = true; return }
  try {
    const res = await BaseAPI.apiGet<BlogPostRes>('blog/' + encodeURIComponent(articleId.value))
    if (current !== version) return
    if (!res.data) { notFound.value = true; return }
    post.value = res.data
  } catch (error: any) {
    if (current === version) {
      notFound.value = error?.statusCode === 404 || error?.status === 404
      failed.value = !notFound.value
    }
  } finally {
    if (current === version) {
      loading.value = false
      await nextTick()
      let targetId = route.hash.slice(1)
      try { targetId = decodeURIComponent(targetId) } catch { /* Keep literal percent signs in manually entered hashes. */ }
      const target = targetId ? document.getElementById(targetId) : null
      target?.scrollIntoView({ behavior: 'instant', block: 'start' })
      updateHeading()
    }
  }
}
function keepActiveTocVisible() {
  const nav = desktopTocNav.value
  const activeLink = nav?.querySelector<HTMLElement>('[aria-current="location"]')
  if (!nav || !activeLink || !nav.clientHeight) return

  const navTop = nav.getBoundingClientRect().top + nav.clientTop
  const linkBounds = activeLink.getBoundingClientRect()
  const padding = Math.min(24, Math.max(0, (nav.clientHeight - linkBounds.height) / 2))
  if (linkBounds.top >= navTop + padding && linkBounds.bottom <= navTop + nav.clientHeight - padding) return

  // Scroll only the directory, keeping nearby chapters visible without moving the article.
  nav.scrollBy({
    top: linkBounds.top - navTop - Math.max(0, (nav.clientHeight - linkBounds.height) / 2),
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
  })
}
function updateHeading() {
  clearTimeout(tocFollowTimer)
  tocFollowTimer = setTimeout(keepActiveTocVisible, 150)
  if (scrollFrame) return
  scrollFrame = requestAnimationFrame(() => {
    const headingThreshold = (document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 73) + 36
    activeHeading.value = toc.value[0]?.id ?? ''
    for (const heading of toc.value) {
      const node = document.getElementById(heading.id)
      if (node && node.getBoundingClientRect().top <= headingThreshold) activeHeading.value = heading.id
    }
    if (window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
      activeHeading.value = toc.value.at(-1)?.id ?? ''
    }
    scrollFrame = 0
  })
}
watch(articleId, loadPost)
onMounted(() => {
  loadPost()
  window.addEventListener('scroll', updateHeading, { passive: true })
  window.addEventListener('resize', updateHeading)
  mobileTocViewport = window.matchMedia('(max-width: 700px)')
  mobileTocViewport.addEventListener('change', onTocViewportChange)
})
onUnmounted(() => {
  version++
  closeMobileToc()
  window.removeEventListener('scroll', updateHeading)
  window.removeEventListener('resize', updateHeading)
  mobileTocViewport?.removeEventListener('change', onTocViewportChange)
  cancelAnimationFrame(scrollFrame)
  clearTimeout(tocFollowTimer)
})
</script>

<template>
  <div class="reader-page site-width">
    <NuxtLink to="/blog-page" class="reader-back"><i class="ri-arrow-left-line" aria-hidden="true" />回到文章</NuxtLink>
    <div v-if="loading" class="reader-loading" role="status" aria-label="正在加载文章"><div class="skeleton-line" /><div class="skeleton-line" /><div v-for="n in 5" :key="n" class="skeleton-line" /></div>
    <div v-else-if="failed || notFound" class="reader-error empty-state" role="status"><i class="ri-file-search-line" aria-hidden="true" /><h1>{{ notFound ? '文章不存在' : '文章加载失败' }}</h1><p>{{ notFound ? '文章可能已被移动或删除。' : '请稍后重试。' }}</p><button v-if="failed" class="secondary-button" @click="loadPost"><i class="ri-refresh-line" aria-hidden="true" />重新加载</button><NuxtLink v-else to="/blog-page" class="primary-button">浏览文章<i class="ri-arrow-right-line" aria-hidden="true" /></NuxtLink></div>
    <template v-else-if="post">
      <div class="reader-layout" :class="{ 'has-toc': toc.length > 0 }" @click="onHeadingLink">
        <div class="reading-content">
          <header class="reader-heading"><h1>{{ post.title }}</h1><div class="reader-meta"><span>Hollow</span><span>·</span><time :datetime="post.createdAt">{{ post.createdAt.slice(0, 10).replaceAll('-', '.') }}</time><span>·</span><span>约 {{ readingTime }} 分钟阅读</span></div><p v-if="summaryHtml" v-html="summaryHtml" /><div v-if="postTags.length" class="reader-tags"><NuxtLink v-for="tag in postTags" :key="tag" :to="{ path: '/blog-page', query: { tag } }">{{ tag }}</NuxtLink></div></header>
          <MarkdownContent :content="content" />
          <div class="reader-end"><NuxtLink to="/blog-page" class="text-link">返回文章列表 <i class="ri-arrow-right-line" aria-hidden="true" /></NuxtLink></div>
        </div>
        <aside v-if="toc.length" class="reader-toc">
          <p>本文目录<span>ON THIS PAGE</span></p>
          <nav ref="desktopTocNav" aria-label="本文目录">
            <a v-for="heading in toc" :key="heading.id" class="toc-link" :href="'#' + encodeURIComponent(heading.id)" :class="{ active: activeHeading === heading.id }" :aria-current="activeHeading === heading.id ? 'location' : undefined" :style="{ paddingLeft: 15 + Math.max(0, heading.level - 2) * 12 + 'px' }" v-html="heading.html" />
          </nav>
        </aside>
      </div>
      <template v-if="toc.length">
        <button class="mobile-toc-trigger" type="button" aria-label="打开文章目录" title="本文目录" aria-haspopup="dialog" aria-controls="reader-mobile-toc" :aria-expanded="mobileTocOpen" @click="openMobileToc">
          <i class="ri-list-check" aria-hidden="true" />
        </button>
        <dialog id="reader-mobile-toc" ref="mobileTocDialog" class="mobile-toc-dialog" aria-labelledby="mobile-toc-title" @close="resetMobileToc" @click="event => { if (event.target === event.currentTarget) closeMobileToc() }">
          <div class="mobile-toc-panel">
            <header class="mobile-toc-header">
              <div><h2 id="mobile-toc-title">本文目录<span>ON THIS PAGE</span></h2><p>{{ toc.length }} 个章节 · 点击跳转阅读</p></div>
              <button type="button" class="mobile-toc-close" aria-label="关闭文章目录" autofocus @click="closeMobileToc"><i class="ri-close-line" aria-hidden="true" /></button>
            </header>
            <nav class="mobile-toc-nav" aria-label="文章章节">
              <div class="mobile-toc-links">
                <a v-for="heading in toc" :key="heading.id" class="toc-link" :href="'#' + encodeURIComponent(heading.id)" :class="{ active: activeHeading === heading.id }" :aria-current="activeHeading === heading.id ? 'location' : undefined" :style="{ paddingLeft: 16 + Math.max(0, heading.level - 2) * 12 + 'px' }" @click.prevent="selectHeading(heading.id)" v-html="heading.html" />
              </div>
            </nav>
          </div>
        </dialog>
      </template>
    </template>
  </div>
</template>

<style scoped>
.reader-page { --site-max-width: 1240px; padding-top: 24px; }
.reader-back { display: inline-flex; align-items: center; gap: 8px; color: var(--accent); font-size: 15px; }
.reader-layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 40px; }
.reader-layout.has-toc { grid-template-columns: minmax(0, 1fr) 320px; }
.reading-content { min-width: 0; }
.reader-heading { padding: 20px 0 24px; margin-bottom: 24px; border-bottom: 1px solid var(--border-color); }
.reader-heading > h1 { font-size: clamp(27px, 3.2vw, 32px); font-weight: 700; line-height: 1.35; letter-spacing: -.025em; overflow-wrap: anywhere; }
.reader-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; color: var(--text-muted); font-size: 14px; margin-top: 14px; }
.reader-meta > span:first-child { color: var(--text-secondary); }
.reader-heading > p { color: var(--text-secondary); margin-top: 18px; padding-left: 14px; border-left: 2px solid var(--border-color); font-size: 17px; line-height: 1.7; overflow-wrap: anywhere; }
.reader-heading > p :deep(strong) { color: var(--text-main); font-weight: 600; }
.reader-heading > p :deep(code), .toc-link :deep(code) { padding: .12em .35em; border-radius: 3px; background: var(--bg-soft); color: var(--accent); font-family: Consolas, 'SFMono-Regular', 'Courier New', monospace; font-size: .88em; }
.reader-heading > p :deep(s) { color: var(--text-muted); }
.reader-tags { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; font-size: 13px; color: var(--accent); }
.reader-tags a { padding: 3px 9px; border-radius: 4px; background: var(--bg-soft); }
.reader-tags a:hover { text-decoration: underline; }
.reader-toc { position: sticky; top: var(--sticky-top); align-self: start; display: flex; flex-direction: column; max-height: calc(100dvh - var(--sticky-top) - 24px); min-height: 0; margin-top: 20px; }
.reader-toc > p { display: flex; flex-shrink: 0; align-items: baseline; gap: 10px; padding-bottom: 16px; font-size: 16px; font-weight: 700; color: var(--text-main); }
.reader-toc > p > span { font-size: 12px; font-weight: 400; color: var(--text-muted); letter-spacing: .04em; }
.reader-toc nav { min-height: 0; overflow-y: auto; overscroll-behavior-y: contain; border-left: 1px solid var(--border-color); }
.reader-toc nav a { display: block; padding-block: 6px; font-size: 15px; color: var(--text-muted); border-left: 2px solid transparent; margin-left: -1px; line-height: 1.65; overflow-wrap: anywhere; }
.reader-toc nav a.active { color: var(--accent); border-color: var(--accent); }
.reader-toc nav a:hover { color: var(--accent); }
.mobile-toc-trigger { display: none; position: fixed; right: 15px; bottom: calc(90px + env(safe-area-inset-bottom, 0px)); z-index: 90; width: 44px; height: 44px; padding: 0; place-items: center; border: 1px solid var(--border-color); border-radius: 50%; background: var(--bg-body); color: var(--accent); font-size: 23px; box-shadow: 0 4px 16px #0001; }
.mobile-toc-trigger:hover { border-color: var(--accent); }
.mobile-toc-dialog { position: fixed; inset: 0 0 0 auto; width: min(360px, 88vw); height: 100dvh; max-width: none; max-height: none; margin: 0; padding: 0; overflow: hidden; border: 0; border-left: 1px solid var(--border-color); background: var(--bg-body); color: var(--text-main); box-shadow: -10px 0 40px #0002; opacity: 0; transform: translateX(100%); transition: opacity .25s ease, transform .25s ease, display .25s allow-discrete, overlay .25s allow-discrete; }
.mobile-toc-dialog[open] { opacity: 1; transform: translateX(0); }
.mobile-toc-dialog::backdrop { background: #0006; backdrop-filter: blur(2px); }
@starting-style { .mobile-toc-dialog[open] { opacity: 0; transform: translateX(100%); } }
.mobile-toc-panel { display: flex; flex-direction: column; height: 100%; }
.mobile-toc-header { display: flex; flex-shrink: 0; align-items: flex-start; justify-content: space-between; gap: 12px; padding: max(22px, env(safe-area-inset-top, 0px)) 20px 20px; border-bottom: 1px solid var(--border-color); }
.mobile-toc-header h2 { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; font-size: 20px; font-weight: 600; }
.mobile-toc-header h2 span { color: var(--text-muted); font-size: 12px; font-weight: 400; letter-spacing: .04em; }
.mobile-toc-header p { margin-top: 7px; color: var(--text-muted); font-size: 14px; }
.mobile-toc-close { display: grid; flex-shrink: 0; place-items: center; width: 36px; height: 36px; padding: 0; border: 0; border-radius: 6px; background: transparent; color: var(--text-secondary); font-size: 24px; }
.mobile-toc-close:hover { color: var(--accent); background: var(--bg-soft); }
.mobile-toc-nav { flex: 1; min-height: 0; padding: 20px 20px max(24px, env(safe-area-inset-bottom, 0px)); overflow-y: auto; overscroll-behavior: contain; }
.mobile-toc-links { border-left: 1px solid var(--border-color); }
.mobile-toc-links a { display: block; margin-left: -1px; padding-block: 10px; padding-right: 8px; border-left: 2px solid transparent; color: var(--text-secondary); font-size: 15px; line-height: 1.7; overflow-wrap: anywhere; }
.mobile-toc-links a:hover, .mobile-toc-links a.active { color: var(--accent); }
.mobile-toc-links a.active { border-left-color: var(--accent); }
.reader-end { text-align: center; border-top: 1px solid var(--border-color); padding: 28px 0 12px; margin-top: 36px; }
.reader-end .text-link { font-size: 15px; }
.reader-error { padding: 85px 0; }
.reader-error h1 { font-size: 27px; font-weight: 550; margin-bottom: 18px; }
.reader-error p { font-size: 16px; margin-bottom: 25px; }
.reader-loading { padding-top: 50px; min-height: 500px; }
.reader-loading > div { margin-bottom: 23px; width: 70%; }
.reader-loading > div:first-child { height: 30px; width: 50%; }
.reader-loading > div:nth-child(2) { width: 25%; margin-bottom: 55px; }
@media (max-width: 1100px) {
  .reader-layout.has-toc { grid-template-columns: minmax(0, 1fr) 260px; gap: 32px; }
}
@media (max-width: 900px) {
  .reader-layout.has-toc { grid-template-columns: minmax(0, 1fr) 230px; gap: 28px; }
}
@media (max-width: 700px) {
  .reader-page { width: calc(100% - 40px); padding-top: 20px; }
  .reader-heading { padding-top: 20px; margin-bottom: 24px; }
  .reader-heading h1 { font-size: 27px; }
  .reader-heading > p { font-size: 16px; }
  .reader-meta { gap: 9px; font-size: 13px; }
  .reader-layout.has-toc { grid-template-columns: minmax(0, 1fr); }
  .reader-toc { display: none; }
  .mobile-toc-trigger { display: grid; }
  .reader-error h1 { font-size: 23px; }
}
</style>
