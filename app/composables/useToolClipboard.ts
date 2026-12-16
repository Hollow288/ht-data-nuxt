export function useToolClipboard() {
  const notice = useNotice('剪贴板')
  async function copy(value: string) {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      notice.success('已复制到剪贴板')
    } catch {
      notice.error('复制失败，请手动复制')
    }
  }
  return { copy }
}
