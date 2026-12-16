<script setup lang="ts">
import type { ToolDefinition } from '~/data/tools'

defineProps<{ tool: ToolDefinition }>()
</script>

<template>
  <i class="tool-icon" :class="tool.icon" :data-tool="tool.id" aria-hidden="true" />
</template>

<style scoped>
.tool-icon {
  --ink: #3673b4;
  display: inline-grid;
  place-items: center;
  flex: none;
  width: var(--icon-size, 44px);
  height: var(--icon-size, 44px);
  border-radius: 8px;
  color: var(--ink);
  background: color-mix(in srgb, var(--ink) 10%, var(--bg-body));
  font-size: calc(var(--icon-size, 44px) * .55);
  line-height: 1;
}
[data-tool="json"], [data-tool="image-host"] { --ink: #138167; }
[data-tool="color"] { --ink: #c34f76; }
[data-tool="encode"], [data-tool="twofa"] { --ink: #7855b4; }
[data-tool="one-line"] { --ink: #187c8d; }
[data-tool="js-runner"], [data-tool="chatgpt-tokens"] { --ink: #ae6814; }
html.dark .tool-icon {
  color: color-mix(in srgb, var(--ink) 48%, white);
  background: color-mix(in srgb, var(--ink) 22%, var(--bg-body));
}
</style>
