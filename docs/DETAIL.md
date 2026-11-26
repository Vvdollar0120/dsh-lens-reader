# Lens 阅读器 · 实现说明

给维护者看的细节。用户视角见 [README](../README.md)。

## 结构

```
dsh-lens-reader/
  package.json        dsh.bundle.patch + dsh.client + deps
  cordis.patch.yml    以 dsh-lens-reader 之名插入 Cordis 插件树
  index.js            Host 半：路由、工具、命令、prompt context、AI 流
  client.js           Client 半：手写 h()，无构建，四个 slot
  vendor/pdf.js       pdfjs-dist 3.11.174 UMD（Apache-2.0）
  vendor/pdf.worker.js
  locale/{zh,en}.json 市场条目文案（meta.title / meta.description）
  icon.svg
```

Host 与 Client 通过 `/lens-reader/dsh-lens-reader/*` 通信，没有额外的 IPC。

## Host

`apply(ctx, config)` 注册四类资源，全部包在 `ctx.effect` 里：

| 资源 | 名称 | 作用 |
| --- | --- | --- |
| webServer（prefix） | `/lens-reader/dsh-lens-reader` | 文档字节、渲染、AI 流、文件管理 |
| tools | `lens_reader` | agent 侧打开/读/大纲/搜索/信息 |
| systemPrompt.context | `lens-reader:active`（order 224） | 正在读的文件、大纲、开头片段 |
| commands | `/lens <path>` | 让 agent 打开某份文件 |

### 路由

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/vendor/<file>` | 提供 pdf.js 与 worker（长缓存） |
| GET | `/file?path=` | 原文件字节；带 `content-type` 与 `content-length` |
| GET | `/meta?path=` | 名称、大小、mtime、kind、editable |
| GET | `/render?path=` | `{kind, html?, headings, text?}`，DOCX/EPUB/MD/DOC 在此转换 |
| GET | `/list?path=` | 目录浏览（仅目录，含文件类型与大小） |
| GET | `/models` | `{providers:[{name,models}], current:{provider,model}}` |
| GET | `/events` | SSE：agent 调用 `lens_reader action=open` 时把路径推给面板 |
| POST | `/save` | 文本保存；`baseContent` 不匹配 → 409；覆盖前写 `.lensbak` |
| POST | `/upload?name=` | 拖入的文件存到 `uploads/<date>/` |
| POST | `/config` | 固定 provider/model/lang |
| POST | `/active` | 面板上报当前文档的大纲/片段，供 prompt context 用 |
| POST | `/textcache` | 面板抽好的 PDF 全文，供 agent 工具读（免二次解析） |
| POST | `/ai` | SSE：`{delta}`… `{done,chars}`；六种 mode |

### AI mode

`translate`、`explain`、`summarize`、`region`、`chat`、`edit`。前五种把选段或指令拼成一段 user 消息；`region` 额外把 `data:image/png` 经 `ctx.get('attachments').saveImages()` 换成 `ImageBlock`（text-only 模型会收到占位说明而不是图片）。`edit` 要求只输出结果本身。

`provider/model` 缺省时依次取请求体 → `config.json` → `ctx.get('llm').listProviders()/listModels()` 的第一项（只保留有模型的 provider）。

`chat` 模式会把文件路径对应的文本缓存（Host 内存 + 前端 `/textcache` 推送）切成段落，用 `queryTokens()`（英文词 + 汉字 bigram）打分检索最多 4 段，与 `<用户引用的原文>`、`<用户当前所在页面>`、`<文档信息>` 一起拼成上下文，总长上限 60k 字符。这样 231 页的 PDF 也能针对当前问题取到相关页，而不是只塞开头 12000 字。

回答风格由 `STYLE` 常量约束：先结论后展开、关键数字/术语加粗、不硬分条、对比用 Markdown 表格、引用原文标 `P12` 式页码。前端 `renderRich()` 负责渲染，不依赖 innerHTML。

### 安全

- 路由准入：优先 `ctx.get('connection').requestRejection({headers})`；没有该服务时退回 loopback host 校验
- 所有路径必须绝对路径，且拒绝含 `..` 的归一化结果
- `/save` 只允许文本类扩展名（md/txt/csv/json/log 等），且必须有 `baseContent` 做并发校验
- HTML 渲染在 Client 侧用空 `sandbox` 的 `srcDoc` iframe，脚本不执行
- 上传文件落在 `~/.dsh/lens-reader/uploads/`，不写进用户文档目录

### 解析器

| 格式 | 实现 | 备注 |
| --- | --- | --- |
| DOCX | `mammoth` | styleMap 把 Title/Subtitle/Quote 映射成 h1/h2/blockquote |
| DOC | macOS `textutil -convert html` | 仅 macOS；失败时提示用 Word 另存 |
| EPUB | `fflate` 解 zip + 读 `container.xml`→OPF spine | 只取文本型章节，忽略脚本 |
| Markdown | `marked` | GFM 表格与代码块 |
| PDF 文本 | `pdfjs-dist/legacy/build/pdf.js`（`createRequire` 加载） | `isEvalSupported:false`、`disableFontFace:true`；逐页 `getTextContent()` |
| PDF 视图 | 浏览器端 `pdf.js` + 手写 text layer | 512MB/页渲染上限保护，2x DPR canvas |
| 纯文本 | `TextDecoder` 严格 UTF-8 → gbk → big5 → shift_jis | 缺字时回退 UTF-8 宽松解码 |

PDF 在 Host 端的文本提取会在 `doc.getTextContent()` 里遇到扫描页返回空数组——这类页没有文字层，面板里划词自然为空。

## Client

`window.__ModuleLoader__.load({ id, factory })`，factory 里 `require('react')` 后手写 `h`。注册：

- `main`（key `lens-reader`）— 面板
- `sidebar.panellist`（id `lens-reader`, order 58）
- `tool.call.toolview`（key `lens_reader`）— 工具结果卡片，点「打开」
- `conversation.composer.dock`（id `lens-reader-bridge`）— 只为了拿到 `insertQuote`
- 快捷键 `Cmd/Ctrl+Shift+L`

状态都在组件内：`doc / kind / selection / msgs / streaming / editMode / editText / baseText / quotes / railWidth / zoom`。持久化分三处：AI 历史按文件路径存 `localStorage['lens-reader:history']`（最多 60 条）、引用存 `['lens-reader:quotes']`、最后打开的文件与滚动位置存 `['lens-reader:last'] / ['lens-reader:scroll']`；PDF 抽取出的全文存 `sessionStorage['lens-reader:pdftext:<path>']`，切对话回来重建面板时直接复用，不重新解析。

面板重新挂载时会 `openPath(last.path, {restore:true})` 恢复上一次的文件、滚动位置、问答与引用；面板 UI 状态（AI 栏宽度、字号、模型路由）存在 `['lens-reader:settings']`。

框选流程：遮罩层绝对定位在 `.lens-main`（不是滚动容器），因此坐标以主区左上角为原点、与滚动位置无关：`pointerdown` 记录起点 → `pointermove` 画遮罩 → `pointerup` 把矩形换算成视口坐标，在画布上 `drawImage` 裁出 PNG（2x）→ `POST /ai {mode:'region', image}`。

PDF 缩放：`PdfView` 用 `ResizeObserver` 观察可用宽度，`fit` 模式按第 1 页 `getViewport({scale:1}).width` 反算 `scale`；AI 栏拖动改宽后自动重排。

PDF 渲染：`<script src="…/vendor/pdf.js">` 注入后 `window.pdfjsLib.getDocument(path)`；每页 canvas 尺寸按 `viewport.scale(1.15)·DPR` 设置，纹理层用 `viewport.transform` 逐项摆 `<span>`，保证选中范围与视觉一致。

样式全部内联在 `client.js` 顶部，颜色只引用 DSH 的 `--dsw-alias-*` 变量，因此跟随主题（明/暗）自动变化，不额外维护配色。

## 已知取舍

- 不做 DOCX 回写：`mammoth` 只读，`docx` 库需要模板式重建，成本与保真度都不划算；需要改稿时走 dsh-office-kit
- 不内嵌模型调用：AI 一律经 Host `/ai` 的 `ctx.llm.stream`，这样鉴权、重试、用量统计都归 DSH
- 不做全文索引：`lens_reader search` 是线性扫描，几 MB 文本足够快；再大应该上真正的索引

## 开发

```bash
# 依赖（仓库里已带 vendor/pdf.js，只缺 JS 依赖）
pnpm install --registry=https://registry.npmmirror.com --ignore-scripts
node --check index.js && node --check client.js
```

Host 侧可以用伪造的 `ctx` 直接调 `apply()` 做路由级测试（见仓库外 `/tmp/lens-test/harness.mjs` 的做法：假 webServer/tools/systemPrompt/commands + 真 Writable 响应）。


## v0.3 结构变化

- Office 文档（docx/doc/xlsx/xls/pptx/ppt/odt/ods/odp/rtf）统一走 `@deepseek-ai/libreoffice-kit`（随 DSH 桌面端打包）转 PDF：`officePdf()` 以 `sha1(path:size:mtime)` 前 16 位为缓存名，产物在 `~/.dsh/lens-reader/conv/`；`/render` 对 office 返回 `{kind:'pdf', pdf, pageCount}`，客户端按 PDF 渲染并可选中文字。转换器解析顺序：DSH_INSTALL_DIR 推导 → app.asar.unpacked → Resources/app.asar.unpacked/dsh → 插件 node_modules。
- DOCX/DOC 的**文本提取**仍走 mammoth/textutil（顺序正确），仅在失败时回退到 PDF 抽文本。
- AI 改为 Host 后台 job：`POST /ai` 建 job 立即返回 `jobId`；`runAIJob` 里检索/组装/流式生成；`/events` 广播 `ai-delta` 与 `ai-done`；`GET /job?id=` 或 `GET /job?path=` 查询。面板卸载不影响生成，重挂载时 `resumeJob` 续看。
- `summarizeFull`：Host 读全文 `sampleLongText(text, 12, 14000)` + `pageImages()` 抽 6 页（LibreOffice renderImages dpi96）作为 ImageBlock；失败时退回纯文本。
- 模型目录带 `reasoning.efforts` 与 `defaultEffort`，请求按 `reasoningEffort` 选择 High 档。
- 客户端：引用 chip 持久化到 `LS.quotes`；高亮存 `LS.highlights`（prose 用 `<mark class="lens-hl">`，PDF 文本层 span 加 `data-hl`）；文件/笔记抽屉；返回键；`Ctrl+滚轮` 缩放；`msgsBoxRef` 自动滚底。

## 高亮/笔记的存储与恢复（0.6.10）

- 唯一真源：宿主 `~/.dsh/lens-reader/notes.json`（按文件绝对路径分组），浏览器 localStorage 仅作即时缓存。
- 面板卸载重挂载时：先读缓存立即渲染 → 向宿主取真源 → **按 id 取并集**（任一侧有的笔记都保留），再按时间倒序；缺哪条都补写回宿主。
- 写入：只在用户真正增删/撤销高亮时写，且 `persistHighlights()` 是唯一入口（250ms 合并）。恢复过程本身不触发写入。
- 宿主兜底：`POST /notes` 收到空数组时，若磁盘上仍有笔记且未带 `force:true`，直接忽略（`{ignored:true}`），防止重挂载的初始空数组清库；只有删除最后一处高亮或删除文件时才带 `force:true`。
- 回归测试：`/tmp/lens-test/ui/verify-notes.mjs`（jsdom + React 真实挂载/卸载两次，覆盖“宿主有笔记”与“仅浏览器有笔记”两种恢复；断言无空写）。宿主侧 `notes-guard-test.mjs`、`notes-chat-test.mjs`。
