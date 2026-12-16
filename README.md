# Nuxt Minimal Starter

Look at the [Nuxt documentation](https://nuxt.com/docs/getting-started/introduction) to learn more.

## Setup

Make sure to install dependencies:

```bash
# npm
npm install

# pnpm
pnpm install

# yarn
yarn install

# bun
bun install
```

## Development Server

Start the development server on `http://localhost:3000`:

```bash
# npm
npm run dev

# pnpm
pnpm dev

# yarn
yarn dev

# bun
bun run dev
```

## 本地后端连接

前端统一请求当前网站下的 `/hotta-api/`。开发服务器将该路径转发到
`http://127.0.0.1:5777/api/v1/`，因此用 `http://localhost:3000` 或
`http://127.0.0.1:3000` 打开前端都不会产生浏览器跨域请求。

先启动 `hotta-data-admin` 后端，确认后端监听 `5777` 端口，再运行 `npm run dev`。
如果后端地址不同，可以在本地 `.env` 中设置：

```dotenv
NUXT_DEV_API_TARGET=http://127.0.0.1:5777/api/v1/
```

更改代理配置或环境变量后，需要重启前端开发服务器。
开发代理仅在 `npm run dev` 中生效；生产环境仍需由反向代理将 `/hotta-api/`
转发到后端的 `/api/v1/`。

## 小工具

`/tools` 是统一工具目录，包含 OCR、JSON 格式化、JSON 请求等工具。
目录定义位于 `app/data/tools.ts`，同时用于工具列表、分类和站内搜索。

| 路由 | 工具 |
| --- | --- |
| `/tools/ocr` | OCR 图片与 PDF 文字识别（保留 `/ocr-page` 原地址） |
| `/tools/twofa` | TOTP / HOTP 动态码，支持 SHA1 / SHA256 / SHA512 |
| `/tools/one-line` | 多行文本压一行 |
| `/tools/json` | JSON 格式化与压缩，支持递归展开嵌套、多层转义的 JSON 字符串 |
| `/tools/json-request` | 浏览器直发 HTTP 请求，编辑 JSON、表单附件、参数和请求头，在本地保存、复用和删除请求 |
| `/tools/encode` | Base64 与图片、UTF-8 文字互转，URL 编解码与 Unicode 转义（兼容 `/tools/base64-image` 旧地址） |
| `/tools/color` | HEX / RGB / HSL 颜色转换 |
| `/tools/js-runner` | JavaScript 编辑和沙箱运行 |

2FA 支持 `/tools/twofa?input=...`，也兼容原项目的
`/tools/twofa/<URL 编码后的密钥或 otpauth 链接>` 预填方式。
除 OCR 使用现有后端外，其他工具均在浏览器中处理，无需启动 `fish-tools`。
JS 运行器使用 CodeMirror 编辑器及沙箱内的 Web Worker，支持停止和 5 秒超时，
请求强制省略凭据并遵守 CORS。

JSON 工具默认将 `context` 等字符串字段中的合法 JSON 对象或数组递归展开，
也支持整段被多次序列化的 JSON；普通文本、数字字符串和数字精度保持不变。
展开会改变字段类型，处理需要原样发送的接口报文时应关闭「递归展开 JSON 字符串」。
支持 2 / 4 空格或 Tab 缩进、压缩、复制及格式错误定位，内容仅在浏览器本地处理。
当前结果可导出为 JSON 文件，文件名可选，留空时使用 `formatted.json`，自动补全 `.json` 后缀。
运行 `npm run test:json` 检查 JSON 格式化与转义处理。

JSON 请求工具使用浏览器原生 `fetch`，直接访问填写的 HTTP(S) 地址。浏览器不会自动附带 Cookie，
跨域访问需要目标接口支持 CORS，HTTPS 页面还会受到混合内容限制。每条请求可单独设置超时秒数，默认 30 秒，支持小数和手动取消。
发送和格式化时保留数字精度与字符串字段的原始类型。GET 和 HEAD 不发送请求体。
「请求体」支持 `JSON`、`form-data` 和 `x-www-form-urlencoded`。切换格式时会分别保留输入，只发送当前模式的内容。
`form-data` 每行可选 `Text` 或 `File`，新增参数默认为 `Text`。一次选择多个文件时会自动拆成同名参数，每行可独立修改。
浏览器自动生成包含边界的 multipart/form-data 请求头。
`x-www-form-urlencoded` 以文本键值对提交，自动设置 `Content-Type: application/x-www-form-urlencoded`，
使用 `URLSearchParams` 编码并保留重复参数和空值。地址栏的查询参数在「查询参数」中单独编辑。
只有点击保存或另存为副本时，名称、地址、超时秒数、请求头、JSON、附件字段名及表单文本才会以明文写入当前站点的 `localStorage`。
文件和响应内容不会写入请求记录，重新打开已保存的请求需要重新选文件。请避免保存敏感数据，清除站点数据会移除全部本地请求记录。
运行 `npm run test:json-request` 检查请求构造、响应处理和本地记录读取。

运行 `npm run test:tools` 检查 OTP 标准向量及转换逻辑，
运行 `npm run typecheck` 检查 Nuxt 应用类型。

## 请求进度提示

`BaseAPI` 的请求默认参与顶部进度条，所有并发请求完成后统一结束。
进度条延迟 150ms 显示，快速请求不会闪条。后台轮询或已有局部加载状态的请求
可通过 `showProgress: false` 关闭全局进度提示，该选项不会发送给后端：

```ts
BaseAPI.apiGet('ocr/result/任务ID', undefined, { showProgress: false })
```

OCR 提交保留默认进度提示；后续结果轮询使用页面内的识别状态和加载提示。
`apiFetch`、`apiPost`、`apiPut` 和 `apiDelete` 也支持此选项。
运行 `npm run test:progress` 检查静默请求、并发计数及进度条定时器。

## 首屏开屏

首次打开任意页面时，以灰蓝色笔画依次写出手写体「Hollow’s Space」，不依赖外部字体。
写完后停顿 1.5 秒，页面仍在加载时从头重写；慢加载时，字样右下角提供带箭头的「先进去看看」文字链接。
`app/composables/useInitialLoading.ts` 等待页面挂载、初始资源、异步页面及现有 API 请求完成，
连续 120ms 没有待处理请求后退出；站内导航不会重复播放。
等待 5 秒显示「先进去看看」，12 秒自动放行，不取消页面本身的数据加载。
动画位于 `app/components/SiteSplash.vue`，支持明暗主题、移动端及减少动态效果设置。

## Naive UI

直接依赖官方 `naive-ui`，组件在使用的 Vue 文件中按需导入，不再使用社区 Nuxt 适配模块。
`app/plugins/naive-ui.server.ts` 使用官方依赖 `@css-render/vue3-ssr` 收集首屏样式；
`nuxt.config.ts` 的 `vite.ssr.noExternal` 处理服务端 ESM 依赖，
`vite.optimizeDeps.include` 为浏览器预打包组件库，避免开发刷新时产生数千个模块请求。
`app/app.vue` 统一管理明暗主题。

## Production

Build the application for production:

```bash
# npm
npm run build

# pnpm
pnpm build

# yarn
yarn build

# bun
bun run build
```

Locally preview production build:

```bash
# npm
npm run preview

# pnpm
pnpm preview

# yarn
yarn preview

# bun
bun run preview
```

Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.
