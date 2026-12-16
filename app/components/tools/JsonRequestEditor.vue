<script setup lang="ts">
import { basicSetup, EditorView } from 'codemirror'
import { Compartment, EditorState } from '@codemirror/state'
import { javascriptLanguage } from '@codemirror/lang-javascript'
import { oneDark } from '@codemirror/theme-one-dark'
import { placeholder } from '@codemirror/view'

const props = defineProps<{ modelValue: string, readonly?: boolean, plain?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [text: string] }>()
const colorMode = useColorMode()
const container = ref<HTMLDivElement>()
const theme = new Compartment()
const currentTheme = () => colorMode.value === 'dark' ? oneDark : []
let view: EditorView | undefined

onMounted(() => {
  view = new EditorView({
    parent: container.value,
    doc: props.modelValue,
    extensions: [
      basicSetup,
      theme.of(currentTheme()),
      EditorView.lineWrapping,
      // Parse the root as a value so that object keys are highlighted correctly.
      props.plain ? [] : javascriptLanguage.configure({ top: 'SingleExpression' }),
      EditorView.contentAttributes.of({
        'aria-label': props.readonly ? '响应内容' : 'JSON 请求体',
        role: 'textbox', 'aria-multiline': 'true', 'aria-readonly': String(!!props.readonly),
        tabindex: '0', spellcheck: 'false', autocapitalize: 'off'
      }),
      props.readonly
        ? [EditorState.readOnly.of(true), EditorView.editable.of(false)]
        : [
            placeholder('{ "key": "value" }'),
            EditorView.updateListener.of(update => {
              if (update.docChanged) emit('update:modelValue', update.state.doc.toString())
            })
          ]
    ]
  })
})

watch(() => props.modelValue, value => {
  if (!view || view.state.doc.toString() === value) return
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } })
})
watch(() => colorMode.value, () => {
  view?.dispatch({ effects: theme.reconfigure(currentTheme()) })
})
onBeforeUnmount(() => view?.destroy())
</script>

<template>
  <div ref="container" class="request-editor" :class="{ readonly }" />
</template>

<style scoped>
.request-editor { height: 100%; min-width: 0; overflow: hidden; }
.request-editor :deep(.cm-editor) { height: 100%; background: var(--bg-body); color: var(--text-main); }
.request-editor :deep(.cm-scroller) { font: 14px/1.75 Consolas, 'Cascadia Code', monospace; overflow: auto; }
.request-editor :deep(.cm-content) { padding-block: 12px; }
.request-editor :deep(.cm-line) { padding-inline: 12px; }
.request-editor :deep(.cm-gutters) { background: var(--bg-soft); border-right: 1px solid var(--border-color); color: var(--text-muted); }
.request-editor :deep(.cm-editor.cm-focused) { outline: none; }
.request-editor :deep(.cm-activeLine), .request-editor :deep(.cm-activeLineGutter) { background: transparent; }
.request-editor:not(.readonly) :deep(.cm-focused .cm-activeLine) { background: var(--bg-card-glass-1); }
.request-editor :deep(.cm-placeholder) { color: var(--text-muted); }
</style>
