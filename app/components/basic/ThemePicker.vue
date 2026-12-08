<script setup lang="ts">
const props = defineProps<{ mobile?: boolean }>()

const systemTheme = { value: 'system', label: '自适应', icon: 'ri-device-line' } as const
const themeOptions = [
  { value: 'light', label: '浅色', icon: 'ri-sun-line' },
  { value: 'dark', label: '深色', icon: 'ri-moon-line' },
  systemTheme
] as const

const colorMode = useColorMode()
const mounted = ref(false)
const open = ref(false)
const menuId = useId()
const picker = useTemplateRef<HTMLElement>('picker')
const trigger = useTemplateRef<HTMLButtonElement>('trigger')
const menu = useTemplateRef<HTMLElement>('menu')
let hoverCloseTimer: ReturnType<typeof setTimeout> | undefined
const currentTheme = computed(() => {
  if (!mounted.value) return systemTheme
  return themeOptions.find(option => option.value === colorMode.preference) ?? systemTheme
})
const triggerLabel = computed(() => `主题（${currentTheme.value.label}）`)

onMounted(() => { mounted.value = true })
onUnmounted(() => clearTimeout(hoverCloseTimer))

function showOnHover(event: PointerEvent) {
  if (props.mobile || event.pointerType !== 'mouse') return
  clearTimeout(hoverCloseTimer)
  open.value = true
}

function dismissOnPointerLeave(event: PointerEvent) {
  if (props.mobile || event.pointerType !== 'mouse') return
  hoverCloseTimer = setTimeout(() => {
    if (!menu.value?.contains(document.activeElement)) open.value = false
  }, 140)
}

async function openMenu() {
  clearTimeout(hoverCloseTimer)
  open.value = true
  await nextTick()
  menu.value?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus()
}

function closeMenu() {
  trigger.value?.focus()
  open.value = false
}

function onTriggerClick(event: MouseEvent) {
  if (!props.mobile && event instanceof PointerEvent && event.pointerType === 'mouse') {
    showOnHover(event)
    return
  }
  if (open.value) closeMenu()
  else openMenu()
}

function selectTheme(value: typeof themeOptions[number]['value']) {
  colorMode.preference = value
  closeMenu()
}

function moveFocus(offset: number) {
  const items = Array.from(menu.value?.querySelectorAll('button') ?? [])
  const index = items.findIndex(item => item === document.activeElement)
  items[(index + offset + items.length) % items.length]?.focus()
}

function dismissOnFocusout(event: FocusEvent) {
  if (!picker.value?.contains(event.relatedTarget as Node | null)) open.value = false
}

watch(open, (isOpen, _, onCleanup) => {
  if (!isOpen) return
  function dismissOnOutsidePointer(event: PointerEvent) {
    if (!picker.value?.contains(event.target as Node)) open.value = false
  }
  function dismissOnEscape(event: KeyboardEvent) {
    if (event.key === 'Escape') open.value = false
  }
  document.addEventListener('pointerdown', dismissOnOutsidePointer, true)
  if (!props.mobile) document.addEventListener('keydown', dismissOnEscape)
  onCleanup(() => {
    document.removeEventListener('pointerdown', dismissOnOutsidePointer, true)
    document.removeEventListener('keydown', dismissOnEscape)
  })
})
</script>

<template>
  <div
    ref="picker"
    class="theme-picker"
    :class="{ 'theme-picker--mobile': mobile }"
    @pointerenter="showOnHover"
    @pointerleave="dismissOnPointerLeave"
    @focusout="dismissOnFocusout"
  >
    <button
      ref="trigger"
      type="button"
      class="theme-picker__trigger"
      :aria-label="triggerLabel"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-controls="open ? menuId : undefined"
      @click="onTriggerClick"
      @keydown.down.prevent="openMenu"
      @keydown.up.prevent="openMenu"
    >
      <i :class="currentTheme.icon" aria-hidden="true" />
      <span v-if="mobile">主题</span>
      <i v-if="mobile" class="theme-picker__chevron ri-arrow-up-s-line" aria-hidden="true" />
    </button>
    <div
      v-if="open"
      :id="menuId"
      ref="menu"
      class="theme-picker__menu"
      role="menu"
      aria-label="主题"
      @keydown.down.prevent="moveFocus(1)"
      @keydown.up.prevent="moveFocus(-1)"
      @keydown.tab="closeMenu"
      @keydown.esc.stop.prevent="closeMenu"
    >
      <button
        v-for="option in themeOptions"
        :key="option.value"
        type="button"
        role="menuitemradio"
        :aria-checked="option.value === currentTheme.value"
        tabindex="-1"
        @click="selectTheme(option.value)"
      >
        <i :class="option.icon" aria-hidden="true" />
        <span>{{ option.label }}</span>
        <i v-if="option.value === currentTheme.value" class="ri-check-line theme-picker__check" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.theme-picker { position: relative; }
.theme-picker__trigger { display: inline-flex; align-items: center; justify-content: center; width: 38px; height: 40px; padding: 0; border: 0; border-radius: 6px; background: transparent; color: var(--text-secondary); font-size: 19px; }
.theme-picker__trigger:hover, .theme-picker__trigger[aria-expanded='true'] { background: var(--bg-soft); color: var(--accent); }
.theme-picker__trigger:focus-visible { outline-offset: 2px; }
.theme-picker__chevron { color: var(--text-muted); font-size: 13px; }
.theme-picker__trigger[aria-expanded='true'] .theme-picker__chevron { transform: rotate(180deg); }
.theme-picker__menu { position: absolute; z-index: 1; inset-block-start: calc(100% + 7px); inset-inline-end: 0; display: grid; gap: 2px; width: 146px; padding: 4px; border: 1px solid var(--border-color); border-radius: 8px; background: var(--bg-body); box-shadow: var(--shadow-hover); }
.theme-picker:not(.theme-picker--mobile) .theme-picker__menu::before { position: absolute; inset-inline: 0; inset-block-end: 100%; height: 8px; content: ''; }
.theme-picker__menu button { display: grid; grid-template-columns: 18px minmax(0, 1fr) 16px; align-items: center; gap: 9px; min-height: 35px; padding: 0 8px; border: 0; border-radius: 5px; background: transparent; color: var(--text-secondary); text-align: start; font-size: 14px; }
.theme-picker__menu button:hover { background: var(--bg-soft); color: var(--text-main); }
.theme-picker__menu button[aria-checked='true'] { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.theme-picker__menu button:focus-visible { outline-offset: -2px; }
.theme-picker__menu i { font-size: 17px; }
.theme-picker__menu .theme-picker__check { font-size: 15px; }
.theme-picker--mobile .theme-picker__trigger { width: auto; height: 44px; gap: 7px; padding-inline: 6px; margin-inline-start: -6px; }
.theme-picker--mobile .theme-picker__trigger span { font-size: 14px; }
.theme-picker--mobile .theme-picker__menu { inset-block: auto calc(100% + 7px); inset-inline: 0 auto; }
.theme-picker--mobile .theme-picker__menu button { min-height: 44px; }
</style>
