import { useNoticeStore, type NoticeKind } from '~/stores/notices'

/** One replaceable notice per source. Don't retain a tool's messages after leaving it. */
export function useNotice(title = '') {
  const store = useNoticeStore()
  let id: number | undefined
  let disposed = false

  function clear() {
    if (id !== undefined) store.dismiss(id)
    id = undefined
  }

  function show(kind: NoticeKind, message: string) {
    if (import.meta.server || disposed) return
    id = store.show(kind, title, message, id)
  }

  onScopeDispose(() => {
    disposed = true
    clear()
  })

  return {
    clear,
    error: (message: string) => show('error', message),
    warning: (message: string) => show('warning', message),
    info: (message: string) => show('info', message),
    success: (message: string) => show('success', message)
  }
}

/** Wait for a pause in editing, and withdraw the notice as soon as the field is valid. */
export function useFieldNotice(title: string, message: () => string, kind: NoticeKind = 'error', delay = 400) {
  if (import.meta.server) return
  const notice = useNotice(title)
  watch(message, (text, _, onCleanup) => {
    if (!text) return notice.clear()
    if (!delay) return notice[kind](text)
    const timer = setTimeout(() => notice[kind](text), delay)
    onCleanup(() => clearTimeout(timer))
  }, { immediate: true, flush: delay ? 'pre' : 'sync' })
}
