export interface ToolDefinition {
  id: string
  name: string
  summary: string
  description: string
  icon: string
  category: '文字与编码' | '开发与安全' | '日常效率'
  keywords: string[]
}

export const tools: ToolDefinition[] = [
  { id: 'ocr', name: 'OCR 文字识别', summary: '从图片或 PDF 中提取文字', description: '从图片或 PDF 中提取文字，支持置信度筛选与识别位置查看。', icon: 'ri-character-recognition-line', category: '文字与编码', keywords: ['图片', 'pdf', '识别', '扫描'] },
  { id: 'image-host', name: '图床', summary: '上传图片，获取分享直链', description: '上传图片，生成可分享的直链。', icon: 'ri-image-add-line', category: '日常效率', keywords: ['图片', '上传', '分享', '直链', 'Markdown'] },
  { id: 'twofa', name: '2FA 动态码', summary: '生成 TOTP 或 HOTP 验证码', description: '输入 otpauth 链接或密钥，生成 TOTP / HOTP 验证码。', icon: 'ri-shield-keyhole-line', category: '开发与安全', keywords: ['otp', 'totp', 'hotp', '验证码', '密钥'] },
  { id: 'one-line', name: '文本压一行', summary: '合并多行文本，清理多余空格', description: '将多行文本合并为一行，自动折叠换行、制表符和多余空格。', icon: 'ri-text-wrap', category: '文字与编码', keywords: ['text', 'line', '压缩', '空白', '换行'] },
  { id: 'json', name: 'JSON 格式化', summary: '格式化、压缩或展开嵌套 JSON', description: '格式化与压缩 JSON，支持递归展开嵌套、多层转义的 JSON 字符串。', icon: 'ri-braces-line', category: '开发与安全', keywords: ['json', 'format', '格式化', '压缩', '转义', '嵌套', '解析', 'context'] },
  { id: 'json-request', name: 'JSON 请求', summary: '发送 JSON、表单或附件请求', description: '从浏览器直接发送 JSON、提交表单或上传附件，在本机保存常用请求。', icon: 'ri-send-plane-2-line', category: '开发与安全', keywords: ['json', 'http', 'api', 'apipost', 'postman', 'fetch', 'get', 'post', '接口', '调试', '请求头', '参数', '文件', '表单', 'multipart', 'form-data', 'x-www-form-urlencoded'] },
  { id: 'chatgpt-tokens', name: 'ChatGPT 凭证转换', summary: '本地格式转换与文件导出', description: '本地转换 ChatGPT / Codex 凭证，导出 CPA、sub2api 或标准化 JSONL。', icon: 'ri-key-2-line', category: '开发与安全', keywords: ['chatgpt', 'codex', 'cpa', 'cliproxyapi', 'sub2api', 'token', 'session', 'oauth', 'siwc', '凭证', '转换', '本地'] },
  { id: 'encode', name: '编码 / 解码', summary: 'Base64、URL 与 Unicode', description: 'Base64 与图片、文字互转，URL 编解码与 Unicode 转义。', icon: 'ri-code-s-slash-line', category: '文字与编码', keywords: ['base64', 'base64-image', 'image', 'utf-8', 'png', 'jpg', 'url', 'unicode', 'encode', 'decode', '编码转换', '转义', 'percent'] },
  { id: 'color', name: '颜色转换', summary: 'HEX、RGB、HSL 色值互转', description: 'HEX / RGB / HSL 色值互转，提供颜色预览与拾色器。', icon: 'ri-palette-line', category: '开发与安全', keywords: ['color', 'hex', 'rgb', 'hsl', '拾色器', '色值'] },
  { id: 'js-runner', name: 'JS 在线运行', summary: '运行脚本，查看控制台输出', description: '编辑并运行 JavaScript，支持 await、fetch 与控制台输出。', icon: 'ri-javascript-line', category: '开发与安全', keywords: ['javascript', 'playground', 'console', '脚本', '调试', '沙箱'] }
]

export function matchesToolQuery(tool: ToolDefinition, query: string) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const text = [tool.id, tool.name, tool.summary, tool.description, tool.category, ...tool.keywords].join(' ').toLowerCase()
  return words.every(word => text.includes(word))
}
