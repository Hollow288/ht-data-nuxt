<script setup lang="ts">
import { links } from '~/data/links'

const avatarFailed = ref(false)
const avatar = useTemplateRef<HTMLImageElement>('avatar')
const socialLinks = links.filter(link =>
  ['GitHub', 'Bilibili', '邮箱', '探针'].includes(link.name) && !link.url.includes('example.com')
)

onMounted(() => {
  // The server-rendered image may have already failed before hydration.
  if (avatar.value?.complete && !avatar.value.naturalWidth) avatarFailed.value = true
})
</script>

<template>
  <section class="profile" aria-labelledby="profile-name">
    <div class="profile-inner site-width">
      <div class="portrait">
        <img
          v-if="!avatarFailed"
          ref="avatar"
          src="https://avatars.githubusercontent.com/u/87030922?v=4"
          alt="Hollow 的头像"
          width="120"
          height="120"
          fetchpriority="high"
          @error="avatarFailed = true"
        />
        <span v-else aria-hidden="true">H.</span>
      </div>
      <h1 id="profile-name">你好，我是 <span>Hollow</span></h1>
      <p>我本微末凡尘，但也心向天空。</p>
      <div class="socials">
        <a
          v-for="link in socialLinks"
          :key="link.name"
          :href="link.url"
          :target="link.url.startsWith('mailto:') ? undefined : '_blank'"
          rel="noopener noreferrer"
        >
          <i :class="link.icon" aria-hidden="true" />{{ link.name }}
        </a>
      </div>
    </div>
  </section>
</template>

<style scoped>
.profile {
  --sky: #f5faff;
  --coast: url('~/assets/images/coast-day.png');
  --name-color: #376d98;
  position: relative;
  background: var(--sky);
}
html.dark .profile {
  --sky: #1c222c;
  --coast: url('~/assets/images/coast-night.png');
  --name-color: #a7cdf5;
}
.profile::before {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--coast) right center / clamp(1120px, 100%, 2200px) 100% no-repeat;
  image-rendering: pixelated;
}
.profile-inner {
  position: relative;
  display: grid;
  grid-template-columns: 120px minmax(0, 1fr);
  column-gap: 26px;
  align-content: center;
  min-height: clamp(224px, 20vw, 440px);
  padding-block: 36px;
}
.portrait {
  grid-row: span 3;
  align-self: center;
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 1;
  overflow: hidden;
  border: 4px solid var(--bg-body);
  border-radius: 50%;
  box-shadow: 0 3px 14px #2c48621a;
  color: var(--name-color);
  background: var(--accent-soft);
  font: italic 48px Georgia, serif;
}
.portrait img { display: block; width: 100%; height: 100%; object-fit: cover; }
h1 { font-size: 34px; letter-spacing: 0; }
h1 span { color: var(--name-color); }
p { margin-top: 6px; font-size: 17px; color: var(--text-secondary); }
.socials { display: flex; flex-wrap: wrap; gap: 4px 22px; margin-top: 12px; }
.socials a { display: inline-flex; gap: 6px; align-items: center; min-height: 32px; font-size: 14px; font-weight: 500; }
.socials i { font-size: 18px; line-height: 1; }
.socials .ri-bilibili-fill { color: #e4648c; }
.socials .ri-cloud-line { color: var(--name-color); }
.socials a:hover { color: var(--name-color); transform: translateY(-2px); }

@media (max-width: 1120px) {
  .profile-inner { grid-template-columns: 94px minmax(0, 1fr); column-gap: 18px; min-height: 212px; }
  .profile::before { background-position: 28% center; background-size: max(100%, 1000px) 100%; }
  h1 { font-size: 29px; }
  p { font-size: 16px; }
  .socials { gap: 2px 16px; margin-top: 8px; max-width: 285px; }
}
@media (max-width: 800px) {
  .profile { background: var(--bg-body); }
  .profile::before {
    position: relative;
    display: block;
    height: clamp(136px, 35vw, 204px);
    background-position: 87% center;
    background-size: auto 100%;
  }
  .profile-inner {
    grid-template-columns: 80px minmax(0, 1fr);
    min-height: 0;
    column-gap: 16px;
    padding-block: 14px 18px;
    border-bottom: 1px solid var(--border-color);
  }
  .portrait { align-self: start; margin-top: -40px; font-size: 34px; }
  h1 { font-size: 24px; }
  p { margin-top: 4px; font-size: 15px; }
  .socials { max-width: none; }
  .socials a { min-height: 36px; }
}
@media (max-width: 480px) {
  .portrait { grid-row: span 2; }
  .profile-inner { grid-template-columns: 74px minmax(0, 1fr); column-gap: 12px; padding-block: 12px; }
  .socials { grid-column: 1 / -1; gap: 0 22px; margin-top: 10px; }
}
@media (max-width: 375px) {
  .profile-inner { grid-template-columns: 60px minmax(0, 1fr); column-gap: 8px; }
  .portrait { margin-top: -30px; border-width: 3px; }
  h1 { font-size: 21px; }
  p { font-size: 14px; }
}
</style>
