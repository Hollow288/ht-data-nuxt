import { defineStore } from 'pinia'
import { ref } from 'vue'

export type NoticeKind = 'error' | 'warning' | 'info' | 'success'
interface Notice {
  id: number
  kind: NoticeKind
  title: string
  message: string
}

export const useNoticeStore = defineStore('notices', () => {
  const items = ref<Notice[]>([])
  const collapsed = ref(false)
  let nextId = 0

  function dismiss(id: number) {
    items.value = items.value.filter(item => item.id !== id)
  }

  function show(kind: NoticeKind, title: string, message: string, replaceId?: number) {
    const id = ++nextId
    const previous = items.value.filter(item =>
      item.id !== replaceId && !(item.kind === kind && item.title === title && item.message === message)
    )
    items.value = [{ id, kind, title, message }, ...previous.slice(0, 7)]
    collapsed.value = false
    return id
  }

  return { items, collapsed, show, dismiss }
})
