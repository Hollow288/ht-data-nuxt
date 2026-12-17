<script setup lang="ts">
import type { hottaCategories } from '~/data/site'

defineProps<{ category: (typeof hottaCategories)[number] }>()
</script>

<template>
  <i class="category-icon" :class="category.icon" :data-category="category.slug" aria-hidden="true" />
</template>

<style scoped>
.category-icon {
  --ink: #3975ae;
  --icon-color: var(--ink);
  --icon-tint: color-mix(in srgb, var(--ink) 10%, var(--bg-body));
  display: inline-grid;
  place-items: center;
  flex: none;
  width: var(--icon-size, 36px);
  height: var(--icon-size, 36px);
  border-radius: 6px;
  color: var(--icon-color);
  background: var(--icon-tint);
  font-size: 20px;
  font-weight: 400;
  line-height: 1;
}
[data-category="matrix"] { --ink: #8056b4; }
[data-category="artifact"] { --ink: #187c8d; }
[data-category="food"] { --ink: #228351; }
[data-category="recipes"] { --ink: #b8611d; }
html.dark .category-icon {
  --icon-color: color-mix(in srgb, var(--ink) 48%, white);
  --icon-tint: color-mix(in srgb, var(--ink) 22%, var(--bg-body));
}
</style>
