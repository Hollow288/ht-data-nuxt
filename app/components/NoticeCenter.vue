<script setup lang="ts">
import { useNoticeStore, type NoticeKind } from '~/stores/notices'

const notices = useNoticeStore()
const labels = { error: '错误', warning: '警告', info: '提示', success: '成功' }
const priority: NoticeKind[] = ['error', 'warning', 'info', 'success']
const severity = computed(() => priority.find(kind => notices.items.some(item => item.kind === kind)))
const summary = computed(() => {
  const first = notices.items[0]
  if (!first) return ''
  const sameKind = notices.items.every(item => item.kind === first.kind)
  return `${notices.items.length} 条${sameKind ? labels[first.kind] : '消息'}`
})
const panel = useTemplateRef<HTMLElement>('panel')
const badge = useTemplateRef<HTMLButtonElement>('badge')
const hovered = ref(false)
const focused = ref(false)

watch(() => notices.items[0]?.id, () => {
  if (panel.value) panel.value.scrollTop = 0
  if (!notices.items.length) hovered.value = focused.value = false
}, { flush: 'post' })

watch([() => notices.items, () => notices.collapsed, hovered, focused], ([items, collapsed, over, focus], _, onCleanup) => {
  if (!items.length || over || focus) return
  const transient = items.filter(item => item.kind === 'success' || item.kind === 'info')
  if (collapsed && !transient.length) return
  const timer = setTimeout(() => {
    if (transient.length) transient.forEach(item => notices.dismiss(item.id))
    else if (!collapsed) notices.collapsed = true
  }, transient.length ? 3000 : 6500)
  onCleanup(() => clearTimeout(timer))
}, { immediate: true })

function toggle(event: MouseEvent | KeyboardEvent) {
  const selection = window.getSelection()
  if (event.type === 'click' && event.currentTarget === panel.value &&
    selection && !selection.isCollapsed && panel.value?.contains(selection.anchorNode)) return
  notices.collapsed = !notices.collapsed
  hovered.value = focused.value = false
  if (!event.detail) nextTick(() => (notices.collapsed ? badge.value : panel.value)?.focus())
}
</script>

<template>
  <Teleport to="body">
    <Transition name="notice">
      <div v-if="notices.items.length" class="notice-dock" :data-kind="severity"
        @pointerenter="hovered = $event.pointerType === 'mouse'" @pointerleave="hovered = false"
        @focusin="focused = true" @focusout="focused = false">
        <button v-if="notices.collapsed" ref="badge" type="button" class="notice-badge"
          :aria-label="'展开通知，' + summary" aria-expanded="false" @click="toggle">
          <span class="notice-dot" aria-hidden="true" />{{ summary }}
        </button>
        <section v-else ref="panel" class="notice-panel" tabindex="-1" aria-label="通知"
          @keydown.esc.stop.prevent="toggle" @click="toggle">
          <div v-for="(item, index) in notices.items" :key="item.id" class="notice-item" :data-kind="item.kind">
            <header>
              <span class="notice-dot" aria-hidden="true" />
              <span class="notice-title">{{ item.title ? item.title + ' · ' : '' }}{{ labels[item.kind] }}</span>
              <button v-if="index === 0" type="button" class="notice-action" title="收起通知" aria-label="收起通知"
                aria-expanded="true" @click.stop="toggle">
                <i class="ri-collapse-diagonal-line" aria-hidden="true" />
              </button>
              <button type="button" class="notice-action" title="关闭通知" aria-label="关闭通知" @click.stop="notices.dismiss(item.id)">
                <i class="ri-close-line" aria-hidden="true" />
              </button>
            </header>
            <p :role="item.kind === 'error' ? 'alert' : 'status'">{{ item.message }}</p>
          </div>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.notice-dock {
  position: fixed;
  z-index: 3100;
  right: max(12px, env(safe-area-inset-right));
  bottom: max(12px, env(safe-area-inset-bottom));
  max-width: calc(100vw - 24px - env(safe-area-inset-left) - env(safe-area-inset-right));
  color: var(--text-main);
  font-size: 14px;
  line-height: 1.5;
  transform-origin: bottom right;
}
[data-kind="error"] { --dot: #d13646; }
[data-kind="warning"] { --dot: #dc921f; }
[data-kind="info"] { --dot: #4488d4; }
[data-kind="success"] { --dot: #22986f; }
.notice-dot {
  flex: none;
  width: 6px;
  height: 6px;
  background: var(--dot);
  border-radius: 50%;
  box-shadow: 0 0 7px color-mix(in srgb, var(--dot) 50%, transparent);
}
.notice-panel, .notice-badge {
  background: var(--bg-card);
  border: 1px solid color-mix(in srgb, var(--text-main) 18%, var(--bg-card));
  cursor: pointer;
}
.notice-badge {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 32px;
  padding: 5px 13px;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 500;
  border-radius: 999px;
  box-shadow: 0 1px 5px #0000000d;
}
.notice-badge:hover { border-color: var(--text-muted); }
.notice-panel {
  width: 362px;
  max-width: inherit;
  max-height: min(440px, 50dvh);
  overflow: auto;
  overscroll-behavior: contain;
  border-radius: 14px;
  box-shadow: 0 18px 54px -12px #0002, 0 0 2px #0001;
}
.notice-item { padding: 12px 16px 21px; }
.notice-item + .notice-item { border-top: 1px solid var(--border-color); }
.notice-item header { display: flex; align-items: center; gap: 6px; margin-right: -4px; }
.notice-title {
  flex: 1;
  padding-left: 3px;
  color: var(--text-secondary);
  font: 12px/1.5 ui-monospace, Consolas, monospace;
  overflow-wrap: anywhere;
}
.notice-action {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  flex: none;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: color-mix(in srgb, var(--text-main) 6%, transparent);
  color: var(--text-secondary);
  font-size: 15px;
}
.notice-action:hover { background: var(--border-color); color: var(--text-main); }
.notice-item p { margin-top: 6px; white-space: pre-wrap; overflow-wrap: anywhere; }
.notice-enter-active, .notice-leave-active { transition: opacity .16s, transform .16s; }
.notice-enter-from, .notice-leave-to { opacity: 0; transform: scale(.96); }
@media (min-width: 701px) {
  body:has(.back-to-top) .notice-dock { bottom: 78px; }
}
@media (max-width: 700px) {
  .notice-dock {
    top: calc(var(--header-height) + max(10px, env(safe-area-inset-top)));
    bottom: auto;
    transform-origin: top right;
  }
  .notice-panel { width: 328px; max-height: 40dvh; }
  .notice-item { padding: 10px 14px 16px; }
  .notice-action { width: 34px; height: 34px; font-size: 17px; }
  .notice-badge { min-height: 36px; }
}
</style>
