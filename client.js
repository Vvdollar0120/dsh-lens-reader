// Client half of the Lens reader plugin.
//
// A quiet reading surface plus a live AI rail: select text to translate /
// explain / summarize, drag a box to summarize a region, or ask for an edit
// and apply it back to the file. PDF rendering uses a locally served pdf.js;
// DOCX/EPUB/Markdown are normalized to HTML on the Host.

window.__ModuleLoader__.load({
	id: 'dsh-lens-reader',
	factory(require) {
		const React = require('react')
		const { useState, useEffect, useRef, useCallback, useMemo } = React
		const h = React.createElement

		const ROUTE = '/lens-reader/dsh-lens-reader'
		const LS = {
			recent: 'lens-reader:recent',
			settings: 'lens-reader:settings',
			chats: 'lens-reader:chats',
			quotes: 'lens-reader:quotes',
			last: 'lens-reader:last',
			scroll: 'lens-reader:scroll',
			highlights: 'lens-reader:highlights',
			pending: 'lens-reader:pending',
		}
		const CLIENT_VERSION = '0.6.19'
		try { console.info(`[lens-reader] client v${CLIENT_VERSION}`) } catch { /* console unavailable */ }

		// ------------------------------------------------------------- helpers

		function readStore(key, fallback) {
			try {
				const raw = window.localStorage.getItem(key)
				return raw ? JSON.parse(raw) : fallback
			} catch {
				return fallback
			}
		}

		function writeStore(key, value) {
			try {
				window.localStorage.setItem(key, JSON.stringify(value))
			} catch {
				/* quota or private mode */
			}
		}

		function removeStore(key) {
			try {
				window.localStorage.removeItem(key)
			} catch {
				/* quota or private mode */
			}
		}

		const encode = (path) => encodeURIComponent(path)

		async function getJson(url) {
			const res = await fetch(url, { headers: { accept: 'application/json' } })
			const body = await res.json().catch(() => ({}))
			if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`)
			return body
		}

		async function postJson(url, payload) {
			const res = await fetch(url, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(payload),
			})
			const body = await res.json().catch(() => ({}))
			if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`)
			return body
		}

		const api = {
			meta: (path) => getJson(`${ROUTE}/meta?path=${encode(path)}`),
			render: (path) => getJson(`${ROUTE}/render?path=${encode(path)}`),
			list: (path) => getJson(`${ROUTE}/list${path ? `?path=${encode(path)}` : ''}`),
			forget: (path) => postJson(`${ROUTE}/forget`, { path }),
			notes: (path) => getJson(`${ROUTE}/notes?path=${encode(path)}`),
			saveNotes: (path, notes, force) => postJson(`${ROUTE}/notes`, { path, notes, force: Boolean(force) }),
			models: () => getJson(`${ROUTE}/models`),
			save: (payload) => postJson(`${ROUTE}/save`, payload),
			config: (payload) => postJson(`${ROUTE}/config`, payload),
			active: (payload) => postJson(`${ROUTE}/active`, payload),
			textcache: (payload) => postJson(`${ROUTE}/textcache`, payload),
			ocr: (payload) => postJson(`${ROUTE}/ocr`, payload),
			fileUrl: (path) => `${ROUTE}/file?path=${encode(path)}`,
			aiStart: (payload) => postJson(`${ROUTE}/ai`, payload),
			job: (id) => getJson(`${ROUTE}/job?id=${encode(id)}`),
			jobByPath: (path) => getJson(`${ROUTE}/job?path=${encode(path)}`),
		}

		const UI = {
			zh: {
				title: 'Lens 阅读器',
				open: '打开', openFile: '打开文件', browse: '选择文件', parent: '上一级',
				placeholder: '输入或粘贴本地文件的绝对路径，回车打开',
				recent: '最近阅读', recentEmpty: '还没有阅读记录',
				drop: '把文件拖到这里，或输入绝对路径',
				dropHint: '支持 PDF / DOCX / EPUB / Markdown / HTML / 文本 / 图片',
				loading: '正在读取…', error: '打开失败', retry: '重试',
				unsupported: '暂不支持这种文件类型', notFound: '文件不存在',
				ai: 'AI 助手', aiEmpty: '选中文字，或框选一块区域，让我帮你翻译、解释、总结。',
				aiPlaceholder: '就这份文档提问，或直接下指令…',
				send: '发送', stop: '停止', clear: '清空',
				translate: '翻译', explain: '解释', summarize: '总结', copy: '复制', quote: '引用',
				region: '框选', regionOn: '框选：拖出一个矩形', regionHint: '拖动鼠标框选要总结的区域',
				edit: '编辑', exitEdit: '退出编辑', save: '保存', saving: '保存中…',
				saved: '已保存', saveFailed: '保存失败', unsaved: '未保存', unsavedConfirm: '有未保存的修改，放弃？',
				undo: '撤销', apply: '应用到编辑器', applied: '已应用到编辑器',
				aiEditHint: '用一句话说明要改什么，例如「把这段改得更简洁」',
				rewrite: '改写', settings: '设置', model: '模型', language: 'AI 输出语言',
				fontSize: '字号', lineHeight: '行高', outline: '目录', pages: '页',
				zoomIn: '放大', zoomOut: '缩小', zoomReset: '实际大小', fitWidth: '适应宽度',
				copied: '已复制', emptyDoc: '空文档', words: '字',
				reading: '正在阅读', openInLens: '在 Lens 打开', quickSummary: '总结全文',
				quickPoints: '提炼要点', docContext: '文档上下文',
				web: '联网', thinking: '正在阅读文档、组织回答…',
		reading: '正在分块精读整篇文档…', webOn: '联网已开启：普通提问按需检索，划词解释默认检索（点击关闭）', webOff: '联网已关闭：解释与提问只用模型知识（点击开启）', webSearching: '正在联网检索相关网页…', webSources: '参考来源', webFailed: '联网检索失败', crashTitle: '阅读器出错', crashHint: '界面已停止渲染，刷新后可继续阅读（最近的高亮与笔记已保存在磁盘）。', crashReload: '刷新页面',
				you: '你', assistant: 'AI', over: '已到文末', failed: '出错了',
				chooseTitle: '选择文件', chooseHint: '只显示可阅读的格式', home: '主目录',
				elided: '（长文档，仅取前面部分作为上下文）', copyPath: '复制路径',
				regionEmpty: '这个区域里没有可识别的文字或图像', regionName: '框选图', regionQueued: '已加入待发送', regionAsk: '分析框选区域',
			pptxFallback: '这份 PPTX 的原样排版未被转换引擎接受，已按幻灯片文本显示（版式与图片暂不呈现）。', noImageModel: '当前模型不支持图片，已退回纯文本总结',
				switchModel: '切换模型', effort: '思考强度', files: '文件列表', notes: '我的笔记', back: '返回',
				highlight: '高亮',
		notesLoading: '正在加载笔记，请稍候再试', noteEmpty: '还没有高亮笔记：选中文字后点「高亮」即可。', notesCleanup: '已自动清理 {n} 条乱码笔记（该 PDF 的文字层损坏）', notesGarbled: '这段文字没有正确识别，请等文字识别完成后再试', upload: '上传新文件',
				undoHighlight: '已撤销上一处高亮', nothingToUndo: '没有可撤销的高亮',
				attach: '附文件', attached: '已附加', remove: '移除', hide: '隐藏', show: '显示',
				noFile: '还没有文件，先打开一份文档。', jump: '跳到该位置',
				deleteFile: '删除这份上传的文件', removeFromList: '从最近列表移除',
				confirmDelete: '确认删除', confirmRemove: '确认移除', removed: '已移除',
				think: '思考中…', charCount: '字符',
				resize: '拖动调整 AI 栏宽度，双击复位', removeQuote: '移除引用', quotedInRail: '已引用到右侧 AI 栏',
			},
			en: {
				title: 'Lens Reader',
				open: 'Open', openFile: 'Open file', browse: 'Browse', parent: 'Parent folder',
				placeholder: 'Paste an absolute local file path and press Enter',
				recent: 'Recent', recentEmpty: 'Nothing read yet',
				drop: 'Drop a file here, or paste an absolute path',
				dropHint: 'PDF / DOCX / EPUB / Markdown / HTML / text / images',
				loading: 'Loading…', error: 'Could not open', retry: 'Retry',
				unsupported: 'Unsupported file type', notFound: 'File not found',
				ai: 'AI', aiEmpty: 'Select text, or drag a box, and I will translate, explain or summarize it.',
				aiPlaceholder: 'Ask about this document, or give an instruction…',
				send: 'Send', stop: 'Stop', clear: 'Clear',
				translate: 'Translate', explain: 'Explain', summarize: 'Summarize', copy: 'Copy', quote: 'Quote',
				region: 'Region', regionOn: 'Drag a rectangle to summarize', regionHint: 'Drag to select a region',
				edit: 'Edit', exitEdit: 'Close editor', save: 'Save', saving: 'Saving…',
				saved: 'Saved', saveFailed: 'Save failed', unsaved: 'Unsaved', unsavedConfirm: 'Discard unsaved changes?',
				undo: 'Undo', apply: 'Apply to editor', applied: 'Applied to the editor',
				aiEditHint: 'Describe the change, e.g. "make this paragraph tighter"',
				rewrite: 'Rewrite', settings: 'Settings', model: 'Model', language: 'Answer language',
				fontSize: 'Font size', lineHeight: 'Line height', outline: 'Outline', pages: 'pages',
				zoomIn: 'Zoom in', zoomOut: 'Zoom out', zoomReset: 'Actual size', fitWidth: 'Fit width',
				copied: 'Copied', emptyDoc: 'Empty document', words: 'chars',
				reading: 'Reading', openInLens: 'Open in Lens', quickSummary: 'Summarize document',
				quickPoints: 'Key points', docContext: 'Document context',
				web: 'Web', thinking: 'Reading the document…', webOn: 'Web is on: explain looks things up, chat searches only when needed (click to turn off)', webOff: 'Web is off: answers use the model only (click to turn on)', webSearching: 'Searching the web…', webSources: 'Sources', webFailed: 'Web search failed', crashTitle: 'Reader error', crashHint: 'The panel stopped rendering. Reload to continue reading — your highlights and notes are saved on disk.', crashReload: 'Reload',
				you: 'You', assistant: 'AI', over: 'End of document', failed: 'Something went wrong',
				chooseTitle: 'Choose a file', chooseHint: 'Only readable formats are listed', home: 'Home',
				elided: '(long document — only the beginning is used as context)', copyPath: 'Copy path',
				regionEmpty: 'No text or image was captured in that region', regionName: 'Selection', regionQueued: 'Queued to send', regionAsk: 'Analyze the selected region',
			pptxFallback: 'The layout engine rejected this PPTX, so slide text is shown instead (layout and images are not rendered).', noImageModel: 'This model is text-only; summarized from text instead',
				switchModel: 'Switch model', effort: 'Effort', files: 'Files', notes: 'Notes', back: 'Back',
				highlight: 'Highlight',
		notesLoading: 'Loading your notes, try again in a moment', noteEmpty: 'No highlights yet. Select text and tap Highlight.', notesCleanup: 'Removed {n} garbled notes (this PDF has a broken text layer)', notesGarbled: 'That text was not recognized correctly — wait for OCR to finish', upload: 'Upload a file',
				undoHighlight: 'Undid the last highlight', nothingToUndo: 'No highlight to undo',
				attach: 'Attach', attached: 'Attached', remove: 'Remove', hide: 'Hide', show: 'Show',
				noFile: 'No file open yet.', jump: 'Jump to',
				deleteFile: 'Delete this uploaded file', removeFromList: 'Remove from recent list',
				confirmDelete: 'Delete', confirmRemove: 'Remove', removed: 'Removed',
				think: 'Thinking…', charCount: 'chars',
				resize: 'Drag to resize the AI rail, double-click to reset', removeQuote: 'Remove quote', quotedInRail: 'Quoted in the AI rail',
			},
		}

		function pickLocale() {
			const lang = (navigator.language || 'zh').toLowerCase()
			return lang.startsWith('zh') ? 'zh' : 'en'
		}

		// Highest reasoning effort available on this model. Names differ per route
		// ("Max" / "最高"), so match by name and fall back to the last entry.
		function pickEffort(efforts, preferred) {
			const list = Array.isArray(efforts) ? efforts : []
			if (!list.length) return ''
			if (preferred && list.some((e) => e.id === preferred)) return preferred
			const hit = (re) => list.find((e) => re.test(String(e.name || e.id)))
			return (hit(/max|最高|最大/iu) || hit(/high|高/iu) || list[list.length - 1]).id || ''
		}

		// --------------------------------------------------------------- styles

		const STYLE_ID = 'lens-reader-style'
		const CSS = `
.lens-slide{max-width:74ch;margin:0 auto 26px;padding:0 0 22px;border-bottom:1px solid var(--lens-line-soft);}
.lens-slide:last-child{border-bottom:0;}
.lens-slide-no{font-size:11px;letter-spacing:.04em;color:var(--lens-muted);margin:6px 0 8px;}
.lens-slide h3{font-size:19px;line-height:1.4;margin:0 0 10px;}
.lens-slide p{margin:0 0 8px;line-height:1.8;}
.lens-notice{flex:0 0 auto;margin:8px 16px 0;padding:7px 11px;border-radius:8px;background:#fff7e0;border:1px solid #f2dfae;color:#8a6d1f;font-size:12px;line-height:1.55;}
.lens-crash{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:40px;text-align:center;font-family:var(--dsw-font);color:var(--lens-fg);background:var(--lens-bg);}
.lens-crash-title{font-size:15px;font-weight:600;}
.lens-crash-text{font-size:12.5px;color:var(--lens-fg2);max-width:520px;line-height:1.7;}
.lens-crash-detail{max-width:640px;max-height:120px;overflow:auto;font:11px/1.5 var(--lens-mono);background:var(--lens-panel);border:1px solid var(--lens-line);border-radius:6px;padding:8px 10px;color:var(--lens-fg3);white-space:pre-wrap;}
.lens-root{
	--lens-bg: var(--dsw-alias-bg-layer-1, #fbfbfd);
	--lens-panel: var(--dsw-alias-bg-layer-2, #ffffff);
	--lens-layer3: var(--dsw-alias-bg-layer-3, #f3f4f8);
	--lens-fg: var(--dsw-alias-label-primary, #1c1c1f);
	--lens-fg2: var(--dsw-alias-label-secondary, #5c5f66);
	--lens-fg3: var(--dsw-alias-label-tertiary, #8b8f98);
	--lens-line: var(--dsw-alias-border-l2, rgba(15,18,26,.10));
	--lens-line-soft: var(--dsw-alias-border-l1, rgba(15,18,26,.06));
	--lens-hover: var(--dsw-alias-interactive-bg-hover, rgba(15,18,26,.05));
	--lens-accent: var(--dsw-alias-brand-primary, #3b6ef6);
	--lens-accent-soft: color-mix(in srgb, var(--lens-accent) 12%, transparent);
	--lens-radius: 12px;
	--lens-shadow: 0 8px 30px rgba(12,18,40,.10), 0 1px 2px rgba(12,18,40,.06);
	position:relative;display:flex;flex-direction:column;height:100%;min-height:0;background:var(--lens-bg);color:var(--lens-fg);
	font-family:var(--dsw-font, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif);
	font-size:13px;overflow:hidden;
}
.lens-root *{box-sizing:border-box;}
.lens-root :where(button){font:inherit;color:inherit;background:none;border:0;cursor:pointer;padding:0;}
.lens-root :where(button):disabled{cursor:default;}
.lens-root input,.lens-root textarea,.lens-root select{font:inherit;color:inherit;}
.lens-header{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid var(--lens-line-soft);background:var(--lens-panel);min-height:52px;flex:0 0 auto;}
.lens-brand{display:flex;align-items:center;gap:8px;color:var(--lens-fg3);flex:0 0 auto;padding-right:4px;}
.lens-doc{min-width:0;flex:1 1 auto;display:flex;flex-direction:column;gap:2px;}
.lens-doc-name{font-weight:600;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:.01em;}
.lens-doc-path{font-size:11.5px;color:var(--lens-fg3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;}
.lens-doc-path:hover{color:var(--lens-fg2);}
.lens-tools{display:flex;align-items:center;gap:2px;flex:0 0 auto;}
.lens-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:30px;padding:0 9px;border-radius:8px;color:var(--lens-fg2);white-space:nowrap;transition:background .12s ease,color .12s ease;}
.lens-btn:hover{background:var(--lens-hover);color:var(--lens-fg);}
.lens-btn[data-on="1"]{background:var(--lens-accent-soft);color:var(--lens-accent);}
.lens-btn[disabled]{opacity:.45;cursor:default;background:none;}
.lens-btn-label{font-size:12.5px;}
.lens-divider{width:1px;height:18px;background:var(--lens-line);margin:0 4px;}
.lens-body{flex:1 1 auto;display:flex;min-height:0;position:relative;background:var(--lens-bg);}
.lens-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;position:relative;}
.lens-canvas{flex:1 1 auto;overflow:auto;position:relative;scroll-behavior:smooth;}
.lens-canvas[data-pad="1"]{padding:28px clamp(16px,4vw,64px) 64px;}
.lens-canvas[data-pad="pdf"]{padding:24px clamp(10px,2vw,40px) 56px;}
.lens-scroll-inner{max-width:1180px;margin:0 auto;}
.lens-rail{position:relative;width:var(--lens-rail-w,392px);flex:0 0 auto;border-left:1px solid var(--lens-line-soft);background:var(--lens-panel);display:flex;flex-direction:column;min-height:0;}
.lens-rail-grip{position:absolute;left:-3px;top:0;bottom:0;width:7px;cursor:col-resize;z-index:6;}
.lens-rail-grip::after{content:"";position:absolute;left:3px;top:0;bottom:0;width:1px;background:transparent;transition:background .12s ease;}
.lens-rail-grip:hover::after,.lens-rail-grip[data-drag="1"]::after{background:var(--lens-accent);}
.lens-rail[data-collapsed="1"]{display:none;}
.lens-rail-head{display:flex;flex-direction:column;gap:8px;padding:11px 14px 10px;border-bottom:1px solid var(--lens-line-soft);flex:0 0 auto;}
.lens-rail-titlerow{display:flex;align-items:center;justify-content:space-between;gap:8px;}
.lens-rail-controls{display:flex;align-items:center;gap:6px;min-width:0;}
.lens-rail-title{white-space:nowrap;}
.lens-rail-title{font-weight:600;font-size:12.5px;letter-spacing:.02em;color:var(--lens-fg2);flex:1;}
.lens-model{min-width:150px;max-width:260px;height:26px;border-radius:7px;border:1px solid var(--lens-line);background:var(--lens-bg);padding:0 6px;font-size:11.5px;color:var(--lens-fg2);}
.lens-msgs{flex:1 1 auto;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:12px;}
.lens-empty-ai{color:var(--lens-fg3);font-size:12.5px;line-height:1.7;padding:6px 2px;}
.lens-msg{display:flex;flex-direction:column;gap:6px;max-width:100%;}
.lens-msg[data-role="user"]{align-items:flex-end;}
.lens-msg-snip{border-left:2px solid var(--lens-line);padding:2px 0 2px 8px;color:var(--lens-fg3);font-size:11.5px;line-height:1.55;max-height:74px;overflow:hidden;position:relative;}
.lens-msg-snip::after{content:"";position:absolute;inset:auto 0 0 0;height:22px;background:linear-gradient(transparent,var(--lens-panel));}
.lens-bubble{padding:9px 12px;border-radius:12px;line-height:1.72;font-size:13px;white-space:pre-wrap;word-break:break-word;}
.lens-msg[data-role="user"] .lens-bubble{background:var(--lens-accent-soft);color:var(--lens-fg);border-bottom-right-radius:4px;}
.lens-msg[data-role="assistant"] .lens-bubble{background:var(--lens-layer3);border-bottom-left-radius:4px;}
.lens-msg[data-role="assistant"] .lens-bubble{white-space:normal;}
.lens-rich{display:flex;flex-direction:column;gap:8px;font-size:13px;line-height:1.78;}
.lens-rich p{margin:0;}
.lens-rich h3{margin:4px 0 0;font-size:14.5px;font-weight:650;}
.lens-rich h4{margin:2px 0 0;font-size:13.5px;font-weight:650;}
.lens-rich h5{margin:2px 0 0;font-size:13px;font-weight:650;color:var(--lens-fg2);}
.lens-rich ul,.lens-rich ol{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px;}
.lens-rich li{line-height:1.7;}
.lens-rich strong{font-weight:650;color:var(--lens-fg);}
.lens-rich em{font-style:italic;}
.lens-rich code{background:rgba(0,0,0,.06);padding:1px 4px;border-radius:4px;font-family:var(--dsw-font-mono, ui-monospace, monospace);font-size:12px;}
.lens-rich pre{background:rgba(0,0,0,.045);border-radius:8px;padding:8px 10px;overflow:auto;margin:0;}
.lens-rich pre code{background:none;padding:0;font-size:11.5px;line-height:1.6;}
.lens-rich blockquote{margin:0;padding:2px 0 2px 9px;border-left:2px solid var(--lens-line);color:var(--lens-fg2);}
.lens-rich table{border-collapse:collapse;font-size:12px;margin:2px 0;width:100%;}
.lens-rich th,.lens-rich td{border:1px solid var(--lens-line);padding:5px 8px;text-align:left;vertical-align:top;}
.lens-rich th{background:rgba(0,0,0,.035);font-weight:600;}
.lens-rich hr{border:0;border-top:1px solid var(--lens-line-soft);margin:2px 0;}
.lens-rich a{color:var(--lens-accent);text-decoration:none;}
.lens-zoom-label{min-width:54px;font-variant-numeric:tabular-nums;font-size:11.5px;color:var(--lens-fg2);justify-content:center;}
.lens-msg-actions{display:flex;gap:4px;opacity:.75;}
.lens-msg-actions .lens-btn{height:24px;padding:0 8px;font-size:11.5px;}
.lens-caret{display:inline-block;width:6px;height:13px;background:var(--lens-accent);vertical-align:-2px;animation:lens-blink 1s steps(2) infinite;border-radius:1px;}
@keyframes lens-blink{50%{opacity:0}}
.lens-composer{flex:0 0 auto;border-top:1px solid var(--lens-line-soft);padding:10px 12px 12px;display:flex;flex-direction:column;gap:8px;background:var(--lens-panel);}
.lens-chips{display:flex;gap:6px;flex-wrap:wrap;}
.lens-chip{height:24px;padding:0 10px;border-radius:999px;border:1px solid var(--lens-line);background:var(--lens-panel);color:var(--lens-fg2);font-size:11.5px;}
.lens-quotes{display:flex;flex-direction:column;gap:5px;max-height:140px;overflow:auto;}
.lens-quote{display:flex;align-items:flex-start;gap:6px;border:1px solid var(--lens-line-soft);background:var(--lens-accent-soft);border-radius:8px;padding:5px 7px;font-size:11.5px;color:var(--lens-fg2);}
.lens-quote-page{flex:0 0 auto;font-size:10px;font-weight:600;color:var(--lens-accent);padding-top:1px;letter-spacing:.02em;}
.lens-quote-text{flex:1 1 auto;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.55;word-break:break-word;}
.lens-quote-x{flex:0 0 auto;width:16px;height:16px;border-radius:50%;color:var(--lens-fg3);font-size:13px;line-height:1;}
.lens-quote-x:hover{background:rgba(0,0,0,.07);color:var(--lens-fg);}
.lens-chip[data-on="1"]{border-color:var(--lens-accent);color:var(--lens-accent);background:var(--lens-accent-soft);}
.lens-chip:hover{border-color:var(--lens-accent);color:var(--lens-accent);background:var(--lens-accent-soft);}
.lens-input-wrap{display:flex;align-items:flex-end;gap:8px;border:1px solid var(--lens-line);border-radius:12px;padding:7px 8px 7px 11px;background:var(--lens-bg);transition:border-color .15s ease,box-shadow .15s ease;}
.lens-input-wrap:focus-within{border-color:var(--lens-accent);box-shadow:0 0 0 3px var(--lens-accent-soft);}
.lens-input{flex:1 1 auto;border:0;outline:0;background:none;resize:none;max-height:132px;min-height:22px;line-height:1.6;font-size:13px;padding:2px 0;}
.lens-send{width:28px;height:28px;border-radius:8px;background:var(--lens-accent);color:#fff;display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;}
.lens-send[disabled]{opacity:.35;}
.lens-send[data-busy="1"]{background:var(--lens-fg3);}
.lens-empty{position:absolute;inset:0;z-index:12;display:flex;align-items:center;justify-content:center;padding:32px;overflow:auto;background:var(--lens-bg);}
.lens-empty-card{width:min(720px,100%);display:flex;flex-direction:column;gap:20px;}
.lens-drop{border:1.5px dashed var(--lens-line);border-radius:16px;padding:38px 28px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px;background:var(--lens-panel);transition:border-color .15s ease,background .15s ease;}
.lens-drop[data-over="1"]{border-color:var(--lens-accent);background:var(--lens-accent-soft);}
.lens-drop-title{font-size:15px;font-weight:600;letter-spacing:.01em;}
.lens-drop-hint{font-size:12px;color:var(--lens-fg3);}
.lens-path-form{display:flex;gap:8px;}
.lens-path-input{flex:1 1 auto;height:38px;border-radius:10px;border:1px solid var(--lens-line);background:var(--lens-panel);padding:0 12px;font-size:12.5px;outline:0;color:var(--lens-fg);}
.lens-path-input:focus{border-color:var(--lens-accent);box-shadow:0 0 0 3px var(--lens-accent-soft);}
.lens-primary{height:38px;padding:0 16px;border-radius:10px;background:var(--lens-accent);color:#fff;font-size:12.5px;font-weight:500;}
.lens-primary:hover{filter:brightness(1.06);}
.lens-recent-title{font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--lens-fg3);}
.lens-recent-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px;}
.lens-recent-item{position:relative;display:flex;align-items:center;gap:6px;padding:8px 36px 8px 8px;border-radius:11px;border:1px solid var(--lens-line-soft);background:var(--lens-panel);min-width:0;max-width:100%;overflow:hidden;}
.lens-recent-open{display:flex;align-items:center;gap:10px;flex:1 1 0;min-width:0;width:100%;overflow:hidden;padding:2px 2px;border:0;background:none;color:inherit;text-align:left;cursor:pointer;}
.lens-recent-item:hover{border-color:var(--lens-line);box-shadow:var(--lens-shadow);}
.lens-recent-name{display:block;width:100%;max-width:100%;font-size:12.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.lens-recent-path{display:block;width:100%;max-width:100%;font-size:11px;color:var(--lens-fg3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;direction:rtl;text-align:left;}
.lens-prose{max-width:74ch;margin:0 auto;font-size:var(--lens-reading-size,16px);line-height:var(--lens-reading-lh,1.85);color:var(--lens-fg);}
.lens-prose h1,.lens-prose h2,.lens-prose h3,.lens-prose h4{line-height:1.4;margin:1.6em 0 .6em;letter-spacing:-.01em;}
.lens-prose h1{font-size:1.7em;}
.lens-prose h2{font-size:1.36em;}
.lens-prose h3{font-size:1.14em;}
.lens-prose p{margin:0 0 .95em;}
.lens-prose ul,.lens-prose ol{margin:.4em 0 1em;padding-left:1.5em;}
.lens-prose li{margin:.3em 0;}
.lens-prose blockquote{margin:1em 0;padding:.2em 1em;border-left:3px solid var(--lens-line);color:var(--lens-fg2);}
.lens-prose pre{background:var(--lens-layer3);border:1px solid var(--lens-line-soft);border-radius:10px;padding:12px 14px;overflow:auto;font-size:.86em;line-height:1.6;}
.lens-prose code{font-family:var(--dsw-font-mono, ui-monospace, monospace);font-size:.9em;background:var(--lens-layer3);padding:1px 4px;border-radius:4px;}
.lens-prose pre code{background:none;padding:0;}
.lens-prose img{max-width:100%;height:auto;border-radius:8px;display:block;margin:1em auto;}
.lens-prose table{border-collapse:collapse;margin:1em 0;font-size:.92em;width:100%;}
.lens-prose th,.lens-prose td{border:1px solid var(--lens-line);padding:6px 10px;text-align:left;}
.lens-prose th{background:var(--lens-layer3);font-weight:600;}
.lens-prose hr{border:0;border-top:1px solid var(--lens-line);margin:2em 0;}
.lens-prose a{color:var(--lens-accent);text-decoration:none;border-bottom:1px solid var(--lens-accent-soft);}
.lens-prose ::selection{background:rgba(59,110,246,.24);}
.lens-page-wrap{display:flex;flex-direction:column;align-items:center;gap:18px;width:max-content;min-width:100%;margin:0 auto;padding-bottom:8px;}
.lens-pdf-page{position:relative;background:#fff;box-shadow:0 2px 14px rgba(12,18,40,.10),0 0 0 1px rgba(12,18,40,.05);border-radius:6px;overflow:hidden;}
.lens-pdf-page canvas{display:block;}
.lens-text-layer{position:absolute;inset:0;overflow:hidden;opacity:1;line-height:1;transform-origin:0 0;}
.lens-text-layer span{position:absolute;white-space:pre;color:transparent;transform-origin:0% 0%;cursor:text;}
.lens-text-layer span::selection{background:rgba(59,110,246,.32);}
.lens-page-num{position:absolute;right:8px;bottom:6px;font-size:10px;color:rgba(0,0,0,.28);pointer-events:none;font-variant-numeric:tabular-nums;}
.lens-ocr-chip{position:absolute;left:8px;top:8px;font-size:10.5px;color:var(--lens-fg3);background:rgba(255,255,255,.86);border:1px solid var(--lens-line-soft);border-radius:999px;padding:2px 8px;pointer-events:none;}
.lens-ocr-chip{position:absolute;right:10px;bottom:22px;font-size:10.5px;color:var(--lens-fg3);background:rgba(255,255,255,.86);border:1px solid var(--lens-line-soft);border-radius:999px;padding:2px 8px;pointer-events:none;backdrop-filter:blur(4px);}
.lens-textdoc{max-width:82ch;margin:0 auto;font-family:var(--dsw-font-mono, ui-monospace, monospace);font-size:var(--lens-mono-size,13px);line-height:1.75;white-space:pre-wrap;word-break:break-word;color:var(--lens-fg);}
.lens-img-stage{display:flex;align-items:flex-start;justify-content:center;min-height:100%;}
.lens-img-stage img{max-width:100%;height:auto;border-radius:8px;box-shadow:var(--lens-shadow);background:#fff;}
.lens-iframe{width:100%;height:100%;border:0;background:#fff;border-radius:8px;}
.lens-editor{width:100%;height:100%;border:0;outline:0;resize:none;background:var(--lens-panel);color:var(--lens-fg);font-family:var(--dsw-font-mono, ui-monospace, monospace);font-size:13px;line-height:1.8;padding:24px clamp(16px,4vw,64px);display:block;}
.lens-effort{height:26px;border-radius:7px;border:1px solid var(--lens-line);background:var(--lens-panel);color:var(--lens-fg2);font-size:11.5px;padding:0 4px;max-width:92px;}
.lens-attach{flex:0 0 auto;align-self:flex-end;margin-bottom:2px;}
.lens-pending{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:2px 2px 0;}
.lens-pending-img{position:relative;width:64px;height:52px;border-radius:8px;overflow:hidden;border:1px solid var(--lens-line);background:var(--lens-panel);box-shadow:0 1px 3px rgba(12,18,40,.08);}
.lens-pending-img img{width:100%;height:100%;object-fit:contain;display:block;background:#fff;}
.lens-pending-x{position:absolute;top:2px;right:2px;width:16px;height:16px;border-radius:50%;border:0;background:rgba(12,18,40,.72);color:#fff;font-size:11px;line-height:1;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;opacity:.92;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:opacity .12s ease,transform .12s ease;}
.lens-pending-img:hover .lens-pending-x,.lens-pending-x:focus-visible{opacity:1;transform:scale(1.08);}
.lens-drawer-back{width:26px;height:26px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:7px;background:transparent;color:var(--lens-fg2);cursor:pointer;}
.lens-drawer-back:hover{background:var(--lens-hover);color:var(--lens-fg);}
.lens-drawer-count{min-width:20px;height:18px;padding:0 6px;display:inline-flex;align-items:center;justify-content:center;border-radius:9px;background:rgba(255,193,7,.18);color:#8a6100;font-size:11px;font-weight:650;}
.lens-drawer{position:absolute;top:0;right:0;bottom:0;width:min(360px,86%);z-index:55;display:flex;flex-direction:column;background:var(--lens-panel);border-left:1px solid var(--lens-line);box-shadow:-12px 0 40px rgba(20,24,40,.10);animation:lens-slide .16s ease-out;}
.lens-drawer-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;border-bottom:1px solid var(--lens-line-soft);}
.lens-drawer-title{font-size:13px;font-weight:650;color:var(--lens-fg);}
.lens-drawer-body{flex:1;overflow:auto;padding:12px;}
.lens-drawer-upload{display:inline-flex;align-items:center;justify-content:center;cursor:pointer;width:100%;margin-bottom:10px;}
.lens-drawer-list{display:flex;flex-direction:column;gap:6px;}
.lens-drawer-item{position:relative;display:flex;align-items:flex-start;gap:6px;padding:8px 9px;border-radius:8px;border:1px solid transparent;background:transparent;}
.lens-drawer-open{display:flex;flex-direction:column;gap:2px;text-align:left;min-width:0;flex:1;padding:0;border:0;background:none;color:inherit;cursor:pointer;}
.lens-del-btn{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;min-width:26px;height:26px;padding:0 6px;border-radius:7px;border:1px solid transparent;background:transparent;color:var(--lens-muted);cursor:pointer;opacity:.42;transition:opacity .12s ease,background .12s ease,color .12s ease;}
.lens-recent-item .lens-del-btn{position:absolute;right:5px;top:50%;transform:translateY(-50%);}
.lens-drawer-item:hover .lens-del-btn,.lens-recent-item:hover .lens-del-btn,.lens-del-btn[data-armed="1"]{opacity:1;}
.lens-del-btn:hover{background:#fdeaea;color:#c0392b;border-color:#f4cfcf;}
.lens-del-btn[data-armed="1"]{background:#e5484d;color:#fff;border-color:#e5484d;font-size:11px;font-weight:600;letter-spacing:.2px;}
.lens-del-btn svg{width:14px;height:14px;}
.lens-drawer-item:hover{background:var(--lens-hover);}
.lens-drawer-item[data-active="1"]{border-color:var(--lens-accent);background:var(--lens-accent-soft);}
.lens-drawer-name{font-size:12.5px;color:var(--lens-fg);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.lens-drawer-path{font-size:10.5px;color:var(--lens-fg3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--lens-mono);}
.lens-drawer-empty{font-size:12px;color:var(--lens-fg3);line-height:1.7;padding:12px 4px;}
.lens-note{display:flex;align-items:flex-start;gap:6px;border:1px solid var(--lens-line-soft);border-radius:9px;padding:7px 8px;background:var(--lens-panel);}
.lens-note-main{flex:1;display:flex;align-items:flex-start;gap:6px;text-align:left;background:none;border:0;cursor:pointer;padding:0;color:var(--lens-fg2);font-size:12px;line-height:1.6;}
.lens-note-text{display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;}
.lens-msg-quotes{display:flex;flex-direction:column;gap:4px;margin-bottom:6px;align-self:flex-end;max-width:100%;}
.lens-msg-quote{display:flex;gap:6px;align-items:flex-start;border-left:2px solid var(--lens-accent);background:var(--lens-accent-soft);border-radius:6px;padding:4px 7px;font-size:11px;color:var(--lens-fg2);}
.lens-msg-files{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:5px;align-self:flex-end;}
.lens-msg-file{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--lens-line);border-radius:6px;padding:3px 6px;font-size:11px;color:var(--lens-fg2);background:var(--lens-layer3);}
.lens-msg-img{max-width:100%;border-radius:8px;border:1px solid var(--lens-line);margin-bottom:6px;align-self:flex-end;}
.lens-msg-thumbs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px;justify-content:flex-end;}
mark.lens-hl{background:linear-gradient(transparent 6%, #ffe066 6%);color:inherit;padding:0 1px;border-radius:2px;box-shadow:inset 0 -1px 0 rgba(214,158,0,.35);}
.lens-text-layer mark.lens-hl{background:rgba(255,214,10,.34);color:transparent;border-radius:2px;mix-blend-mode:multiply;}
.lens-msg-thumb{display:inline-flex;align-self:flex-end;max-width:180px;padding:0;margin-bottom:6px;border:1px solid var(--lens-line);border-radius:8px;overflow:hidden;background:var(--lens-panel);cursor:zoom-in;}
.lens-msg-thumb img{display:block;width:100%;max-height:150px;object-fit:cover;}
.lens-msg-thumb:hover{border-color:var(--lens-accent);}
.lens-lightbox{position:absolute;inset:0;z-index:70;display:flex;align-items:center;justify-content:center;padding:28px;background:rgba(16,19,28,.62);backdrop-filter:blur(3px);cursor:zoom-out;}
.lens-lightbox img{max-width:100%;max-height:100%;border-radius:10px;background:#fff;box-shadow:0 18px 60px rgba(0,0,0,.35);}
.lens-notes{display:flex;flex-direction:column;gap:9px;padding:2px 2px 18px;}
.lens-note-card{position:relative;border:1px solid var(--lens-line);border-radius:11px;background:var(--lens-panel);transition:border-color .15s ease, box-shadow .15s ease, transform .15s ease;}
.lens-note-card:hover{border-color:rgba(255,193,7,.65);box-shadow:0 3px 14px rgba(20,24,40,.07);}
.lens-note-card-main{display:block;width:100%;padding:11px 12px 12px;background:none;border:0;text-align:left;cursor:pointer;color:var(--lens-fg);}
.lens-note-card-top{display:flex;align-items:center;gap:8px;margin-bottom:6px;}
.lens-note-page{flex:0 0 auto;font-size:10.5px;font-weight:650;letter-spacing:.02em;color:#9a6b00;background:rgba(255,193,7,.16);border-radius:5px;padding:1px 6px;}
.lens-note-time{font-size:11px;color:var(--lens-fg3);font-variant-numeric:tabular-nums;}
.lens-note-card-text{margin:0;font-size:12.5px;line-height:1.72;color:var(--lens-fg2);display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word;}
.lens-note-card-del{position:absolute;top:7px;right:7px;width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:6px;background:transparent;color:var(--lens-fg3);cursor:pointer;opacity:0;transition:opacity .15s, background .15s, color .15s;}
.lens-note-card:hover .lens-note-card-del{opacity:1;}
.lens-note-card-del:hover{background:rgba(217,83,79,.12);color:#d9534f;}
@keyframes lens-slide{from{transform:translateX(16px);opacity:0}to{transform:none;opacity:1}}
.lens-selbar{position:fixed;z-index:60;display:flex;align-items:center;gap:1px;padding:4px;border-radius:11px;background:var(--lens-panel);border:1px solid var(--lens-line);box-shadow:var(--lens-shadow);animation:lens-pop .12s ease-out;}
@keyframes lens-pop{from{opacity:0;transform:translateY(3px) scale(.98)}to{opacity:1;transform:none}}
.lens-selbar .lens-btn{height:28px;padding:0 9px;font-size:12px;color:var(--lens-fg);}
.lens-region{position:absolute;z-index:41;border:1.5px solid var(--lens-accent);background:rgba(59,110,246,.14);pointer-events:none;border-radius:3px;box-shadow:0 0 0 1px rgba(255,255,255,.6) inset;}
.lens-region-overlay{position:absolute;inset:0;z-index:39;cursor:crosshair;background:rgba(0,0,0,.001);}
.lens-hintbar{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);z-index:45;background:var(--lens-fg);color:var(--lens-bg);font-size:11.5px;padding:6px 12px;border-radius:999px;opacity:.9;pointer-events:none;}
.lens-modal-mask{position:fixed;inset:0;z-index:80;background:rgba(10,14,24,.32);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;padding:24px;}
.lens-modal{width:min(680px,100%);max-height:min(620px,86vh);display:flex;flex-direction:column;background:var(--lens-panel);border-radius:16px;box-shadow:0 24px 70px rgba(10,16,36,.28);overflow:hidden;border:1px solid var(--lens-line-soft);}
.lens-modal-head{display:flex;align-items:center;gap:8px;padding:14px 16px;border-bottom:1px solid var(--lens-line-soft);}
.lens-modal-title{font-weight:600;font-size:13.5px;flex:1;}
.lens-modal-crumb{font-size:11.5px;color:var(--lens-fg3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.lens-places{display:flex;gap:6px;padding:10px 14px 2px;flex-wrap:wrap;}
.lens-place{font-size:11.5px;color:var(--lens-fg2);padding:4px 9px;border-radius:7px;border:1px solid var(--lens-line-soft);background:var(--lens-panel);cursor:pointer;}
.lens-place:hover{background:var(--lens-hover);}
.lens-modal-body{overflow:auto;padding:6px;}
.lens-file{display:flex;align-items:center;gap:10px;width:100%;padding:8px 10px;border-radius:9px;text-align:left;}
.lens-file:hover{background:var(--lens-hover);}
.lens-file-name{font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;}
.lens-file-meta{font-size:11px;color:var(--lens-fg3);font-variant-numeric:tabular-nums;}
.lens-pop{position:absolute;right:14px;top:54px;z-index:70;width:300px;background:var(--lens-panel);border:1px solid var(--lens-line);border-radius:14px;box-shadow:var(--lens-shadow);padding:12px;display:flex;flex-direction:column;gap:10px;}
.lens-field{display:flex;flex-direction:column;gap:4px;}
.lens-field-label{font-size:11px;color:var(--lens-fg3);letter-spacing:.02em;}
.lens-field select,.lens-field input[type="range"]{width:100%;}
.lens-select{height:30px;border-radius:8px;border:1px solid var(--lens-line);background:var(--lens-bg);padding:0 8px;font-size:12px;}
.lens-outline{position:absolute;left:0;top:0;bottom:0;width:220px;z-index:30;background:var(--lens-panel);border-right:1px solid var(--lens-line-soft);overflow:auto;padding:14px 10px;display:flex;flex-direction:column;gap:2px;}
.lens-outline-item{text-align:left;padding:5px 8px;border-radius:7px;font-size:12px;color:var(--lens-fg2);line-height:1.45;}
.lens-outline-item:hover{background:var(--lens-hover);color:var(--lens-fg);}
.lens-outline-item[data-level="2"]{padding-left:18px;font-size:11.5px;}
.lens-outline-item[data-level="3"]{padding-left:28px;font-size:11.5px;color:var(--lens-fg3);}
.lens-toast{position:absolute;left:50%;bottom:20px;transform:translateX(-50%);background:var(--lens-fg);color:var(--lens-bg);font-size:12px;padding:7px 14px;border-radius:999px;z-index:50;opacity:.94;pointer-events:none;}
.lens-spinner{width:15px;height:15px;border-radius:50%;border:2px solid var(--lens-line);border-top-color:var(--lens-accent);animation:lens-spin .8s linear infinite;}
@keyframes lens-spin{to{transform:rotate(360deg)}}
.lens-mid{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:10px;color:var(--lens-fg3);font-size:12.5px;background:var(--lens-bg);z-index:10;}
.lens-errorbox{max-width:460px;text-align:center;display:flex;flex-direction:column;gap:12px;align-items:center;}
.lens-dot{width:5px;height:5px;border-radius:50%;background:var(--lens-fg3);opacity:.5;}
.lens-think{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--lens-muted);margin:0 2px 2px;padding:2px 0 2px 2px;}
.lens-dots{display:inline-flex;align-items:center;gap:3px;}
.lens-dots i{width:5px;height:5px;border-radius:50%;background:var(--lens-accent);animation:lens-bounce 1.05s ease-in-out infinite;}
.lens-dots i:nth-child(2){animation-delay:.15s;}
.lens-dots i:nth-child(3){animation-delay:.3s;}
@keyframes lens-bounce{0%,80%,100%{transform:translateY(0);opacity:.35}40%{transform:translateY(-3px);opacity:1}}
@media (prefers-reduced-motion: reduce){.lens-dots i{animation:none;opacity:.7}}
.lens-sources{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0 2px 2px;}
.lens-sources-head{display:flex;flex-direction:column;gap:2px;width:100%;min-width:0;}
.lens-sources-title{font-size:11px;color:var(--lens-muted);}
.lens-sources-query{font-size:10.5px;color:var(--lens-fg3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.lens-sources-query{color:var(--lens-fg3);}
.lens-source{display:inline-flex;align-items:center;gap:5px;max-width:100%;padding:2px 8px;border-radius:999px;border:1px solid var(--lens-line-soft);background:var(--lens-panel);font-size:11px;color:var(--lens-fg2);text-decoration:none;}
.lens-source:hover{border-color:var(--lens-accent);color:var(--lens-accent);}
.lens-source-index{display:inline-flex;align-items:center;justify-content:center;min-width:14px;height:14px;border-radius:50%;background:var(--lens-accent-soft);color:var(--lens-accent);font-size:9.5px;}
.lens-source-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:180px;}
.lens-chip-web{display:inline-flex;align-items:center;gap:5px;}
@media (max-width: 980px){
	.lens-rail{position:absolute;right:0;top:0;bottom:0;z-index:35;box-shadow:-12px 0 40px rgba(10,16,36,.14);width:min(392px,92vw);}
}
`

		function ensureStyles() {
			if (typeof document === 'undefined') return
			const existing = document.getElementById(STYLE_ID)
			if (existing) {
				if (existing.textContent === CSS) return
				existing.remove()
			}
			const el = document.createElement('style')
			el.id = STYLE_ID
			el.textContent = CSS
			document.head.appendChild(el)
		}

		// ---------------------------------------------------------------- icons

		const svg = (children, size = 16, viewBox = '0 0 24 24') =>
			h('svg', { width: size, height: size, viewBox, fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' }, children)

		const Icons = {
			logo: (size = 16) => h('svg', { width: size, height: size, viewBox: '0 0 64 64', 'aria-hidden': 'true' },
				h('rect', { x: 2, y: 2, width: 60, height: 60, rx: 15, fill: 'url(#lens-logo-g)' }),
				h('defs', null, h('linearGradient', { id: 'lens-logo-g', x1: 0, y1: 0, x2: 1, y2: 1 },
					h('stop', { offset: 0, stopColor: '#3b82f6' }), h('stop', { offset: 0.55, stopColor: '#6366f1' }), h('stop', { offset: 1, stopColor: '#8b5cf6' }))),
				h('path', { d: 'M17 13h20l9 9v17a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3V16a3 3 0 0 1 3-3z', fill: '#fff', opacity: 0.95 }),
				h('g', { stroke: 'none', fill: '#818cf8' }, h('rect', { x: 19.5, y: 23, width: 16, height: 2.6, rx: 1.3 }), h('rect', { x: 19.5, y: 29, width: 18, height: 2.6, rx: 1.3 }), h('rect', { x: 19.5, y: 35, width: 12, height: 2.6, rx: 1.3 })),
				h('circle', { cx: 41, cy: 42, r: 10, fill: 'rgba(255,255,255,.18)', stroke: '#fff', strokeWidth: 3 }),
				h('path', { d: 'M48.4 49.4 55 56', stroke: '#fff', strokeWidth: 4 }),
			),
			folder: () => svg([h('path', { key: 'a', d: 'M3 7.5A1.5 1.5 0 0 1 4.5 6h4l2 2.5h9A1.5 1.5 0 0 1 21 10v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18z' })]),
			edit: () => svg([h('path', { key: 'a', d: 'M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z' }), h('path', { key: 'b', d: 'M13.5 6.5 17.5 10.5' })]),
			region: () => svg([h('path', { key: 'a', d: 'M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8' }), h('path', { key: 'b', d: 'M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8' }), h('path', { key: 'c', d: 'M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16' }), h('path', { key: 'd', d: 'M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16' })]),
			ai: () => svg([h('path', { key: 'a', d: 'M12 3v3M12 18v3M4.5 12h3M16.5 12h3' }), h('circle', { key: 'b', cx: 12, cy: 12, r: 4.2 }), h('path', { key: 'c', d: 'm6.3 6.3 1.8 1.8M15.9 15.9l1.8 1.8M17.7 6.3l-1.8 1.8M8.1 15.9l-1.8 1.8' })]),
			close: () => svg([h('path', { key: 'a', d: 'M6 6l12 12M18 6 6 18' })]),
			refresh: () => svg([h('path', { key: 'a', d: 'M20 11a8 8 0 1 0-2.3 6' }), h('path', { key: 'b', d: 'M20 4v7h-7' })]),
			gear: () => svg([h('circle', { key: 'a', cx: 12, cy: 12, r: 3 }), h('path', { key: 'b', d: 'M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 13.6H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.7 7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10.4 3V3a2 2 0 1 1 4 0v.1A1.7 1.7 0 0 0 17 4.7l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 10.4H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z' })]),
			list: () => svg([h('path', { key: 'a', d: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01' })]),
			send: () => svg([h('path', { key: 'a', d: 'M12 19V5M5.5 11.5 12 5l6.5 6.5' })]),
			stop: () => svg([h('rect', { key: 'a', x: 7, y: 7, width: 10, height: 10, rx: 2 })]),
			copy: () => svg([h('rect', { key: 'a', x: 9, y: 9, width: 11, height: 11, rx: 2 }), h('path', { key: 'b', d: 'M5 15V5a2 2 0 0 1 2-2h8' })]),
			quote: () => svg([h('path', { key: 'a', d: 'M7 7h10M7 12h10M7 17h6' })]),
			save: () => svg([h('path', { key: 'a', d: 'M5 5h11l3 3v11H5z' }), h('path', { key: 'b', d: 'M8 5v5h7V5M8 19v-5h8v5' })]),
			file: () => svg([h('path', { key: 'a', d: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z' }), h('path', { key: 'b', d: 'M14 3v5h5' })]),
			back: () => svg([h('path', { key: 'a', d: 'M15 6l-6 6 6 6' })]),
			highlight: () => svg([h('path', { key: 'a', d: 'M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z' }), h('path', { key: 'b', d: 'M13.5 6.5 17.5 10.5' })]),
			zoomIn: () => svg([h('circle', { key: 'a', cx: 11, cy: 11, r: 6.5 }), h('path', { key: 'b', d: 'M11 8.5v5M8.5 11h5M16 16l4 4' })]),
			zoomOut: () => svg([h('circle', { key: 'a', cx: 11, cy: 11, r: 6.5 }), h('path', { key: 'b', d: 'M8.5 11h5M16 16l4 4' })]),
			globe: (size = 14) => svg([h('circle', { key: 'a', cx: 12, cy: 12, r: 8.2 }), h('path', { key: 'b', d: 'M3.8 12h16.4M12 3.8c2.3 2.3 3.4 5.1 3.4 8.2S14.3 18 12 20.2C9.7 18 8.6 15.1 8.6 12S9.7 6.1 12 3.8z' })], size),
			trash: () => svg([h('path', { key: 'a', d: 'M4 7h16M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M6.5 7l1 12a1.5 1.5 0 0 0 1.5 1.4h6a1.5 1.5 0 0 0 1.5-1.4l1-12' }), h('path', { key: 'b', d: 'M10 11v6M14 11v6' })]),
		}

		// ------------------------------------------------------------- pdf.js

		let pdfjsPromise = null
		function loadPdfjs() {
			pdfjsPromise ??= new Promise((resolve, reject) => {
				if (window.pdfjsLib) return resolve(window.pdfjsLib)
				const el = document.createElement('script')
				el.src = `${ROUTE}/vendor/pdf.js`
				el.onload = () => {
					const lib = window.pdfjsLib
					if (!lib) return reject(new Error('pdf.js 未能初始化'))
					lib.GlobalWorkerOptions.workerSrc = `${ROUTE}/vendor/pdf.worker.js`
					resolve(lib)
				}
				el.onerror = () => reject(new Error('pdf.js 加载失败'))
				document.head.appendChild(el)
			})
			return pdfjsPromise
		}

		/** Crop a DOM rect out of every page canvas / image it touches. */
		function captureRegion(root, rect) {
			const pieces = []
			const nodes = root.querySelectorAll('.lens-pdf-page canvas, .lens-img-stage img')
			nodes.forEach((node) => {
				const box = node.getBoundingClientRect()
				const left = Math.max(box.left, rect.left)
				const top = Math.max(box.top, rect.top)
				const right = Math.min(box.right, rect.right)
				const bottom = Math.min(box.bottom, rect.bottom)
				if (right - left < 4 || bottom - top < 4) return
				const isCanvas = node.tagName === 'CANVAS'
				const sx = isCanvas ? (left - box.left) * (node.width / box.width) : 0
				const sy = isCanvas ? (top - box.top) * (node.height / box.height) : 0
				const sw = isCanvas ? (right - left) * (node.width / box.width) : 0
				const sh = isCanvas ? (bottom - top) * (node.height / box.height) : 0
				pieces.push({ node, box, left, top, right, bottom, isCanvas, sx, sy, sw, sh })
			})
			if (!pieces.length) return null
			const ratio = 2
			const width = Math.round(Math.max(...pieces.map((p) => p.right - p.left)) * ratio)
			const height = Math.round(pieces.reduce((sum, p) => sum + (p.bottom - p.top), 0) * ratio) + (pieces.length - 1) * 12
			const out = document.createElement('canvas')
			out.width = Math.max(1, width)
			out.height = Math.max(1, height)
			const g = out.getContext('2d')
			g.fillStyle = '#ffffff'
			g.fillRect(0, 0, out.width, out.height)
			let y = 0
			for (const p of pieces) {
				const w = (p.right - p.left) * ratio
				const hgt = (p.bottom - p.top) * ratio
				try {
					if (p.isCanvas) g.drawImage(p.node, p.sx, p.sy, p.sw, p.sh, 0, y, w, hgt)
					else g.drawImage(p.node, 0, y, w, hgt)
				} catch {
					/* tainted canvas: skip */
				}
				y += hgt + 12
			}
			return out.toDataURL('image/png')
		}

		/** True when a PDF page's text layer is a broken placeholder (PowerPoint CJK exports often map glyphs to null CIDs). */
		function pdfTextLooksGarbled(items) {
			let all = ''
			for (const item of items || []) if (item && typeof item.str === 'string') all += item.str
			const compact = all.replace(/\s+/gu, '')
			if (!compact) return true
			if (/(?:版{3,}|\uFFFD{2,}|\u0000{2,})/u.test(compact)) return true
			let bad = 0
			for (const ch of compact) if (ch === '版' || ch === '\uFFFD' || ch === '\u0000') bad += 1
			return compact.length >= 8 && bad / compact.length > 0.3
		}

		/** Notes saved from a broken text layer are placeholder soup; skip them and clean them up. */
		function garbledNoteText(value) {
			const compact = String(value || '').replace(/\s+/gu, '')
			if (!compact) return true
			if (/(?:版{3,}|\uFFFD{2,}|\u0000{2,})/u.test(compact)) return true
			let bad = 0
			for (const ch of compact) if (ch === '版' || ch === '\uFFFD' || ch === '\u0000') bad += 1
			return compact.length >= 6 && bad / compact.length > 0.4
		}

		/** Paint highlights as real <mark> nodes: whitespace-insensitive matching, works in prose and the PDF text layer. */
		function paintHighlights(root, items) {
			if (!root) return 0
			root.querySelectorAll('mark.lens-hl').forEach((mark) => {
				const parent = mark.parentNode
				if (!parent) return
				parent.replaceChild(document.createTextNode(mark.textContent || ''), mark)
				parent.normalize()
			})
			if (!items.length) return 0
			const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
				acceptNode(node) {
					const parent = node.parentElement
					if (!parent) return NodeFilter.FILTER_REJECT
					if (parent.closest('script, style, textarea, mark.lens-hl')) return NodeFilter.FILTER_REJECT
					return NodeFilter.FILTER_ACCEPT
				},
			})
			const nodes = []
			const pageOf = []
			let flat = ''
			const owner = []
			const offset = []
			let node = walker.nextNode()
			while (node) {
				const text = node.nodeValue || ''
				const index = nodes.length
				nodes.push(node)
				const page = node.parentElement?.closest?.('.lens-pdf-page')?.getAttribute('data-page') || ''
				for (let i = 0; i < text.length; i += 1) {
					const ch = text[i]
					if (ch === ' ' || ch === '\n' || ch === '\t' || ch === '\r' || ch === '\u00a0') continue
					flat += ch
					owner.push(index)
					offset.push(i)
					pageOf.push(page)
				}
				node = walker.nextNode()
			}
			if (!flat || !nodes.length) return 0
			const ranges = []
			for (const item of items) {
				if (garbledNoteText(item?.text)) continue
				const needle = String(item.text || '').replace(/\s+/gu, '')
				if (needle.length < 2) continue
				const probe = needle.length > 180 ? needle.slice(0, 180) : needle
				const wantedPage = item.page ? String(item.page) : ''
				let index = flat.indexOf(probe)
				// A note belongs to one page. Searching the whole document used to
				// paint identical snippets on pages the user never touched.
				while (index >= 0 && wantedPage && pageOf[index] !== wantedPage) {
					index = flat.indexOf(probe, index + 1)
				}
				if (index < 0) continue
				const endIndex = index + probe.length
				let cursor = index
				while (cursor < endIndex) {
					const nodeIndex = owner[cursor]
					const startOffset = offset[cursor]
					let next = cursor + 1
					while (next < endIndex && owner[next] === nodeIndex && offset[next] === offset[next - 1] + 1) next += 1
					try {
						const range = document.createRange()
						range.setStart(nodes[nodeIndex], startOffset)
						range.setEnd(nodes[nodeIndex], offset[next - 1] + 1)
						ranges.push(range)
					} catch { /* detached */ }
					cursor = next
				}
			}
			let painted = 0
			for (const range of ranges) {
				try {
					const mark = document.createElement('mark')
					mark.className = 'lens-hl'
					range.surroundContents(mark)
					painted += 1
				} catch { /* skip */ }
			}
			return painted
		}

		/** Wrap the first occurrence of `needle` inside `root` with a highlight mark. */
		function markTextOnce(root, needle) {
			const value = String(needle || '').trim()
			if (!value) return null
			const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
				acceptNode(node) {
					const parent = node.parentElement
					if (!parent) return NodeFilter.FILTER_REJECT
					if (parent.closest('mark.lens-hl, script, style, textarea')) return NodeFilter.FILTER_REJECT
					return NodeFilter.FILTER_ACCEPT
				},
			})
			const short = value.length > 80 ? value.slice(0, 80) : value
			let node = walker.nextNode()
			while (node) {
				const text = node.nodeValue || ''
				const index = text.indexOf(short)
				if (index >= 0) {
					try {
						const range = document.createRange()
						range.setStart(node, index)
						range.setEnd(node, index + short.length)
						const mark = document.createElement('mark')
						mark.className = 'lens-hl'
						range.surroundContents(mark)
						return mark
					} catch {
						return null
					}
				}
				node = walker.nextNode()
			}
			return null
		}

		// ------------------------------------------------------------- PDF view

		/** Per-tab cache of extracted PDF text, so remounting the panel is instant. */
		function readPdfTextCache(path) {
			try { return window.sessionStorage.getItem(`lens-reader:pdftext:${path}`) || '' } catch { return '' }
		}
		function writePdfTextCache(path, text) {
			try { if (text.length < 2_000_000) window.sessionStorage.setItem(`lens-reader:pdftext:${path}`, text) } catch { /* quota */ }
		}

		const MessageBoxMemo = typeof React.memo === 'function' ? React.memo(MessageBox) : MessageBox

		/** Lay OCR lines over the page image as selectable, highlightable text. */
		function paintOcrLayer(container, lines, viewport) {
			if (!container) return
			container.innerHTML = ''
			const frag = document.createDocumentFragment()
			for (const line of lines || []) {
				const text = String(line?.text || '').trim()
				if (!text) continue
				const x = Math.max(0, Math.min(1, Number(line.x) || 0))
				const y = Math.max(0, Math.min(1, Number(line.y) || 0))
				const w = Math.max(0, Math.min(1, Number(line.w) || 0))
				const hgt = Math.max(0.001, Math.min(1, Number(line.h) || 0))
				const span = document.createElement('span')
				span.textContent = `${text} `
				span.dataset.ocr = '1'
				span.style.left = `${x * viewport.width}px`
				span.style.top = `${(1 - y - hgt) * viewport.height}px`
				span.style.fontSize = `${Math.max(7, hgt * viewport.height * 0.86)}px`
				span.style.fontFamily = 'sans-serif'
				span.dataset.target = String(w * viewport.width)
				frag.appendChild(span)
			}
			container.appendChild(frag)
			container.querySelectorAll('span').forEach((span) => {
				const target = Number(span.dataset.target) || 0
				const measured = span.getBoundingClientRect().width
				if (target > 1 && measured > 1) span.style.transform = `scaleX(${(target / measured).toFixed(4)})`
			})
		}

		function PdfPage({ pdfjs, doc, pageNumber, scale, path, onRendered, onOcrText }) {
			const boxRef = useRef(null)
			const canvasRef = useRef(null)
			const textRef = useRef(null)
			const [size, setSize] = useState(null)
			const [visible, setVisible] = useState(false)
			const [error, setError] = useState(null)
			const [ocrState, setOcrState] = useState('idle')
			const ocrLinesRef = useRef(null)
			const ocrRequestedRef = useRef(false)
			const mountedRef = useRef(true)
			useEffect(() => () => { mountedRef.current = false }, [])

			useEffect(() => {
				if (!doc) return
				let alive = true
				doc.getPage(pageNumber).then((page) => {
					if (!alive) return
					const viewport = page.getViewport({ scale })
					setSize({ width: viewport.width, height: viewport.height })
				}).catch((e) => setError(String(e?.message ?? e)))
				return () => { alive = false }
			}, [doc, pageNumber, scale])

			useEffect(() => {
				const el = boxRef.current
				if (!el || !('IntersectionObserver' in window)) {
					setVisible(true)
					return undefined
				}
				// Keep only pages near the viewport rendered. Long PDFs otherwise pile
				// up one full-resolution canvas per page and eventually freeze the window.
				const io = new IntersectionObserver((entries) => {
					for (const entry of entries) setVisible(entry.isIntersecting)
				}, { rootMargin: '1000px 0px' })
				io.observe(el)
				return () => io.disconnect()
			}, [])

			useEffect(() => {
				if (!visible || !doc || !size || !pdfjs) return undefined
				let cancelled = false
				let task = null
				;(async () => {
					const page = await doc.getPage(pageNumber)
					if (cancelled) return
					const viewport = page.getViewport({ scale })
					const canvas = canvasRef.current
					if (!canvas) return
					const ratio = Math.min(2.5, window.devicePixelRatio || 1)
					canvas.width = Math.floor(viewport.width * ratio)
					canvas.height = Math.floor(viewport.height * ratio)
					canvas.style.width = `${Math.floor(viewport.width)}px`
					canvas.style.height = `${Math.floor(viewport.height)}px`
					const ctx = canvas.getContext('2d')
					task = page.render({ canvasContext: ctx, viewport, transform: ratio === 1 ? null : [ratio, 0, 0, ratio, 0, 0] })
					await task.promise
					if (cancelled) return
					const content = await page.getTextContent()
					if (cancelled) return
					const garbled = pdfTextLooksGarbled(content.items)
					const container = textRef.current
					if (container) {
						if (garbled) {
							if (ocrLinesRef.current) {
								paintOcrLayer(container, ocrLinesRef.current, viewport)
								onOcrText?.(pageNumber, ocrLinesRef.current.map((line) => String(line?.text || '')).filter(Boolean).join('\n'))
							} else {
								// Never expose placeholder glyphs as selectable text: selecting
								// them produced garbage notes and bogus highlight matches.
								container.innerHTML = ''
							}
						} else {
							container.innerHTML = ''
							const frag = document.createDocumentFragment()
							for (const item of content.items) {
								if (!item.str) continue
								const tx = pdfjs.Util.transform(viewport.transform, item.transform)
								const angle = Math.atan2(tx[1], tx[0])
								const fontHeight = Math.hypot(tx[2], tx[3])
								const span = document.createElement('span')
								span.textContent = item.str
								span.style.left = `${tx[4]}px`
								span.style.top = `${tx[5] - fontHeight}px`
								span.style.fontSize = `${fontHeight}px`
								span.style.fontFamily = item.fontName ? 'sans-serif' : 'sans-serif'
								const target = (item.width || 0) * scale
								if (angle) span.dataset.rot = String(angle)
								span.dataset.target = String(target)
								frag.appendChild(span)
							}
							container.appendChild(frag)
							// Horizontal fit: scale each glyph run to the width pdf.js expects.
							container.querySelectorAll('span').forEach((span) => {
								const target = Number(span.dataset.target) || 0
								const measured = span.getBoundingClientRect().width
								const rot = Number(span.dataset.rot) || 0
								const parts = []
								if (rot) parts.push(`rotate(${rot}rad)`)
								if (target > 1 && measured > 1) parts.push(`scaleX(${(target / measured).toFixed(4)})`)
								if (parts.length) span.style.transform = parts.join(' ')
							})
						}
					}
					if (garbled && !ocrLinesRef.current && !ocrRequestedRef.current) {
						ocrRequestedRef.current = true
						setOcrState('pending')
						const maxW = 1600
						const down = Math.min(1, maxW / Math.max(1, canvas.width))
						const off = document.createElement('canvas')
						off.width = Math.max(1, Math.round(canvas.width * down))
						off.height = Math.max(1, Math.round(canvas.height * down))
						off.getContext('2d').drawImage(canvas, 0, 0, off.width, off.height)
						const image = off.toDataURL('image/jpeg', 0.86)
						const key = `${path}|${pageNumber}|${doc?.fingerprints?.[0] || ''}`
						const requestedViewport = viewport
						// The request intentionally outlives this render effect: a zoom
						// while OCR is in flight must not cancel the answer and leave the
						// page stuck on "recognizing". Only an unmount discards it.
						api.ocr({ key, image }).then((result) => {
							if (!mountedRef.current) return
							if (result?.available && Array.isArray(result.lines)) {
								ocrLinesRef.current = result.lines
								setOcrState('done')
								const rect = boxRef.current?.getBoundingClientRect()
								const vp = rect && rect.width > 0 ? { width: rect.width, height: rect.height } : requestedViewport
								const layer = textRef.current
								if (layer) paintOcrLayer(layer, result.lines, vp)
								onOcrText?.(pageNumber, result.lines.map((line) => String(line?.text || '')).filter(Boolean).join('\n'))
								try { window.dispatchEvent(new Event('lens-reader:ocr')) } catch { /* ignore */ }
							} else {
								ocrRequestedRef.current = false
								setOcrState('off')
							}
						}).catch(() => {
							if (!mountedRef.current) return
							ocrRequestedRef.current = false
							setOcrState('off')
						})
					}
					onRendered?.(pageNumber, content.items.map((i) => i.str).join(''))
				})().catch((e) => { if (!cancelled) setError(String(e?.message ?? e)) })
				return () => {
					cancelled = true
					try { task?.cancel?.() } catch { /* already finished */ }
					const canvas = canvasRef.current
					if (canvas) {
						canvas.width = 0
						canvas.height = 0
					}
					if (textRef.current) textRef.current.innerHTML = ''
				}
			}, [visible, doc, pageNumber, scale, pdfjs, path])

			return h('div', { className: 'lens-pdf-page', ref: boxRef, style: size ? { width: `${Math.floor(size.width)}px`, height: `${Math.floor(size.height)}px` } : { width: '100%', height: '60vh' }, 'data-page': pageNumber },
				error ? h('div', { style: { padding: 24, color: 'var(--lens-fg3)', fontSize: 12 } }, `第 ${pageNumber} 页渲染失败：${error}`) : null,
				h('canvas', { ref: canvasRef }),
				h('div', { className: 'lens-text-layer', ref: textRef }),
				ocrState === 'pending' ? h('div', { className: 'lens-ocr-chip' }, '正在识别文字…') : null,
				ocrState === 'off' ? h('div', { className: 'lens-ocr-chip' }, '文字识别不可用') : null,
				size ? h('div', { className: 'lens-page-num' }, String(pageNumber)) : null,
			)
		}

		const PdfPageView = typeof React.memo === 'function' ? React.memo(PdfPage) : PdfPage

		// A render error used to unmount the entire panel (React 18 unmounts the
		// root when a render throws), leaving a blank window the user could only
		// fix by restarting. Keep the failure inside a readable card with a reload.
		const LensBoundary = typeof React.Component === 'function'
			? class LensBoundary extends React.Component {
				constructor(props) {
					super(props)
					this.state = { error: null }
				}
				static getDerivedStateFromError(error) {
					return { error }
				}
				componentDidCatch(error) {
					try { console.error('[lens-reader] render error', error) } catch { /* ignore */ }
				}
				render() {
					if (!this.state.error) return this.props.children
					const t = this.props.t || {}
					return h('div', { className: 'lens-crash' },
						h('div', { className: 'lens-crash-title' }, t.crashTitle || '阅读器出错'),
						h('div', { className: 'lens-crash-text' }, t.crashHint || '界面已停止渲染，刷新后可继续阅读（最近的高亮与笔记已保存在磁盘上）。'),
						h('pre', { className: 'lens-crash-detail' }, String(this.state.error?.message || this.state.error)),
						h('button', { type: 'button', className: 'lens-primary', onClick: () => { try { window.location.reload() } catch { /* ignore */ } } }, t.crashReload || '刷新页面'),
					)
				}
			}
			// The SSR preview harness ships a tiny React stub without Component;
			// there the boundary is a transparent pass-through.
			: (props) => props.children

		function PdfView({ path, src, zoom, containerRef, onText, onProgress, onScale, onApi }) {
			const [pdfjs, setPdfjs] = useState(null)
			const [doc, setDoc] = useState(null)
			const [count, setCount] = useState(0)
			const [error, setError] = useState(null)
			const [baseWidth, setBaseWidth] = useState(0)
			const [availWidth, setAvailWidth] = useState(0)
			const textParts = useRef([])
			const ocrPagesRef = useRef(new Map())
			const textReadyRef = useRef(false)
			const docRef = useRef(null)
			const pushTimerRef = useRef(null)

			const flushText = () => {
				if (pushTimerRef.current) {
					window.clearTimeout(pushTimerRef.current)
					pushTimerRef.current = null
				}
				const parts = textParts.current
				if (!Array.isArray(parts) || !parts.length) return
				onText?.(parts.join('\n\n'), parts)
			}

			const handleOcrText = (pageNumber, text) => {
				if (!text) return
				ocrPagesRef.current.set(pageNumber, text)
				if (!textReadyRef.current) return
				const parts = textParts.current
				if (!Array.isArray(parts) || !parts.length) return
				parts[pageNumber - 1] = text
				textParts.current = parts
				// OCR arrives page by page; a full-document text push per page made a
				// long PDF repeatedly rewrite the cache. Coalesce into one push.
				if (pushTimerRef.current) return
				pushTimerRef.current = window.setTimeout(() => {
					pushTimerRef.current = null
					flushText()
				}, 900)
			}

			// Pages are rendered lazily, but the AI panel sometimes needs a page that
			// is far outside the viewport (the passage that actually answers the
			// question). Expose an on-demand renderer instead of guessing from the
			// pages that happen to be on screen.
			useEffect(() => {
				if (!doc) { onApi?.(null); return undefined }
				let alive = true
				const renderPage = async (number, maxWidth = 1100) => {
					if (!alive) return null
					const page = await doc.getPage(number)
					const base = page.getViewport({ scale: 1 })
					const scale = Math.min(2, Math.max(0.5, maxWidth / base.width))
					const viewport = page.getViewport({ scale })
					const canvas = document.createElement('canvas')
					canvas.width = Math.floor(viewport.width)
					canvas.height = Math.floor(viewport.height)
					const context = canvas.getContext('2d')
					if (!context) return null
					context.fillStyle = '#ffffff'
					context.fillRect(0, 0, canvas.width, canvas.height)
					await page.render({ canvasContext: context, viewport }).promise
					return canvas.toDataURL('image/jpeg', 0.85)
				}
				onApi?.({ renderPage })
				return () => { alive = false; onApi?.(null) }
			}, [doc, onApi])

			// Fit-to-width needs the live width of the scroll container: it changes
			// when the AI rail is dragged, the window resizes, or the outline opens.
			useEffect(() => {
				const el = containerRef?.current
				if (!el || typeof ResizeObserver !== 'function') return undefined
				let timer = null
				const measure = () => {
					const styles = window.getComputedStyle(el)
					const width = el.clientWidth - (parseFloat(styles.paddingLeft) || 0) - (parseFloat(styles.paddingRight) || 0)
					window.clearTimeout(timer)
					timer = window.setTimeout(() => setAvailWidth(Math.max(0, width)), 90)
				}
				measure()
				const observer = new ResizeObserver(measure)
				observer.observe(el)
				return () => { window.clearTimeout(timer); observer.disconnect() }
			}, [containerRef])

			useEffect(() => {
				let alive = true
				setError(null)
				setCount(0)
				textParts.current = []
				ocrPagesRef.current = new Map()
				textReadyRef.current = false
				;(async () => {
					try {
						const lib = await loadPdfjs()
						if (!alive) return
						setPdfjs(lib)
						const loaded = await lib.getDocument({ url: src || api.fileUrl(path), isEvalSupported: false }).promise
						if (!alive) return
						docRef.current = loaded
						setDoc(loaded)
						setCount(loaded.numPages)
						try {
							const first = await loaded.getPage(1)
							const viewport = first.getViewport({ scale: 1 })
							if (alive) setBaseWidth(viewport.width)
						} catch { /* fall back to a 1:1 scale */ }
						onProgress?.({ pages: loaded.numPages })
						// Text extraction is the expensive part; a panel remount (switching
						// conversations) reuses the per-tab cache instead of re-parsing.
						const cached = readPdfTextCache(path)
						if (cached) {
							const cachedParts = cached.split('\n\n')
							// A cache written by an older version (or before OCR finished)
							// can still be placeholder soup; only trust it when it is clean.
							const cachedGarbled = cachedParts.some((part) => pdfTextLooksGarbled([{ str: part }]))
							if (!cachedGarbled) {
								textParts.current = cachedParts
								textReadyRef.current = true
								onText?.(cached, cachedParts)
								return
							}
						}
						// Background text extraction for the agent tool and context.
						const parts = []
						for (let i = 1; i <= loaded.numPages; i += 1) {
							if (!alive) break
							try {
								const page = await loaded.getPage(i)
								const content = await page.getTextContent()
								let line = ''
								const lines = []
								for (const item of content.items) {
									if (typeof item.str !== 'string') continue
									line += item.str
									if (item.hasEOL) { lines.push(line); line = '' }
								}
								if (line) lines.push(line)
								parts.push(ocrPagesRef.current.get(i) || lines.join('\n'))
								if (i % 5 === 0 || i === loaded.numPages) onProgress?.({ pages: loaded.numPages, done: i })
							} catch {
								parts.push(ocrPagesRef.current.get(i) || '')
							}
						}
						if (alive) {
							for (const [pageNumber, text] of ocrPagesRef.current) {
								if (pageNumber >= 1 && pageNumber <= parts.length) parts[pageNumber - 1] = text
							}
							const text = parts.join('\n\n')
							textParts.current = parts
							textReadyRef.current = true
							writePdfTextCache(path, text)
							onText?.(text, parts)
							// A broken text layer (placeholder CIDs) cannot be repaired from
							// pdf.js. OCR every damaged page in the background so the AI's
							// whole-document context and search are not left with "版版版".
							const garbledPages = []
							for (let i = 0; i < parts.length; i += 1) {
								if (pdfTextLooksGarbled([{ str: parts[i] }])) garbledPages.push(i + 1)
							}
							if (garbledPages.length) {
								;(async () => {
									let sincePush = 0
									for (const pageNumber of garbledPages) {
										if (!alive) return
										try {
											const page = await loaded.getPage(pageNumber)
											if (!alive) return
											const base = page.getViewport({ scale: 1 })
											const bgScale = Math.min(1.5, Math.max(0.6, 1400 / base.width))
											const viewport = page.getViewport({ scale: bgScale })
											const canvas = document.createElement('canvas')
											canvas.width = Math.floor(viewport.width)
											canvas.height = Math.floor(viewport.height)
											const context = canvas.getContext('2d')
											if (!context) return
											context.fillStyle = '#ffffff'
											context.fillRect(0, 0, canvas.width, canvas.height)
											await page.render({ canvasContext: context, viewport }).promise
											if (!alive) return
											const result = await api.ocr({
												key: `${path}|${pageNumber}|${loaded.fingerprints?.[0] || ''}`,
												image: canvas.toDataURL('image/jpeg', 0.86),
											})
											if (!alive) return
											const pageText = result?.available && Array.isArray(result.lines)
												? result.lines.map((line) => String(line?.text || '')).filter(Boolean).join('\n')
												: ''
											if (pageText) {
												ocrPagesRef.current.set(pageNumber, pageText)
												parts[pageNumber - 1] = pageText
												textParts.current = parts
												writePdfTextCache(path, parts.join('\n\n'))
												sincePush += 1
												if (sincePush >= 4) {
													sincePush = 0
													flushText()
												}
											}
										} catch { /* one bad page must not stop the rest */ }
									}
									if (alive && sincePush) flushText()
								})()
							}
						}
					} catch (e) {
						if (alive) setError(String(e?.message ?? e))
					}
				})()
				return () => {
					alive = false
					if (pushTimerRef.current) {
						window.clearTimeout(pushTimerRef.current)
						pushTimerRef.current = null
					}
					try { docRef.current?.destroy?.() } catch { /* already gone */ }
				}
			}, [path])

			const fitScale = baseWidth && availWidth ? Math.max(0.3, (availWidth - 4) / baseWidth) : 1
			const scale = zoom?.mode === 'manual' ? Math.max(0.3, Number(zoom.value) || 1) : fitScale
			useEffect(() => { onScale?.(scale) }, [scale, onScale])

			if (error) return h('div', { className: 'lens-mid' }, `PDF 打开失败：${error}`)
			if (!doc) return h('div', { className: 'lens-mid' }, h('div', { className: 'lens-spinner' }), '加载 PDF…')
			const pages = []
			for (let i = 1; i <= count; i += 1) pages.push(h(PdfPageView, { key: `${path}:${i}`, pdfjs, doc, pageNumber: i, scale, path, onOcrText: handleOcrText }))
			return h('div', { className: 'lens-page-wrap' }, pages)
		}

		// ------------------------------------------------------- rich answers

		const INLINE_RE = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*|\[[^\]\n]+\]\([^)\s]+\))/gu

		/** Render inline markdown (bold / italic / code / link) into React nodes. */
		function inlineNodes(source, keyBase) {
			const text = String(source ?? '')
			const nodes = []
			let last = 0
			let index = 0
			INLINE_RE.lastIndex = 0
			let match = INLINE_RE.exec(text)
			while (match) {
				if (match.index > last) nodes.push(text.slice(last, match.index))
				const token = match[0]
				const key = `${keyBase}-i${index}`
				if (token.startsWith('**')) nodes.push(h('strong', { key }, token.slice(2, -2)))
				else if (token.startsWith('`')) nodes.push(h('code', { key }, token.slice(1, -1)))
				else if (token.startsWith('[')) {
					const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/u.exec(token)
					nodes.push(link ? h('a', { key, href: link[2], target: '_blank', rel: 'noreferrer' }, link[1]) : token)
				} else nodes.push(h('em', { key }, token.slice(1, -1)))
				last = match.index + token.length
				index += 1
				match = INLINE_RE.exec(text)
			}
			if (last < text.length) nodes.push(text.slice(last))
			return nodes.filter((node) => node !== '')
		}

		function splitRow(line) {
			const trimmed = String(line).trim().replace(/^\|/u, '').replace(/\|$/u, '')
			return trimmed.split('|').map((cell) => cell.trim())
		}

		/** Small markdown renderer: paragraphs, headings, lists, tables, quotes, code. */
		// Pick the pages that can answer the question. Page screenshots are only
		// worth sending when they plausibly contain the answer, so score every
		// page against the question's words and Chinese bigrams, then keep the
		// best one or two.
		const VISUAL_QUESTION = /(图|图片|图示|图中|截图|表格|图表|照片|示意图|流程图|结构图|figure|image|chart|table|screenshot)/iu
		function locatePages(pages, query, options = {}) {
			if (!Array.isArray(pages) || pages.length < 2) return null
			const latin = (String(query || '').match(/[A-Za-z][A-Za-z0-9+.-]{1,}/gu) || []).map((word) => word.toLowerCase())
			const cjkRuns = String(query || '').match(/[\u4e00-\u9fff]{2,}/gu) || []
			const tokens = new Set(latin)
			for (const run of cjkRuns) {
				for (let index = 0; index < run.length - 1; index += 1) tokens.add(run.slice(index, index + 2))
				if (run.length >= 3) tokens.add(run)
			}
			const list = [...tokens].filter((token) => token.length >= 2).slice(0, 160)
			if (!list.length) return null
			const scored = pages.map((pageText, index) => {
				// A table-of-contents page repeats every section title, so it scores
				// high for any topic without containing the answer. Skip it.
				if (/目录/u.test(pageText.slice(0, 120))) return { page: index + 1, score: 0, chars: pageText.length }
				let score = 0
				for (const token of list) {
					let at = pageText.indexOf(token)
					let hits = 0
					while (at >= 0 && hits < 6) {
						score += token.length >= 4 ? 3 : 2
						hits += 1
						at = pageText.indexOf(token, at + token.length)
					}
				}
				return { page: index + 1, score, chars: pageText.length }
			}).filter((item) => item.score > 0).sort((a, b) => b.score - a.score)
			if (!scored.length) return null
			const visual = options.visual != null ? options.visual : VISUAL_QUESTION.test(String(query || ''))
			const best = scored[0]
			// Only the passage that actually answers the question is eligible. A
			// page qualifies for a screenshot when the user explicitly asked about
			// a visual, or when that page is almost entirely a picture (a team
			// chart, a scanned table): little extracted text is the reliable hint.
			// Additional "sparse" pages are NOT attached — that is how a definition
			// question ended up shipping two unrelated penalty tables.
			let picked
			if (visual) picked = scored.slice(0, options.limit || 2)
			else if (best.chars < 300) picked = [best]
			else picked = []
			if (!picked.length) return null
			return { pages: picked.map((item) => item.page).sort((a, b) => a - b), best }
		}
		if (typeof globalThis !== 'undefined' && globalThis.__LENS_TEST__) globalThis.__lensLocatePages = locatePages

		function renderRich(source) {
			const lines = String(source ?? '').replace(/\r\n?/gu, '\n').split('\n')
			const blocks = []
			let key = 0
			const nextKey = () => `b${key++}`
			let i = 0
			while (i < lines.length) {
				const line = lines[i]
				const trimmed = line.trim()
				if (!trimmed) { i += 1; continue }

				if (/^```/u.test(trimmed)) {
					const code = []
					i += 1
					while (i < lines.length && !/^```/u.test(lines[i].trim())) { code.push(lines[i]); i += 1 }
					i += 1
					blocks.push(h('pre', { key: nextKey() }, h('code', null, code.join('\n'))))
					continue
				}

				if (/^\|.*\|$/u.test(trimmed) && i + 1 < lines.length && /^\|?[\s:|-]+\|?$/u.test(lines[i + 1].trim()) && lines[i + 1].includes('-')) {
					const head = splitRow(trimmed)
					i += 2
					const rows = []
					while (i < lines.length && /^\|.*\|$/u.test(lines[i].trim())) { rows.push(splitRow(lines[i])); i += 1 }
					blocks.push(h('table', { key: nextKey() },
						h('thead', null, h('tr', null, head.map((cell, cellIndex) => h('th', { key: `h${cellIndex}` }, inlineNodes(cell, `th${cellIndex}`))))),
						h('tbody', null, rows.map((row, rowIndex) => h('tr', { key: `r${rowIndex}` }, row.map((cell, cellIndex) => h('td', { key: `c${cellIndex}` }, inlineNodes(cell, `td${rowIndex}-${cellIndex}`)))))),
					))
					continue
				}

				const heading = /^(#{1,6})\s+(.*)$/u.exec(trimmed)
				if (heading) {
					const level = Math.min(3, heading[1].length)
					const tag = ['h3', 'h4', 'h5'][level - 1] || 'h5'
					blocks.push(h(tag, { key: nextKey() }, inlineNodes(heading[2], `h${key}`)))
					i += 1
					continue
				}

				if (/^([-*+])\s+/u.test(trimmed) || /^\d+[.)]\s+/u.test(trimmed)) {
					const ordered = /^\d+[.)]\s+/u.test(trimmed)
					const items = []
					while (i < lines.length && (/^([-*+])\s+/u.test(lines[i].trim()) || /^\d+[.)]\s+/u.test(lines[i].trim()))) {
						items.push(lines[i].trim().replace(/^([-*+]|\d+[.)])\s+/u, ''))
						i += 1
					}
					blocks.push(h(ordered ? 'ol' : 'ul', { key: nextKey() }, items.map((item, itemIndex) => h('li', { key: `l${itemIndex}` }, inlineNodes(item, `li${itemIndex}`)))))
					continue
				}

				if (/^>\s?/u.test(trimmed)) {
					const quote = []
					while (i < lines.length && /^>\s?/u.test(lines[i].trim())) { quote.push(lines[i].trim().replace(/^>\s?/u, '')); i += 1 }
					blocks.push(h('blockquote', { key: nextKey() }, inlineNodes(quote.join(' '), 'q')))
					continue
				}

				if (/^(-{3,}|\*{3,})$/u.test(trimmed)) {
					blocks.push(h('hr', { key: nextKey() }))
					i += 1
					continue
				}

				const paragraph = []
				while (i < lines.length) {
					const current = lines[i].trim()
					if (!current || /^```/u.test(current) || /^#{1,6}\s+/u.test(current) || /^>\s?/u.test(current) || /^([-*+])\s+/u.test(current) || /^\d+[.)]\s+/u.test(current) || /^\|.*\|$/u.test(current)) break
					paragraph.push(current)
					i += 1
				}
				if (paragraph.length) {
					blocks.push(h('p', { key: nextKey() }, inlineNodes(paragraph.join('\n'), `p${key}`)))
				} else {
					// A line the paragraph loop refuses to absorb (a table header whose
					// separator row hasn't streamed in yet). Consume it or this loop spins
					// forever and freezes the whole window mid-stream.
					blocks.push(h('p', { key: nextKey() }, inlineNodes(trimmed, `p${key}`)))
					i += 1
				}
			}
			return blocks.length ? blocks : null
		}

		// ----------------------------------------------------------- AI message

		function MessageBox({ msg, t, onCopy, onApply, onPreview }) {
			const text = msg.text || ''
			const streaming = msg.streaming
			const assistant = msg.role === 'assistant'
			// `stage` used to be referenced as a bare variable below. It only stayed
			// alive because the first stage was always 'searching'; the moment a
			// non-searching stage (reading/thinking) or an empty stage arrived, the
			// render threw a ReferenceError and React unmounted the whole panel —
			// the window went blank right after sending a question.
			const stage = msg.stage || ''
			return h('div', { className: 'lens-msg', 'data-role': msg.role },
				msg.quotes?.length ? h('div', { className: 'lens-msg-quotes' }, msg.quotes.map((item, index) => h('div', { className: 'lens-msg-quote', key: `${item.page || 0}:${index}` },
					h('span', { className: 'lens-quote-page' }, item.page ? `P${item.page}` : t.quote),
					h('span', null, String(item.text || '').replace(/\s+/gu, ' ').slice(0, 220)),
				))) : null,
				msg.snippet ? h('div', { className: 'lens-msg-snip' }, msg.snippet) : null,
				msg.image ? h('button', { type: 'button', className: 'lens-msg-thumb', title: t.expandImage || '', onClick: () => onPreview?.(msg.image) }, h('img', { src: msg.image, alt: '' })) : null,
				Array.isArray(msg.images) && msg.images.length ? h('div', { className: 'lens-msg-thumbs' }, msg.images.map((src, index) => h('button', { key: `${index}-${String(src).slice(-24)}`, type: 'button', className: 'lens-msg-thumb', title: t.expandImage || '', onClick: () => onPreview?.(src) }, h('img', { src, alt: '' })))) : null,
				msg.files?.length ? h('div', { className: 'lens-msg-files' }, msg.files.map((name, index) => h('span', { className: 'lens-msg-file', key: `${name}:${index}` }, Icons.file(), name))) : null,
				assistant && streaming && !text
					? h('div', { className: 'lens-think' },
						h('span', { className: 'lens-dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
						h('span', null, msg.stage === 'searching' ? t.webSearching : (stage === 'reading' && msg.stageTotal > 1 ? `${t.reading}（${msg.stageIndex || 1}/${msg.stageTotal}）` : (stage === 'reading' ? t.reading : t.thinking))),
					)
					: null,
				assistant && streaming && !text
					? null
					: h('div', { className: 'lens-bubble' },
						assistant ? h('div', { className: 'lens-rich' }, renderRich(text), streaming ? h('span', { className: 'lens-caret' }) : null) : text,
						msg.error ? h('div', { style: { color: '#d9534f', marginTop: 6, fontSize: 12 } }, msg.error) : null,
					),
				msg.role === 'assistant' && Array.isArray(msg.sources) && msg.sources.length
					? h('div', { className: 'lens-sources' },
						h('div', { className: 'lens-sources-head' },
							h('span', { className: 'lens-sources-title' }, t.webSources),
							Array.isArray(msg.queries) && msg.queries.length
								? h('span', { className: 'lens-sources-query', title: msg.queries.join(' / ') }, `检索：${msg.queries.join(' / ')}`)
								: null,
						),
						msg.sources.slice(0, 6).map((item, index) => h('a', { key: `${index}-${item.url}`, className: 'lens-source', href: item.url, target: '_blank', rel: 'noreferrer noopener', title: item.title },
							h('span', { className: 'lens-source-index' }, String(index + 1)),
							h('span', { className: 'lens-source-title' }, item.title || item.url),
						)),
					)
					: null,
				msg.role === 'assistant' && !streaming && text
					? h('div', { className: 'lens-msg-actions' },
						h('button', { type: 'button', className: 'lens-btn', onClick: () => onCopy(text) }, Icons.copy(), t.copy),
						msg.mode === 'edit' ? h('button', { type: 'button', className: 'lens-btn', onClick: () => onApply(text) }, Icons.save(), t.apply) : null,
					)
					: null,
			)
		}

		// ------------------------------------------------------------ AI stream

		/** Kick off a background answer; the Host keeps streaming even if the panel unmounts. */
		async function startAI(payload) {
			const res = await fetch(`${ROUTE}/ai`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(payload),
			})
			const body = await res.json().catch(() => ({}))
			if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`)
			return body.jobId
		}

		// ------------------------------------------------------------ the panel

		// Cross-slot handles shared by the main panel, the sidebar entry and the
		// composer bridge: `open(path)` opens a document, `quote` is the composer's
		// inputActions object captured by the dock bridge.
		const actions = { open: null, quote: null, current: null }

		function makeReaderPanel(t, actions) {
			return function ReaderPanel() {
				const [doc, setDoc] = useState(null)
				const [status, setStatus] = useState('idle')
				const [error, setError] = useState(null)
				const [recents, setRecents] = useState(() => readStore(LS.recent, []))
				const [settings, setSettings] = useState(() => ({ aiOpen: true, fontSize: 16, lineHeight: 1.85, railWidth: 392, lang: 'zh-Hans', provider: '', model: '', effort: '', web: true, effortPicked: false, ...readStore(LS.settings, {}) }))
				const [msgs, setMsgs] = useState([])
				const [busy, setBusy] = useState(false)
				const [draft, setDraft] = useState('')
				const [editMode, setEditMode] = useState(false)
				const [editText, setEditText] = useState('')
				const [baseText, setBaseText] = useState('')
				const [dirty, setDirty] = useState(false)
				const [regionMode, setRegionMode] = useState(false)
				const [regionRect, setRegionRect] = useState(null)
				const [models, setModels] = useState({ providers: [], current: {} })
				const [showOpen, setShowOpen] = useState(false)
				const [showSettings, setShowSettings] = useState(false)
				const [showOutline, setShowOutline] = useState(false)
				const [zoomPdf, setZoomPdf] = useState({ mode: 'fit', value: 1 })
				const [pdfScale, setPdfScale] = useState(1)
				const [imgZoom, setImgZoom] = useState(1)
				const [page, setPage] = useState(0)
				const [quotes, setQuotes] = useState([])
				const [railDrag, setRailDrag] = useState(false)
				const [toast, setToast] = useState(null)
				const [selBar, setSelBar] = useState(null)
				const [aiDraft, setAiDraft] = useState('')
				// IME sessions end with Enter, and that Enter must not send the draft.
				const composingRef = useRef(false)
				const [editInstruction, setEditInstruction] = useState('')
				const [pdfProgress, setPdfProgress] = useState(null)
				const [drawer, setDrawer] = useState(null)
				const [preview, setPreview] = useState(null)
				const [highlights, setHighlights] = useState([])
				const [attached, setAttached] = useState([])
				const attachedRef = useRef(attached)
				useEffect(() => { attachedRef.current = attached }, [attached])
				const [activeJob, setActiveJob] = useState(null)

				const contentRef = useRef(null)
				const undoRef = useRef([])
				const mainRef = useRef(null)
				const rootRef = useRef(null)
				const [leadingPad, setLeadingPad] = useState(0)
				useEffect(() => {
					if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return
					const check = () => {
						const root = rootRef.current
						const seat = document.querySelector('[data-shell-leading]')
						if (!root || !seat) { setLeadingPad(0); return }
						const a = root.getBoundingClientRect()
						const b = seat.getBoundingClientRect()
						const overlap = b.left < a.left + 120 && b.top < a.top + 56 && b.bottom > a.top
						const pad = overlap ? Math.min(220, Math.max(0, Math.round(b.right - a.left + 10))) : 0
						setLeadingPad(pad)
					}
					let timer = 0
					const schedule = () => { clearTimeout(timer); timer = setTimeout(check, 80) }
					check()
					const mo = new MutationObserver(schedule)
					mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-sidebar-collapsed'] })
					window.addEventListener('resize', schedule)
					return () => { clearTimeout(timer); mo.disconnect(); window.removeEventListener('resize', schedule) }
				}, [])
				const abortRef = useRef(null)
				const docRef = useRef(null)
				const msgsRef = useRef([])
				const pdfTextRef = useRef('')
				const activeJobRef = useRef(null)
				const pdfApiRef = useRef(null)
				const aiIdRef = useRef(null)
			const deltaBufRef = useRef('')
			const deltaTimerRef = useRef(null)
			// Streaming can emit hundreds of deltas per second; repainting the whole
			// chat on every token pegs the renderer (and once froze the app).
			const queueDelta = (chunk) => {
				if (!chunk) return
				deltaBufRef.current += chunk
				if (deltaTimerRef.current) return
				deltaTimerRef.current = window.setTimeout(() => {
					deltaTimerRef.current = null
					const buffered = deltaBufRef.current
					deltaBufRef.current = ''
					if (!buffered) return
					setMsgs((prev) => prev.map((m) => (m.id === aiIdRef.current ? { ...m, text: `${m.text || ''}${buffered}` } : m)))
				}, 80)
			}
			const flushDelta = () => {
				if (deltaTimerRef.current) {
					window.clearTimeout(deltaTimerRef.current)
					deltaTimerRef.current = null
				}
				deltaBufRef.current = ''
			}

				const msgEndRef = useRef(null)
				const msgsBoxRef = useRef(null)
				const attachInputRef = useRef(null)
				docRef.current = doc
				msgsRef.current = msgs

				const notify = (text) => {
					setToast(text)
					window.setTimeout(() => setToast((cur) => (cur === text ? null : cur)), 1600)
				}

				useEffect(() => { ensureStyles() }, [])

				// persist settings
				useEffect(() => {
					writeStore(LS.settings, {
						aiOpen: settings.aiOpen, fontSize: settings.fontSize, lineHeight: settings.lineHeight,
						railWidth: settings.railWidth, lang: settings.lang, provider: settings.provider, model: settings.model, effort: settings.effort,
					})
				}, [settings])

				// model catalog
				useEffect(() => {
					let alive = true
					api.models().then((data) => {
						if (!alive) return
						setModels(data)
						// Keep the picker honest: a stored route may point at a provider that no
						// longer exists (or never had models), so validate against the catalog.
						setSettings((s) => {
							const list = data.providers || []
							const known = list.find((p) => p.id === s.provider) || list[0]
							if (!known) return s
							const modelId = known.models?.some((m) => m.id === s.model) ? s.model : known.models?.[0]?.id || ''
							const info = known.models?.find((m) => m.id === modelId)
							const efforts = info?.efforts || []
							const preferred = pickEffort(efforts, s.effortPicked ? s.effort : '') || info?.defaultEffort || ''
							return { ...s, provider: known.id, model: modelId, effort: preferred }
						})
					}).catch(() => {})
					return () => { alive = false }
				}, [])

				// host events: the agent (or /lens) can push a document open
				useEffect(() => {
					let source
					try {
						source = new EventSource(`${ROUTE}/events`)
						source.onmessage = (event) => {
							try {
								const payload = JSON.parse(event.data)
								if (payload?.type === 'open' && typeof payload.path === 'string') openPath(payload.path, { external: true })
								if (payload?.type === 'ai-delta' && payload.jobId && payload.jobId === activeJobRef.current) {
									queueDelta(payload.delta)
								}
								if (payload?.type === 'ai-stage' && payload.jobId && payload.jobId === activeJobRef.current) {
									setMsgs((prev) => prev.map((m) => (m.id === aiIdRef.current ? { ...m, stage: payload.stage, stageIndex: payload.index || 0, stageTotal: payload.total || 0 } : m)))
								}
								if (payload?.type === 'ai-web-error' && payload.jobId && payload.jobId === activeJobRef.current) {
									notify(`${t.webFailed}：${payload.error || ''}`)
								}
								if (payload?.type === 'ai-done' && payload.job && payload.job.id === activeJobRef.current) {
									const job = payload.job
									flushDelta()
									activeJobRef.current = null
									setActiveJob(null)
									setBusy(false)
									setMsgs((prev) => {
										const liveId = aiIdRef.current
										const known = liveId && prev.some((m) => m.id === liveId)
										const next = known
											? prev.map((m) => (m.id === liveId
												? { ...m, text: job.text || m.text, streaming: false, stage: '', sources: job.sources || m.sources, queries: job.queries || m.queries, error: job.error || null }
												: m))
											: [...prev, { id: liveId || `a${Date.now()}`, role: 'assistant', mode: job.mode, text: job.text || '', streaming: false, stage: '', sources: job.sources || [], queries: job.queries || [], error: job.error || null }]
										const path = docRef.current?.path
										if (path) {
											try {
												const all = readStore(LS.chats, {})
												all[path] = next.filter((m) => !m.streaming).slice(-40)
												writeStore(LS.chats, all)
												const pending = readStore(LS.pending, {})
												if (pending[path]?.jobId === job.id) { delete pending[path]; writeStore(LS.pending, pending) }
											} catch { /* quota */ }
										}
										return next
									})
								}
							} catch { /* ignore malformed frame */ }
						}
					} catch { /* EventSource unavailable */ }
					return () => source?.close()
				}, [])

				const pushRecent = useCallback((entry) => {
					setRecents((prev) => {
						const next = [entry, ...prev.filter((e) => e.path !== entry.path)].slice(0, 16)
						writeStore(LS.recent, next)
						return next
					})
				}, [])

				const rememberChat = useCallback((path, messages) => {
					try {
						const all = readStore(LS.chats, {})
						all[path] = messages.slice(-40)
						writeStore(LS.chats, all)
					} catch { /* quota */ }
				}, [])

				const openPath = useCallback(async (path, options = {}) => {
					if (dirty && !window.confirm(t.unsavedConfirm)) return
					if (!path) return
					setStatus('loading')
					setError(null)
					setSelBar(null)
					setRegionMode(false)
					setEditMode(false)
					setDirty(false)
					setPdfProgress(null)
					try {
						const meta = await api.meta(path)
						let payload = { kind: meta.kind }
						if (meta.kind !== 'pdf' && meta.kind !== 'image' && meta.kind !== 'unsupported') {
							payload = await api.render(path)
						}
						const next = { ...meta, ...payload }
						setDoc(next)
						setStatus('ready')
						setZoomPdf({ mode: 'fit', value: 1 })
						setImgZoom(1)
						setPage(0)
						const chat = readStore(LS.chats, {})[path]
						setMsgs(Array.isArray(chat) ? chat.map((m) => ({ ...m, streaming: false })) : [])
						const savedQuotes = readStore(LS.quotes, {})[path]
						setQuotes(Array.isArray(savedQuotes) ? savedQuotes : [])
						const savedHighlights = readStore(LS.highlights, {})[path]
						setHighlights(Array.isArray(savedHighlights) ? savedHighlights : [])
						writeStore(LS.last, { path, at: Date.now() })
						pushRecent({ path, name: meta.name, kind: meta.kind, at: Date.now() })
						api.active({
							path, name: meta.name, kind: meta.kind,
							headings: payload.headings || [],
							excerpt: (payload.text || (payload.html ? String(payload.html).replace(/<[^>]+>/gu, ' ').slice(0, 1200) : '')).slice(0, 1500),
						}).catch(() => {})
						if (typeof payload.text === 'string') {
							setBaseText(payload.text)
							setEditText(payload.text)
						} else {
							setBaseText('')
							setEditText('')
						}
						pdfTextRef.current = ''
						// Return the reader to where the user left it (panels remount when
						// the user visits another conversation and comes back).
						const offset = readStore(LS.scroll, {})[path] || 0
						const restore = () => { const host = contentRef.current; if (host && offset) host.scrollTop = offset }
						window.requestAnimationFrame(restore)
						window.setTimeout(restore, 260)
					} catch (e) {
						setStatus('error')
						setError(String(e?.message ?? e))
					}
				}, [dirty, pushRecent, t])

				// exposed for the sidebar entry / shortcut / agent handoff
				useEffect(() => {
					actions.open = (path) => openPath(path)
					actions.current = () => docRef.current
					return () => { actions.open = null }
				}, [openPath])

				// The panel unmounts when the user visits another conversation, so the
				// last document is restored from storage when they come back.
				const restored = useRef(false)
				useEffect(() => {
					if (restored.current) return
					restored.current = true
					const last = readStore(LS.last, null)
					if (last?.path) openPath(last.path, { restore: true }).catch(() => {})
				}, [openPath])

				const forgetFile = useCallback(async (path) => {
					try { api.saveNotes(path, [], true) } catch { /* storage cleanup is best effort */ }
					try {
						await api.forget(path)
					} catch (error) {
						notify(String(error?.message ?? error))
						return
					}
					setRecents((prev) => {
						const next = prev.filter((item) => item.path !== path)
						writeStore(LS.recent, next)
						return next
					})
					try {
						const all = readStore(LS.highlights, {})
						delete all[path]
						writeStore(LS.highlights, all)
					} catch { /* quota */ }
					notify(t.removed)
					if (docRef.current?.path === path) {
						setDoc(null)
						setMsgs([])
						setQuotes([])
						setStatus('idle')
						removeStore(LS.last)
					}
				}, [notify, t])

				const closeDoc = useCallback(() => {
					if (dirty && !window.confirm(t.unsavedConfirm)) return
					setDoc(null)
					setMsgs([])
					setQuotes([])
					setStatus('idle')
					setEditMode(false)
					removeStore(LS.last)
				}, [dirty, t])

				// -------------------------------------------------- selection bar
				const onMouseUp = useCallback(() => {
					if (regionMode || editMode) return
					const sel = window.getSelection()
					const text = sel && sel.toString().trim()
					if (!sel || !text || sel.isCollapsed) {
						setSelBar(null)
						return
					}
					const root = contentRef.current
					if (!root || !root.contains(sel.anchorNode)) {
						setSelBar(null)
						return
					}
					const range = sel.getRangeAt(0)
					const rect = range.getBoundingClientRect()
					if (!rect || (!rect.width && !rect.height)) {
						setSelBar(null)
						return
					}
					const pageEl = sel.anchorNode?.parentElement?.closest?.('.lens-pdf-page')
					const selPage = Number(pageEl?.getAttribute('data-page')) || 0
					setSelBar({ text: text.slice(0, 8000), x: rect.left + rect.width / 2, y: rect.top, page: selPage })
				}, [regionMode, editMode])

				useEffect(() => {
					const onDown = (event) => {
						if (event.target?.closest?.('.lens-selbar')) return
						setSelBar(null)
					}
					document.addEventListener('mousedown', onDown)
					return () => document.removeEventListener('mousedown', onDown)
				}, [])

				// ------------------------------------------------------- AI calls
				const docContext = useCallback(() => {
					const current = docRef.current
					if (!current) return ''
					const parts = [`文件名：${current.name}`, `类型：${current.kind}`, `路径：${current.path}`]
					if (page) parts.push(`用户当前在第 ${page} 页/段`)
					if (current.headings?.length) parts.push(`大纲：\n${current.headings.slice(0, 20).map((x) => `${'·'} ${x.text}`).join('\n')}`)
					const body = current.text || (current.html ? String(current.html).replace(/<(script|style)\b[\s\S]*?<\/\1>/giu, ' ').replace(/<[^>]+>/gu, ' ').replace(/\s+/gu, ' ') : '')
					if (body) parts.push(`正文（节选）：\n${body.slice(0, 12000)}${body.length > 12000 ? `\n${t.elided}` : ''}`)
					return parts.join('\n')
				}, [t])

				const appendMessage = useCallback((message) => {
					setMsgs((prev) => {
						/* resuming a job after a remount must not duplicate messages already restored from storage */
						if (message?.id && prev.some((m) => m.id === message.id)) return prev
						const next = [...prev, message]
						if (docRef.current) rememberChat(docRef.current.path, next.filter((m) => !m.streaming))
						return next
					})
				}, [rememberChat])

				const patchMessage = useCallback((id, patch) => {
					setMsgs((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)))
				}, [])

				const defaultLabel = (mode) => ({
					translate: '翻译这段话为中文',
					explain: '解释这段话',
					summarize: '总结这段内容',
					region: '分析框选区域',
					edit: '按指令改写',
					chat: '提问',
				}[mode] || '提问')

				const runAI = useCallback(async ({ mode, text, instruction, image, snippet, displayText, quotesOverride, attachmentsSent }) => {
					if (busy) return
					const current = docRef.current
					const shownQuotes = quotesOverride
						|| (mode === 'chat' && quotes.length ? quotes.slice(0, 6).map((item) => ({ text: item.text, page: item.page })) : null)
					const userMsg = {
						id: `u${Date.now()}`,
						role: 'user',
						mode,
						text: displayText || (mode === 'chat' ? text : defaultLabel(mode)),
						snippet: snippet !== undefined ? snippet : (mode === 'chat' ? '' : String(text || '').slice(0, 220)),
						image: image || undefined,
						images: (attachmentsSent || attached).map((item) => item.thumb || item.image).filter(Boolean),
						quotes: shownQuotes || undefined,
						userNotes: highlights.length
							? highlights.map((item) => ({ text: item.text, page: item.page || 0, name: item.name || '', at: item.at || 0 }))
							: undefined,
						files: (attachmentsSent || attached).filter((item) => !item.image).map((item) => item.name),
					}
					const aiId = `a${Date.now()}`
					appendMessage(userMsg)
					const useWeb = (mode === 'chat' || mode === 'explain') && settings.web !== false
					appendMessage({ id: aiId, role: 'assistant', mode, text: '', streaming: true, stage: useWeb ? 'searching' : '' })
					setBusy(true)
					setSettings((state) => ({ ...state, aiOpen: true }))
					if (mode === 'chat') setQuotes([])
					const docNow = docRef.current
					const headings = Array.isArray(docNow?.headings) ? docNow.headings.slice(0, 60) : []
					const toc = headings.map((item) => `${'  '.repeat(Math.max(0, (item.level || 1) - 1))}${item.text}${item.page ? `（P${item.page}）` : ''}`).join('\n')
					const opening = String(pdfTextRef.current || docNow?.text || '').replace(/\s+/gu, ' ').slice(0, 1500)
					const docContext = [
						current?.name ? `文档：${current.name}` : '',
						toc ? `目录：\n${toc}` : '',
						opening ? `开头内容：${opening}` : '',
					].filter(Boolean).join('\n')
					const history = (msgs || [])
						.filter((m) => m && m.text && !m.streaming)
						.slice(-6)
						.map((m) => ({ role: m.role, text: String(m.text).slice(0, 900) }))
					// Find the pages that actually answer the question instead of
					// shipping whatever page is on screen. Sending the current page
					// unconditionally made the model analyse unrelated screenshots on
					// every question (it answered a definition question by describing
					// a penalty table two pages away).
					const wantsCurrentVisual = /这张(图|表|页)|这个图|这幅图|图中|如上图|上图|下图/iu.test(String(text || ''))
					const located = (docNow && (docNow.kind === 'pdf' || docNow.kind === 'office'))
						? (wantsCurrentVisual && page
							? { pages: [Number(page)].filter((n) => n > 0), best: { page: Number(page), score: 999, chars: 0 } }
							: locatePages(String(pdfTextRef.current || '').split('\n\n'), [text, shownQuotes ? shownQuotes.map((q) => q.text).join(' ') : '', snippet || ''].join(' ')))
						: null
					let pageShots
					if (located?.pages?.length && pdfApiRef.current?.renderPage) {
						const shots = []
						for (const number of located.pages) {
							try {
								const shot = await pdfApiRef.current.renderPage(number, 1100)
								if (shot) shots.push(shot)
							} catch { /* page render is best effort */ }
						}
						if (shots.length) pageShots = shots
					}
					const focusedPage = located?.best?.page || page
					const pageText = (() => {
						if (!docNow || docNow.kind !== 'pdf') return ''
						const pages = String(pdfTextRef.current || '').split('\n\n')
						const index = Number(focusedPage) - 1
						return index >= 0 && index < pages.length ? pages[index].slice(0, 4000) : ''
					})()
					const payload = {
						mode,
						context: docContext || undefined,
						history: history.length ? history : undefined,
						pageText: pageText || undefined,
						text: text || '',
						instruction,
						image,
						lang: settings.lang,
						provider: settings.provider || undefined,
						model: settings.model || undefined,
						effort: settings.effort || undefined,
						title: current?.name,
						kind: current?.kind,
						path: current?.path,
						page: focusedPage,
						quotes: shownQuotes || undefined,
						attachments: (attachmentsSent || attached).filter((item) => item.path).map((item) => item.path),
						images: (attachmentsSent || attached).map((item) => item.image).filter(Boolean),
						pageShots,
						web: useWeb || undefined,
					}
					try {
						const jobId = await startAI(payload)
						activeJobRef.current = jobId
						aiIdRef.current = aiId
						setActiveJob(jobId)
						if (current?.path) {
							try {
								const pending = readStore(LS.pending, {})
								pending[current.path] = { jobId, userMsg, aiId }
								writeStore(LS.pending, pending)
							} catch { /* quota */ }
						}
					} catch (e) {
						activeJobRef.current = null
						setBusy(false)
						patchMessage(aiId, { error: String(e?.message ?? e), streaming: false })
					}
				}, [busy, settings, docContext, appendMessage, patchMessage, page, quotes, attached, msgs])

				// After a remount (user visited another conversation), pick the running answer back up.
				const resumeJob = useCallback(async (path) => {
					if (!path) return
					let job = null
					try {
						const data = await api.jobByPath(path)
						job = data?.job || null
					} catch { /* no job */ }
					let pending = null
					try { pending = readStore(LS.pending, {})?.[path] || null } catch { /* ignore */ }
					if (job?.status === 'running') {
						const aiId = `a${Date.now()}`
						activeJobRef.current = job.id
						aiIdRef.current = aiId
						setActiveJob(job.id)
						setBusy(true)
						if (pending?.userMsg) appendMessage(pending.userMsg)
						appendMessage({ id: aiId, role: 'assistant', mode: job.mode, text: job.text || '', streaming: true, sources: job.sources || [], queries: job.queries || [] })
					} else if (job?.status === 'done' && pending?.jobId === job.id) {
						if (pending?.userMsg) appendMessage(pending.userMsg)
						appendMessage({ id: `a${Date.now()}`, role: 'assistant', mode: job.mode, text: job.text || '', streaming: false, sources: job.sources || [], queries: job.queries || [], stage: '' })
						try { const map = readStore(LS.pending, {}); delete map[path]; writeStore(LS.pending, map) } catch { /* quota */ }
					}
				}, [appendMessage])

				const resumedPath = useRef('')
				useEffect(() => {
					const path = doc?.path
					if (!path || status !== 'ready' || resumedPath.current === path) return
					resumedPath.current = path
					resumeJob(path)
				}, [doc?.path, status, resumeJob])

				const stop = () => {
					activeJobRef.current = null
					setActiveJob(null)
					setBusy(false)
					if (aiIdRef.current) patchMessage(aiIdRef.current, { streaming: false })
				}

				const sendChat = () => {
					const value = aiDraft.trim()
					if (!value && !attached.length) return
					const text = value || (attached.some((item) => item.paste) ? t.pastedAsk : attached.some((item) => item.image) ? t.regionAsk : '请阅读我附上的文件，并说明它的主要内容与值得注意的地方。')
					setAiDraft('')
					const files = attached
					setAttached([])
					runAI({ mode: 'chat', text, displayText: value || text, quotesOverride: quotes.length ? quotes.slice(0, 6).map((item) => ({ text: item.text, page: item.page })) : undefined, attachmentsSent: files })
				}

				const copyText = async (text) => {
					try {
						await navigator.clipboard.writeText(text)
						notify(t.copied)
						return
					} catch { /* fall through to the legacy path */ }
					try {
						const area = document.createElement('textarea')
						area.value = text
						area.setAttribute('readonly', '')
						area.style.position = 'fixed'
						area.style.opacity = '0'
						document.body.appendChild(area)
						area.select()
						const ok = document.execCommand('copy')
						document.body.removeChild(area)
						notify(ok ? t.copied : t.copy + ' ✕')
					} catch {
						notify(t.copy + ' ✕')
					}
				}

				/** Quotes stay inside the reader: they become context chips above the AI composer. */
				const quoteText = (text, pageOverride) => {
					const value = String(text || '').trim().slice(0, 4000)
					if (!value) return
					if (garbledNoteText(value)) { notify(t.notesGarbled); return }
					const current = docRef.current
					const item = { id: `q${Date.now()}`, text: value, page: pageOverride || page || 0, name: current?.name || '' }
					setQuotes((prev) => {
						const next = [...prev.filter((q) => q.text !== value), item].slice(-8)
						try {
							const all = readStore(LS.quotes, {})
							if (current?.path) { all[current.path] = next; writeStore(LS.quotes, all) }
						} catch { /* quota */ }
						return next
					})
					setSettings((s) => ({ ...s, aiOpen: true }))
					setSelBar(null)
					notify(`${t.quote} ✓ 已在右侧 AI 栏`)
				}

				const removeQuote = (id) => {
					setQuotes((prev) => {
						const next = prev.filter((item) => item.id !== id)
						const current = docRef.current
						if (current?.path) {
							try { const all = readStore(LS.quotes, {}); all[current.path] = next; writeStore(LS.quotes, all) } catch { /* quota */ }
						}
						return next
					})
				}

				/** Highlights are notes tied to the document, never written back to the file. */
				const persistHighlights = (path, list) => {
					if (!path) return
					const clean = (Array.isArray(list) ? list : []).slice(0, 300)
					try { const all = readStore(LS.highlights, {}); all[path] = clean; writeStore(LS.highlights, all) } catch { /* quota */ }
					// Save explicitly on every mutation. A state-driven effect used to
					// save here as well, and after a panel remount it could fire once
					// with the empty pre-hydration array — wiping the host copy.
					if (notesSaveTimer.current) window.clearTimeout(notesSaveTimer.current)
					notesSaveTimer.current = window.setTimeout(() => {
						api.saveNotes(path, clean, clean.length === 0).catch(() => {})
					}, 250)
				}

				// Reload notes whenever the document changes. The panel unmounts when
				// the user visits another conversation, so in-memory state alone is not
				// enough — and the save effect must not run before this hydration, or
				// the empty initial array would overwrite the stored notes.
				const hydratedPathRef = useRef(null)
				const notesSaveTimer = useRef(null)
				useEffect(() => {
					const path = doc?.path
					if (!path) { hydratedPathRef.current = null; return }
					let alive = true
					let localRaw = []
					try { localRaw = readStore(LS.highlights, {})[path] || [] } catch { localRaw = [] }
					const droppedIds = new Set()
					const dropIfGarbled = (item) => {
						if (!garbledNoteText(item?.text)) return true
						droppedIds.add(item?.id || `${item?.page || 0}:${String(item?.text || '').slice(0, 40)}`)
						return false
					}
					const local = (Array.isArray(localRaw) ? localRaw : []).filter(dropIfGarbled)
					// Show the cached copy immediately, then reconcile with the host
					// copy (which survives panel unmounts and browser cache eviction).
					hydratedPathRef.current = null
					setHighlights(local)
					api.notes(path).then((data) => {
						if (!alive) return
						const serverRaw = Array.isArray(data?.notes) ? data.notes : []
						const server = serverRaw.filter(dropIfGarbled)
						// Union, not "server wins": after a panel remount the browser
						// copy may be newer than the host copy (or vice versa). Keep
						// every note from either side so a single bad save can never
						// erase what the user highlighted.
						const byId = new Map()
						for (const item of [...server, ...local]) {
							if (item && item.id && !byId.has(item.id)) byId.set(item.id, item)
						}
						const merged = [...byId.values()].sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 300)
						hydratedPathRef.current = path
						setHighlights(merged)
						const dropped = droppedIds.size
						if (dropped) {
							try { const all = readStore(LS.highlights, {}); all[path] = merged; writeStore(LS.highlights, all) } catch { /* quota */ }
							notify(t.notesCleanup.replace('{n}', String(dropped)))
						}
						if (merged.length !== serverRaw.length || dropped) {
							api.saveNotes(path, merged, merged.length === 0).catch(() => {})
						}
					}).catch(() => {
						if (!alive) return
						hydratedPathRef.current = path
					})
					return () => { alive = false }
				}, [doc?.path])



				const noteTime = (at) => {
					try {
						const date = new Date(at || Date.now())
						return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
					} catch { return '' }
				}

				const notesReady = () => {
					const path = docRef.current?.path
					return Boolean(path) && hydratedPathRef.current === path
				}

				const addHighlight = (text, pageOverride) => {
					const value = String(text || '').trim().slice(0, 4000)
					if (!value) return
					if (garbledNoteText(value)) { notify(t.notesGarbled); return }
					if (!notesReady()) { notify(t.notesLoading); return }
					const current = docRef.current
					const item = { id: `h${Date.now()}`, text: value, page: pageOverride || page || 0, name: current?.name || '', at: Date.now() }
					undoRef.current = [...undoRef.current, { path: current?.path, id: item.id }].slice(-100)
					setHighlights((prev) => {
						const next = [item, ...prev].slice(0, 300)
						persistHighlights(current?.path, next)
						return next
					})
					setSelBar(null)
					notify(`${t.highlight} ✓ ${t.notes}`)
				}

				// Only highlights are undoable; nothing else in the reader registers here.
				const undoHighlight = () => {
					const current = docRef.current
					if (!current?.path) return
					if (!notesReady()) { notify(t.notesLoading); return }
					const stack = undoRef.current
					let index = stack.length - 1
					while (index >= 0 && stack[index].path !== current.path) index -= 1
					if (index < 0) { notify(t.nothingToUndo); return }
					const [entry] = stack.splice(index, 1)
					undoRef.current = stack
					setHighlights((prev) => {
						const next = prev.filter((item) => item.id !== entry.id)
						persistHighlights(current.path, next)
						return next
					})
					setSelBar(null)
					notify(t.undoHighlight)
				}

				const removeHighlight = (id) => {
					const current = docRef.current
					if (!notesReady()) { notify(t.notesLoading); return }
					setHighlights((prev) => {
						const next = prev.filter((item) => item.id !== id)
						persistHighlights(current?.path, next)
						return next
					})
				}

				const jumpToHighlight = (item) => {
					const host = contentRef.current
					if (!host) return
					if (isPdf) {
						const target = host.querySelector(`.lens-pdf-page[data-page="${item.page || 1}"]`)
						target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
						return
					}
					const root = host.querySelector('.lens-prose') || host.querySelector('.lens-textdoc')
					if (!root) return
					const mark = markTextOnce(root, item.text)
					mark?.scrollIntoView({ behavior: 'smooth', block: 'center' })
				}

				// Repaint highlight marks after every render / zoom / page change.
				useEffect(() => {
					const host = contentRef.current
					if (!host) return
					const paint = () => {
						if (!contentRef.current) return
						paintHighlights(contentRef.current, highlights.slice(0, 200))
					}
					paint()
					const timers = [120, 420, 1200, 2400].map((delay) => window.setTimeout(paint, delay))
					window.addEventListener('lens-reader:ocr', paint)
					return () => {
						timers.forEach((id) => window.clearTimeout(id))
						window.removeEventListener('lens-reader:ocr', paint)
					}
				}, [highlights, doc?.path, doc?.html, pdfScale, pdfProgress?.done, page, status])

				const attachFiles = async (fileList) => {
					for (const file of Array.from(fileList || [])) {
						try {
							const res = await fetch(`${ROUTE}/upload?name=${encodeURIComponent(file.name)}`, { method: 'POST', body: file })
							const body = await res.json()
							if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`)
							setAttached((prev) => [...prev.filter((item) => item.path !== body.path), { path: body.path, name: file.name }].slice(0, 6))
							notify(`${t.attached}: ${file.name}`)
						} catch (e) {
							notify(String(e?.message ?? e))
						}
					}
				}

				// Chat follows the newest answer; the document keeps the user's own scroll position.
				useEffect(() => {
					const box = msgsBoxRef.current
					if (!box) return
					box.scrollTop = box.scrollHeight
				}, [msgs, busy])

				// Trackpad pinch (ctrl+wheel) zooms the document like WPS does.
				useEffect(() => {
					const host = contentRef.current
					if (!host || typeof host.addEventListener !== 'function') return undefined
					const onWheel = (event) => {
						if (!event.ctrlKey) return
						event.preventDefault()
						zoomBy(event.deltaY < 0 ? 1 : -1)
					}
					host.addEventListener('wheel', onWheel, { passive: false })
					return () => host.removeEventListener('wheel', onWheel)
				}, [doc?.path, status, doc?.kind, zoomPdf, imgZoom, settings.fontSize])

				// --------------------------------------------------------- saving
				const saveFile = useCallback(async () => {
					const current = docRef.current
					if (!current || !current.editable) return
					setStatus('saving')
					try {
						const result = await api.save({ path: current.path, content: editText, baseContent: baseText })
						setBaseText(editText)
						setDirty(false)
						notify(t.saved)
						setStatus('ready')
						if (current.kind === 'markdown') {
							const rendered = await api.render(current.path).catch(() => null)
							if (rendered) setDoc((d) => ({ ...d, ...rendered }))
						}
						return result
					} catch (e) {
						notify(`${t.saveFailed}：${String(e?.message ?? e)}`)
						setStatus('ready')
					}
				}, [editText, baseText, t])

				useEffect(() => {
					const onKey = (event) => {
						const mod = event.metaKey || event.ctrlKey
						if (mod && event.key.toLowerCase() === 's' && docRef.current?.editable) {
							event.preventDefault()
							if (editMode) saveFile()
						}
						const target = event.target
						const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
						const modKey = (event.ctrlKey || event.metaKey) && !event.altKey
						if (modKey && event.key.toLowerCase() === 'z' && !editMode && !typing && docRef.current) {
							event.preventDefault()
							undoHighlight()
						}
						if (modKey && event.key.toLowerCase() === 'c' && !editMode && !typing) {
							const selection = window.getSelection?.()
							const text = selection && !selection.isCollapsed ? selection.toString().trim() : ''
							const host = contentRef.current
							if (text && host && selection.anchorNode && host.contains(selection.anchorNode)) {
								event.preventDefault()
								copyText(text)
							}
						}
						if (event.key === 'Escape') {
							setSelBar(null)
							setShowOpen(false)
							setShowSettings(false)
							if (regionMode) setRegionMode(false)
						}
					}
					window.addEventListener('keydown', onKey)
					return () => window.removeEventListener('keydown', onKey)
				}, [editMode, saveFile, regionMode, undoHighlight, copyText])

				// ------------------------------------------------------ region UI
				// The overlay lives on `.lens-main` (not inside the scrolling canvas) so it
				// stays under the pointer no matter how far the document is scrolled.
				const regionStart = useRef(null)
				const mainPoint = (event) => {
					const box = mainRef.current?.getBoundingClientRect()
					return box ? { x: event.clientX - box.left, y: event.clientY - box.top, box } : null
				}
				const onRegionDown = (event) => {
					if (!regionMode) return
					event.preventDefault()
					const point = mainPoint(event)
					if (!point) return
					regionStart.current = { x: point.x, y: point.y }
					setRegionRect({ left: point.x, top: point.y, width: 0, height: 0 })
				}
				const onRegionMove = (event) => {
					if (!regionMode || !regionStart.current) return
					const point = mainPoint(event)
					if (!point) return
					const start = regionStart.current
					setRegionRect({
						left: Math.min(start.x, point.x), top: Math.min(start.y, point.y),
						width: Math.abs(point.x - start.x), height: Math.abs(point.y - start.y),
					})
				}
				/** Shrink a capture for the chat bubble / history; the original still goes to the model. */
				const makeThumb = (dataUrl, max = 460) => new Promise((resolve) => {
					try {
						const img = new Image()
						img.onload = () => {
							try {
								const scale = Math.min(1, max / Math.max(img.width, 1))
								const canvas = document.createElement('canvas')
								canvas.width = Math.max(1, Math.round(img.width * scale))
								canvas.height = Math.max(1, Math.round(img.height * scale))
								canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
								resolve(canvas.toDataURL('image/png'))
							} catch { resolve(dataUrl) }
						}
						img.onerror = () => resolve(dataUrl)
						img.src = dataUrl
					} catch { resolve(dataUrl) }
				})

				const onRegionUp = async () => {
					if (!regionMode || !regionStart.current) return
					const host = contentRef.current
					const rect = regionRect
					regionStart.current = null
					setRegionMode(false)
					if (!host || !rect || rect.width < 10 || rect.height < 10) {
						setRegionRect(null)
						return notify(t.regionEmpty)
					}
					const box = mainRef.current.getBoundingClientRect()
					const viewportRect = {
						left: rect.left + box.left,
						top: rect.top + box.top,
						right: rect.left + box.left + rect.width,
						bottom: rect.top + box.top + rect.height,
					}
					const image = captureRegion(host, viewportRect)
					setRegionRect(null)
					// Text fallback inside the region (useful for text-only models).
					let text = ''
					const sel = window.getSelection()
					if (sel && !sel.isCollapsed) {
						const range = sel.getRangeAt(0)
						if (host.contains(range.commonAncestorContainer)) text = sel.toString()
					}
					if (!text) {
						const layers = host.querySelectorAll('.lens-text-layer span, .lens-prose p, .lens-prose li, .lens-textdoc')
						const picked = []
						layers.forEach((el) => {
							if (el.children.length && !el.classList.contains('lens-textdoc')) return
							const r = el.getBoundingClientRect()
							if (r.right < viewportRect.left || r.left > viewportRect.right || r.bottom < viewportRect.top || r.top > viewportRect.bottom) return
							const value = el.textContent?.trim()
							if (value) picked.push(value)
						})
						text = picked.join(' ').slice(0, 6000)
					}
					if (!image && !text) return notify(t.regionEmpty)
					if (image) {
						const thumb = await makeThumb(image)
						const count = attachedRef.current.filter((item) => item.image).length + 1
						setAttached((prev) => [...prev, { id: `sel${Date.now()}${prev.length}`, name: `${t.regionName} ${count}`, image, thumb }])
						notify(`${t.regionQueued} · ${t.regionName} ${count}`)
					} else {
						setAttached((prev) => [...prev, { id: `sel${Date.now()}`, name: t.regionName, text }])
						notify(t.regionQueued)
					}
					setSettings((state) => ({ ...state, aiOpen: true }))
				}

				// Remember the reading position and the page the user is on.
				const scrollTimer = useRef(null)
				let lastPageScan = 0
				const onCanvasScroll = () => {
					const host = contentRef.current
					if (!host) return
					// Scanning every page's rect on each scroll event laid out hundreds of
					// nodes per frame; 150ms is plenty for a page indicator.
					const now = Date.now()
					if (isPdf && now - lastPageScan > 150) {
						lastPageScan = now
						const mid = host.getBoundingClientRect().top + host.clientHeight / 2
						let best = 0
						let bestDist = Infinity
						host.querySelectorAll('.lens-pdf-page').forEach((el) => {
							const r = el.getBoundingClientRect()
							const dist = Math.abs((r.top + r.bottom) / 2 - mid)
							if (dist < bestDist) { bestDist = dist; best = Number(el.dataset.page) || 0 }
						})
						if (best) setPage((prev) => (prev === best ? prev : best))
					}
					if (scrollTimer.current) window.clearTimeout(scrollTimer.current)
					scrollTimer.current = window.setTimeout(() => {
						const current = docRef.current
						if (!current) return
						try {
							const all = readStore(LS.scroll, {})
							all[current.path] = host.scrollTop
							writeStore(LS.scroll, all)
						} catch { /* quota */ }
					}, 240)
				}

				// --------------------------------------------------- rail resizing
				const onRailDown = (event) => {
					event.preventDefault()
					const startX = event.clientX
					const startWidth = settings.railWidth || 392
					const move = (ev) => {
						const width = Math.min(760, Math.max(300, startWidth + (startX - ev.clientX)))
						setSettings((state) => ({ ...state, railWidth: Math.round(width) }))
					}
					const up = () => {
						window.removeEventListener('mousemove', move)
						window.removeEventListener('mouseup', up)
						document.body.style.cursor = ''
						document.body.style.userSelect = ''
					}
					document.body.style.cursor = 'col-resize'
					document.body.style.userSelect = 'none'
					window.addEventListener('mousemove', move)
					window.addEventListener('mouseup', up)
				}

				// -------------------------------------------------------- toolbar
				const kind = doc?.kind
				const isPdf = kind === 'pdf'
				const canEdit = Boolean(doc?.editable)
				const title = doc?.name || t.title

				const isImage = kind === 'image'
				const zoomBy = (dir) => {
					if (isPdf) {
						setZoomPdf((z) => {
							const base = z.mode === 'fit' ? pdfScale || 1 : z.value
							return { mode: 'manual', value: Math.min(3, Math.max(0.35, Math.round((base + dir * 0.15) * 100) / 100)) }
						})
					} else if (isImage) {
						setImgZoom((z) => Math.min(4, Math.max(0.3, Math.round((z + dir * 0.15) * 100) / 100)))
					} else {
						setSettings((state) => ({ ...state, fontSize: Math.min(26, Math.max(11, state.fontSize + dir)) }))
					}
				}
				const resetZoom = () => {
					if (isPdf) setZoomPdf({ mode: 'fit', value: 1 })
					else if (isImage) setImgZoom(1)
					else setSettings((state) => ({ ...state, fontSize: 16 }))
				}
				const zoomLabel = isPdf
					? `${Math.round(((zoomPdf.mode === 'fit' ? pdfScale : zoomPdf.value) || 1) * 100)}%`
					: isImage ? `${Math.round(imgZoom * 100)}%` : `${settings.fontSize}px`

				const modelInfo = (models.providers || [])
					.filter((p) => p.id === settings.provider)
					.flatMap((p) => p.models || [])
					.find((m) => m.id === settings.model)
				const effortList = modelInfo?.efforts || []

				const toolbar = h('div', { className: 'lens-tools' },
					h('button', { type: 'button', className: 'lens-btn', title: t.openFile, onClick: () => setShowOpen(true) }, Icons.folder(), h('span', { className: 'lens-btn-label' }, t.open)),
					h('button', { type: 'button', className: 'lens-btn', title: t.files, onClick: () => setDrawer(drawer === 'files' ? null : 'files') }, Icons.file(), h('span', { className: 'lens-btn-label' }, t.files)),
					doc ? h('button', { type: 'button', className: 'lens-btn', title: t.notes, onClick: () => setDrawer(drawer === 'notes' ? null : 'notes') }, Icons.list(), h('span', { className: 'lens-btn-label' }, t.notes)) : null,
					doc && doc.headings?.length ? h('button', { type: 'button', className: 'lens-btn', 'data-on': showOutline ? '1' : '0', title: t.outline, onClick: () => setShowOutline((v) => !v) }, Icons.list()) : null,
					doc && kind !== 'html' ? h('button', { type: 'button', className: 'lens-btn', title: t.zoomOut, onClick: () => zoomBy(-1) }, Icons.zoomOut()) : null,
					doc && kind !== 'html' ? h('button', { type: 'button', className: 'lens-btn lens-zoom-label', title: isPdf && zoomPdf.mode === 'fit' ? t.zoomReset : t.zoomReset, onClick: resetZoom }, zoomLabel) : null,
					doc && kind !== 'html' ? h('button', { type: 'button', className: 'lens-btn', title: t.zoomIn, onClick: () => zoomBy(1) }, Icons.zoomIn()) : null,
					h('span', { className: 'lens-divider' }),
					doc ? h('button', { type: 'button', className: 'lens-btn', 'data-on': regionMode ? '1' : '0', title: t.region, onClick: () => { setRegionMode((v) => !v); setSelBar(null) } }, Icons.region(), h('span', { className: 'lens-btn-label' }, t.region)) : null,
					canEdit ? h('button', { type: 'button', className: 'lens-btn', 'data-on': editMode ? '1' : '0', title: editMode ? t.exitEdit : t.edit, onClick: () => {
						if (editMode) {
							if (dirty && !window.confirm(t.unsavedConfirm)) return
							setEditMode(false)
							setDirty(false)
							setEditText(baseText)
						} else {
							setEditMode(true)
							setEditText(doc.kind === 'text' ? (doc.text ?? baseText) : baseText)
							setBaseText(doc.kind === 'text' ? (doc.text ?? baseText) : baseText)
						}
					} }, Icons.edit(), h('span', { className: 'lens-btn-label' }, editMode ? t.exitEdit : t.edit)) : null,
					h('button', { type: 'button', className: 'lens-btn', 'data-on': settings.aiOpen ? '1' : '0', title: t.ai, onClick: () => setSettings((s) => ({ ...s, aiOpen: !s.aiOpen })) }, Icons.ai(), h('span', { className: 'lens-btn-label' }, t.ai)),
					h('button', { type: 'button', className: 'lens-btn', title: t.settings, onClick: () => setShowSettings((v) => !v) }, Icons.gear()),
				)

				// ------------------------------------------------------ content view
				let content = null
				if (status === 'loading') content = h('div', { className: 'lens-mid' }, h('div', { className: 'lens-spinner' }), t.loading)
				else if (status === 'error') content = h('div', { className: 'lens-mid' },
					h('div', { className: 'lens-errorbox' },
						h('div', { style: { fontSize: 14, fontWeight: 600 } }, t.error),
						h('div', { style: { color: 'var(--lens-fg3)', fontSize: 12.5, lineHeight: 1.6, wordBreak: 'break-word' } }, error),
						h('button', { type: 'button', className: 'lens-primary', onClick: () => doc?.path ? openPath(doc.path) : setStatus('idle') }, t.retry),
					))
				else if (doc && editMode) {
					content = h('textarea', {
						className: 'lens-editor',
						value: editText,
						spellCheck: false,
						onChange: (event) => { setEditText(event.target.value); setDirty(event.target.value !== baseText) },
					})
				} else if (doc) {
					if (isPdf) {
						content = h('div', { style: { padding: '20px 12px 40px' } },
							h(PdfView, {
								path: doc.path, src: doc.pdf ? api.fileUrl(doc.pdf) : undefined, zoom: zoomPdf, containerRef: contentRef, onScale: setPdfScale,
								onApi: (value) => { pdfApiRef.current = value },
								onProgress: (p) => setPdfProgress(p),
								onText: (text, pages) => {
									pdfTextRef.current = text
									api.textcache({ path: doc.path, text, pages, mtime: doc.mtime }).catch(() => {})
									api.active({ path: doc.path, name: doc.name, kind: 'pdf', headings: [], excerpt: text.slice(0, 1500) }).catch(() => {})
								},
							}))
					} else if (kind === 'image') {
						content = h('div', { className: 'lens-img-stage' },
							h('img', { src: api.fileUrl(doc.path), alt: doc.name, style: { width: imgZoom === 1 ? 'auto' : `${Math.round(imgZoom * 100)}%`, maxWidth: imgZoom <= 1 ? '100%' : 'none' } }))
					} else if (kind === 'html') {
						content = h('iframe', {
							className: 'lens-iframe',
							title: doc.name,
							sandbox: '',
							srcDoc: doc.html || `<pre>${String(doc.text || '').replace(/[<>&]/gu, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c])}</pre>`,
						})
					} else if (kind === 'text') {
						const raw = String(doc.text ?? '')
						const shown = raw.length > 400000 ? `${raw.slice(0, 400000)}\n\n… ${t.elided}` : raw
						content = h('div', { className: 'lens-textdoc' }, shown)
					} else {
						const html = doc.html || ''
						const safe = sanitize(html)
						content = h('div', { className: 'lens-prose', dangerouslySetInnerHTML: { __html: safe } })
					}
				}

				const canvasClass = 'lens-canvas'
				const pad = !doc ? '1' : isPdf ? 'pdf' : kind === 'image' ? '0' : '1'

				return h('div', {
					className: 'lens-root',
					ref: rootRef,
					style: {
						'--lens-reading-size': `${settings.fontSize || 16}px`,
						'--lens-reading-lh': String(settings.lineHeight || 1.85),
						'--lens-mono-size': `${Math.max(11, (settings.fontSize || 16) - 3)}px`,
					},
				},
					h('div', { className: 'lens-header', style: leadingPad ? { paddingLeft: `${leadingPad}px` } : undefined },
						doc ? h('button', { type: 'button', className: 'lens-btn', title: t.back, onClick: closeDoc }, Icons.back()) : null,
						h('div', { className: 'lens-brand' }, Icons.logo(22)),
						h('div', { className: 'lens-doc' },
							h('div', { className: 'lens-doc-name' }, doc ? `${title}${dirty ? ' ·' : ''}` : t.title),
							h('div', {
								className: 'lens-doc-path',
								title: doc?.path || '',
								onClick: () => doc?.path && copyText(doc.path),
							}, doc?.path || t.dropHint),
						),
						toolbar,
					),
					h('div', { className: 'lens-body' },
						h('div', {
							className: 'lens-main',
							ref: mainRef,
							onDragOver: (event) => { if (event.dataTransfer?.types?.includes('Files')) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy' } },
							onDrop: async (event) => {
								const files = Array.from(event.dataTransfer?.files || [])
								if (!files.length) return
								event.preventDefault()
								const file = files[0]
								try {
									const res = await fetch(`${ROUTE}/upload?name=${encodeURIComponent(file.name)}`, { method: 'POST', body: file })
									const body = await res.json()
									if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`)
									openPath(body.path)
								} catch (e) {
									notify(String(e?.message ?? e))
								}
							},
						},
							showOutline && doc?.headings?.length ? h('div', { className: 'lens-outline' },
								doc.headings.map((item, index) => h('button', {
									key: `${item.text}:${index}`,
									type: 'button',
									className: 'lens-outline-item',
									'data-level': item.level,
									onClick: () => {
										const host = contentRef.current
										const target = host?.querySelectorAll('.lens-prose h1, .lens-prose h2, .lens-prose h3')[index]
										target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
									},
								}, item.text)),
							) : null,
							doc?.fallback === 'pptx-text' ? h('div', { className: 'lens-notice' }, t.pptxFallback) : null,
							!doc && status !== 'loading' && status !== 'error' ? h(EmptyState, { t, recents, onOpen: openPath, onBrowse: () => setShowOpen(true), onDrop: true, onForget: forgetFile }) : null,
							h('div', {
								className: canvasClass,
								ref: contentRef,
								'data-pad': pad,
								onMouseUp,
								onScroll: onCanvasScroll,
							},
								doc || status === 'loading' || status === 'error'
									? h('div', { className: 'lens-scroll-inner', style: pad === '0' ? { maxWidth: 'none' } : null }, content)
									: null,
								editMode ? h(EditBar, { t, dirty, status, onSave: saveFile, onUndo: () => { setEditText(baseText); setDirty(false) }, editInstruction, setEditInstruction, onRewrite: () => {
									const instruction = editInstruction.trim()
									if (!instruction) return
									runAI({ mode: 'edit', text: editText, instruction, snippet: instruction })
								}, busy }) : null,
							),
							regionMode ? h('div', { className: 'lens-region-overlay', onMouseDown: onRegionDown, onMouseMove: onRegionMove, onMouseUp: onRegionUp, onMouseLeave: onRegionUp }) : null,
							regionRect ? h('div', { className: 'lens-region', style: { left: regionRect.left, top: regionRect.top, width: regionRect.width, height: regionRect.height } }) : null,
							regionMode ? h('div', { className: 'lens-hintbar' }, t.regionOn) : null,
							pdfProgress && isPdf && pdfProgress.done ? h('div', { style: { position: 'absolute', left: 14, bottom: 10, fontSize: 10.5, color: 'var(--lens-fg3)' } }, `${t.pages} ${pdfProgress.done}/${pdfProgress.pages}`) : null,
						),
						h('div', {
							className: 'lens-rail',
							'data-collapsed': settings.aiOpen ? '0' : '1',
							style: { width: `${settings.railWidth || 392}px`, maxWidth: '92vw' },
						},
							h('div', {
								className: 'lens-rail-grip',
								title: t.resize,
								onMouseDown: onRailDown,
								onDoubleClick: () => setSettings((state) => ({ ...state, railWidth: 392 })),
							}),
							h('div', { className: 'lens-rail-head' },
								h('div', { className: 'lens-rail-titlerow' },
									h('div', { className: 'lens-rail-title' }, t.switchModel),
									h('button', { type: 'button', className: 'lens-btn', title: t.clear, onClick: () => { setMsgs([]); if (doc) rememberChat(doc.path, []) } }, Icons.refresh()),
								),
								h('div', { className: 'lens-rail-controls' },
								h('select', {
									className: 'lens-model',
									value: `${settings.provider}::${settings.model}`,
									onChange: (event) => {
										const [provider, model] = event.target.value.split('::')
										const info = (models.providers || []).find((p) => p.id === provider)?.models?.find((m) => m.id === model)
										const efforts = info?.efforts || []
										const effort = pickEffort(efforts, settings.effortPicked ? settings.effort : '') || info?.defaultEffort || ''
										setSettings((s) => ({ ...s, provider, model, effort }))
										api.config({ provider, model }).catch(() => {})
									},
									title: t.model,
								}, (models.providers || []).flatMap((p) => (p.models || []).map((m) => h('option', { key: `${p.id}::${m.id}`, value: `${p.id}::${m.id}` }, `${p.name} · ${m.name}`)))),
								effortList.length ? h('select', {
									className: 'lens-effort',
									value: settings.effort,
									title: t.effort,
									onChange: (event) => setSettings((s) => ({ ...s, effort: event.target.value, effortPicked: true })),
								}, effortList.map((e) => h('option', { key: e.id, value: e.id }, e.name || e.id))) : null,
								),
							),
							h('div', { className: 'lens-msgs', ref: msgsBoxRef },
								!msgs.length ? h('div', { className: 'lens-empty-ai' }, t.aiEmpty) : null,
								msgs.map((msg) => h(MessageBoxMemo, {
									key: msg.id, msg, t,
									onCopy: copyText,
									onPreview: setPreview,
									onApply: (text) => {
										setEditMode(true)
										setEditText(text)
										setDirty(text !== baseText)
										notify(t.applied)
									},
								})),
							),
							h('div', { className: 'lens-composer' },
								attached.length ? h('div', { className: 'lens-pending' },
									attached.map((item) => (item.image
										? h('div', { className: 'lens-pending-img', key: item.id, title: item.name },
											h('img', { src: item.thumb || item.image, alt: item.name }),
											h('button', { type: 'button', className: 'lens-pending-x', title: t.remove, onClick: () => setAttached((prev) => prev.filter((x) => x.id !== item.id)) }, '×'),
										)
										: h('div', { className: 'lens-quote', key: item.id || item.path, title: item.path },
											h('span', { className: 'lens-quote-page' }, t.attach),
											h('span', { className: 'lens-quote-text' }, item.name),
											h('button', { type: 'button', className: 'lens-quote-x', title: t.remove, onClick: () => setAttached((prev) => prev.filter((x) => x.path !== item.path)) }, '×'),
										)
									)),
								) : null,
								quotes.length ? h('div', { className: 'lens-quotes' },
									quotes.map((item) => h('div', { className: 'lens-quote', key: item.id, title: item.text },
										h('span', { className: 'lens-quote-page' }, item.page ? `P${item.page}` : t.quote),
										h('span', { className: 'lens-quote-text' }, item.text.replace(/\s+/gu, ' ')),
										h('button', { type: 'button', className: 'lens-quote-x', title: t.removeQuote, onClick: () => removeQuote(item.id) }, '×'),
									)),
								) : null,
								doc ? h('div', { className: 'lens-chips' },
									h('button', { type: 'button', className: 'lens-chip', onClick: () => runAI({ mode: 'summarizeFull', text: '', includePages: 6, displayText: t.quickSummary, snippet: '' }) }, t.quickSummary),
									h('button', { type: 'button', className: 'lens-chip', onClick: () => runAI({ mode: 'summarizeFull', text: '', instruction: t.quickPoints, includePages: 6, displayText: t.quickPoints, snippet: '' }) }, t.quickPoints),
									h('button', {
										type: 'button',
										className: 'lens-chip lens-chip-web',
										'data-on': settings.web !== false ? '1' : '0',
										title: settings.web !== false ? t.webOn : t.webOff,
										onClick: () => setSettings((state) => ({ ...state, web: state.web === false })),
									}, Icons.globe(12), h('span', null, t.web)),
								) : null,
								h('div', { className: 'lens-input-wrap' },
									h('button', { type: 'button', className: 'lens-btn lens-attach', title: t.attach, onClick: () => attachInputRef.current?.click() }, Icons.file()),
									h('input', {
										type: 'file', multiple: true, style: { display: 'none' }, ref: attachInputRef,
										onChange: (event) => { attachFiles(event.target.files); event.target.value = '' },
									}),
									h('textarea', {
										className: 'lens-input',
										rows: 1,
										placeholder: t.aiPlaceholder,
										value: aiDraft,
										onChange: (event) => setAiDraft(event.target.value),
										onPaste: (event) => {
											const items = Array.from(event.clipboardData?.items || [])
											const files = items
												.filter((item) => item.kind === 'file' && String(item.type || '').startsWith('image/'))
												.map((item) => item.getAsFile())
												.filter(Boolean)
											if (!files.length) return
											event.preventDefault()
											for (const file of files) {
												const reader = new FileReader()
												reader.onload = () => {
													const image = String(reader.result || '')
													if (!image.startsWith('data:image/')) return
													makeThumb(image).then((thumb) => {
														setAttached((prev) => prev.some((item) => item.image === image)
															? prev
															: [...prev, { id: `paste${Date.now()}${prev.length}`, name: `${t.pastedImage} ${prev.length + 1}`, image, thumb: thumb || image, paste: true }])
														setSettings((state) => ({ ...state, aiOpen: true }))
													})
												}
												reader.readAsDataURL(file)
											}
										},
										onCompositionStart: () => { composingRef.current = true },
										onCompositionEnd: () => { composingRef.current = false },
										onKeyDown: (event) => {
											if (event.key !== 'Enter' || event.shiftKey) return
											// Enter that confirms an IME candidate belongs to the IME,
											// not to us. Safari still flags keyCode 229.
											if (composingRef.current || event.nativeEvent?.isComposing || event.isComposing || event.keyCode === 229) return
											event.preventDefault()
											sendChat()
										},
									}),
									h('button', {
										type: 'button',
										className: 'lens-send',
										'data-busy': busy ? '1' : '0',
										disabled: !busy && !aiDraft.trim() && !attached.length,
										title: busy ? t.stop : t.send,
										onClick: busy ? stop : sendChat,
									}, busy ? Icons.stop() : Icons.send()),
								),
							),
						),
					),
					preview ? h('div', { className: 'lens-lightbox', onClick: () => setPreview(null) }, h('img', { src: preview, alt: '' })) : null,
					drawer ? h('aside', { className: 'lens-drawer' },
						h('div', { className: 'lens-drawer-head' },
							h('button', { type: 'button', className: 'lens-drawer-back', title: t.back, onClick: () => setDrawer(null) }, Icons.back()),
							h('div', { className: 'lens-drawer-title' }, drawer === 'files' ? t.files : t.notes),
							drawer === 'notes' && highlights.length ? h('span', { className: 'lens-drawer-count' }, highlights.length) : null,
						),
						drawer === 'files'
							? h('div', { className: 'lens-drawer-body' },
								h('label', { className: 'lens-primary lens-drawer-upload' },
									t.upload,
									h('input', {
										type: 'file',
										style: { display: 'none' },
										onChange: async (event) => {
											const files = Array.from(event.target.files || [])
											event.target.value = ''
											if (!files.length) return
											try {
												const res = await fetch(`${ROUTE}/upload?name=${encodeURIComponent(files[0].name)}`, { method: 'POST', body: files[0] })
												const body = await res.json()
												if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`)
												setDrawer(null)
												openPath(body.path)
											} catch (e) { notify(String(e?.message ?? e)) }
										},
									}),
								),
								recents.length
									? h('div', { className: 'lens-drawer-list' }, recents.map((item) => h('div', {
										key: item.path,
										className: 'lens-drawer-item',
										'data-active': doc?.path === item.path ? '1' : '0',
									},
										h('button', { type: 'button', className: 'lens-drawer-open', onClick: () => { setDrawer(null); openPath(item.path) } },
											h('span', { className: 'lens-drawer-name' }, item.name || item.path.split('/').pop()),
											h('span', { className: 'lens-drawer-path' }, item.path),
										),
										h(DeleteFileButton, { t, path: item.path, onForget: forgetFile }),
									)))
									: h('div', { className: 'lens-drawer-empty' }, t.noFile),
							)
							: h('div', { className: 'lens-drawer-body' },
								highlights.length
									? h('div', { className: 'lens-notes' }, highlights.map((item) => h('div', { className: 'lens-note-card', key: item.id },
										h('button', { type: 'button', className: 'lens-note-card-main', title: t.jump, onClick: () => jumpToHighlight(item) },
											h('div', { className: 'lens-note-card-top' },
												h('span', { className: 'lens-note-page' }, item.page ? `P${item.page}` : t.quote),
												h('span', { className: 'lens-note-time' }, noteTime(item.at)),
											),
											h('p', { className: 'lens-note-card-text' }, item.text),
										),
										h('button', { type: 'button', className: 'lens-note-card-del', title: t.remove, onClick: () => removeHighlight(item.id) }, Icons.trash()),
									)))
									: h('div', { className: 'lens-drawer-empty' }, t.noteEmpty),
							),
					) : null,
					selBar ? h('div', {
						className: 'lens-selbar',
						style: { left: Math.max(12, Math.min(window.innerWidth - 300, selBar.x - 130)), top: Math.max(8, selBar.y - 46) },
					},
						h('button', { type: 'button', className: 'lens-btn', onClick: () => { runAI({ mode: 'translate', text: selBar.text }); setSelBar(null) } }, t.translate),
						h('button', { type: 'button', className: 'lens-btn', onClick: () => { runAI({ mode: 'explain', text: selBar.text }); setSelBar(null) } }, t.explain),
						h('button', { type: 'button', className: 'lens-btn', onClick: () => { runAI({ mode: 'summarize', text: selBar.text }); setSelBar(null) } }, t.summarize),
						h('button', { type: 'button', className: 'lens-btn', title: t.highlight, onClick: () => addHighlight(selBar.text, selBar.page) }, Icons.highlight(), h('span', { className: 'lens-btn-label' }, t.highlight)),
						h('button', { type: 'button', className: 'lens-btn', title: t.copy, onClick: () => { copyText(selBar.text); setSelBar(null) } }, Icons.copy()),
						h('button', { type: 'button', className: 'lens-btn', title: t.quote, onClick: () => { quoteText(selBar.text, selBar.page); setSelBar(null) } }, Icons.quote()),
					) : null,
					showOpen ? h(FileDialog, {
						t,
						initial: doc?.path ? doc.path.slice(0, doc.path.lastIndexOf('/')) : '',
						onClose: () => setShowOpen(false),
						onPick: (path) => { setShowOpen(false); openPath(path) },
					}) : null,
					showSettings ? h(SettingsPop, {
						t, settings, setSettings, models,
						onClose: () => setShowSettings(false),
						onPickModel: (provider, model) => api.config({ provider, model }).catch(() => {}),
					}) : null,
					toast ? h('div', { className: 'lens-toast' }, toast) : null,
				)
			}
		}

		/** Text used for "summarize whole document" style shortcuts. */
		function docTextFor(doc) {
			if (!doc) return ''
			if (doc.text) return doc.text.slice(0, 24000)
			if (doc.html) {
				return String(doc.html).replace(/<(script|style)\b[\s\S]*?<\/\1>/giu, ' ').replace(/<[^>]+>/gu, ' ').replace(/\s+/gu, ' ').slice(0, 24000)
			}
			return ''
		}

		function sanitize(html) {
			try {
				const parsed = new DOMParser().parseFromString(html, 'text/html')
				for (const el of parsed.querySelectorAll('script,iframe,object,embed,link,meta,form,input,button')) el.remove()
				for (const el of parsed.querySelectorAll('*')) {
					for (const attr of Array.from(el.attributes)) {
						const name = attr.name.toLowerCase()
						if (name.startsWith('on')) el.removeAttribute(attr.name)
						else if ((name === 'href' || name === 'src') && /^\s*javascript:/iu.test(attr.value)) el.removeAttribute(attr.name)
					}
				}
				return parsed.body.innerHTML
			} catch {
				return ''
			}
		}

		function EditBar({ t, dirty, status, onSave, onUndo, editInstruction, setEditInstruction, onRewrite, busy }) {
			return h('div', {
				style: {
					position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: 16, zIndex: 30,
					display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 14,
					background: 'var(--lens-panel)', border: '1px solid var(--lens-line)', boxShadow: 'var(--lens-shadow)', maxWidth: 'min(760px, 92%)',
				},
			},
				h('span', { style: { fontSize: 11.5, color: dirty ? 'var(--lens-accent)' : 'var(--lens-fg3)', whiteSpace: 'nowrap' } }, dirty ? t.unsaved : t.saved),
				h('button', { type: 'button', className: 'lens-btn', title: t.undo, onClick: onUndo }, t.undo),
				h('input', {
					style: { flex: '1 1 240px', height: 28, minWidth: 120, border: '1px solid var(--lens-line)', borderRadius: 8, background: 'var(--lens-bg)', padding: '0 8px', fontSize: 12, outline: 'none' },
					placeholder: t.aiEditHint,
					value: editInstruction,
					onChange: (event) => setEditInstruction(event.target.value),
					onKeyDown: (event) => { if (event.key === 'Enter') { event.preventDefault(); onRewrite() } },
				}),
				h('button', { type: 'button', className: 'lens-btn', disabled: busy, onClick: onRewrite }, t.rewrite),
				h('button', { type: 'button', className: 'lens-primary', style: { height: 30, padding: '0 14px' }, onClick: onSave }, status === 'saving' ? t.saving : t.save),
			)
		}

		function SettingsPop({ t, settings, setSettings, models, onClose, onPickModel }) {
			return h('div', { className: 'lens-pop' },
				h('div', { style: { display: 'flex', alignItems: 'center' } },
					h('div', { style: { flex: 1, fontWeight: 600, fontSize: 12.5 } }, t.settings),
					h('button', { type: 'button', className: 'lens-btn', onClick: onClose }, Icons.close()),
				),
				h('label', { className: 'lens-field' },
					h('span', { className: 'lens-field-label' }, t.model),
					h('select', {
						className: 'lens-select',
						value: `${settings.provider}::${settings.model}`,
						onChange: (event) => {
							const [provider, model] = event.target.value.split('::')
							setSettings((s) => ({ ...s, provider, model }))
							onPickModel(provider, model)
						},
					}, (models.providers || []).flatMap((p) => (p.models || []).map((m) => h('option', { key: `${p.id}::${m.id}`, value: `${p.id}::${m.id}` }, `${p.name} · ${m.name}`)))),
				),
				h('label', { className: 'lens-field' },
					h('span', { className: 'lens-field-label' }, t.language),
					h('select', {
						className: 'lens-select',
						value: settings.lang,
						onChange: (event) => setSettings((s) => ({ ...s, lang: event.target.value })),
					},
						h('option', { value: 'zh-Hans' }, '简体中文'),
						h('option', { value: 'zh-Hant' }, '繁體中文'),
						h('option', { value: 'en' }, 'English'),
						h('option', { value: 'ja' }, '日本語'),
					),
				),
				h('label', { className: 'lens-field' },
					h('span', { className: 'lens-field-label' }, `${t.fontSize} · ${settings.fontSize}px`),
					h('input', {
						type: 'range', min: 13, max: 24, step: 1, value: settings.fontSize,
						onChange: (event) => setSettings((s) => ({ ...s, fontSize: Number(event.target.value) })),
					}),
				),
				h('label', { className: 'lens-field' },
					h('span', { className: 'lens-field-label' }, `${t.lineHeight} · ${settings.lineHeight}`),
					h('input', {
						type: 'range', min: 1.4, max: 2.4, step: 0.05, value: settings.lineHeight,
						onChange: (event) => setSettings((s) => ({ ...s, lineHeight: Number(event.target.value) })),
					}),
				),
			)
		}

		const isUploadedPath = (path) => String(path || '').includes('/.dsh/lens-reader/uploads/') || String(path || '').includes('/lens-reader/uploads/')

		function DeleteFileButton({ t, path, onForget }) {
			const [armed, setArmed] = useState(false)
			const timer = useRef(null)
			const uploaded = isUploadedPath(path)
			return h('button', {
				type: 'button',
				className: 'lens-del-btn',
				'data-armed': armed ? '1' : '0',
				title: uploaded ? t.deleteFile : t.removeFromList,
				onClick: (event) => {
					event.stopPropagation()
					if (armed) {
						if (timer.current) window.clearTimeout(timer.current)
						setArmed(false)
						onForget(path)
						return
					}
					setArmed(true)
					if (timer.current) window.clearTimeout(timer.current)
					timer.current = window.setTimeout(() => setArmed(false), 3200)
				},
			},
				armed ? h('span', null, uploaded ? t.confirmDelete : t.confirmRemove) : Icons.trash(),
			)
		}

		function EmptyState({ t, recents, onOpen, onBrowse, onForget }) {
			const [value, setValue] = useState('')
			const [over, setOver] = useState(false)
			return h('div', { className: 'lens-empty' },
				h('div', { className: 'lens-empty-card' },
					h('div', {
						className: 'lens-drop',
						'data-over': over ? '1' : '0',
						onDragOver: (event) => { event.preventDefault(); setOver(true) },
						onDragLeave: () => setOver(false),
						onDrop: (event) => {
							event.preventDefault()
							setOver(false)
							const file = event.dataTransfer?.files?.[0]
							if (!file) return
							fetch(`${ROUTE}/upload?name=${encodeURIComponent(file.name)}`, { method: 'POST', body: file })
								.then((res) => res.json().then((body) => ({ ok: res.ok, body })))
								.then(({ ok, body }) => { if (ok) onOpen(body.path) })
								.catch(() => {})
						},
					},
						Icons.logo(44),
						h('div', { className: 'lens-drop-title' }, t.drop),
						h('div', { className: 'lens-drop-hint' }, t.dropHint),
						h('button', { type: 'button', className: 'lens-primary', onClick: onBrowse }, t.browse),
					),
					h('div', { className: 'lens-path-form' },
						h('input', {
							className: 'lens-path-input',
							placeholder: t.placeholder,
							value,
							onChange: (event) => setValue(event.target.value),
							onKeyDown: (event) => { if (event.key === 'Enter') onOpen(value.trim()) },
						}),
						h('button', { type: 'button', className: 'lens-primary', onClick: () => onOpen(value.trim()) }, t.open),
					),
					recents.length ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } },
						h('div', { className: 'lens-recent-title' }, t.recent),
						h('div', { className: 'lens-recent-grid' },
							recents.map((entry) => h('div', { key: entry.path, className: 'lens-recent-item' },
								h('button', { type: 'button', className: 'lens-recent-open', onClick: () => onOpen(entry.path), title: entry.path,
									style: { display: 'flex', alignItems: 'center', gap: 10, flex: '1 1 0', minWidth: 0, overflow: 'hidden', padding: '2px', border: 0, background: 'none', textAlign: 'left', color: 'inherit' } },
									Icons.file(),
									h('div', { style: { minWidth: 0, flex: '1 1 0', overflow: 'hidden' } },
										h('div', { className: 'lens-recent-name', style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%' } }, entry.name || String(entry.path).split('/').pop()),
										h('div', { className: 'lens-recent-path', style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%' } }, entry.path),
									),
								),
								h(DeleteFileButton, { t, path: entry.path, onForget }),
							)),
						),
					) : null,
				),
			)
		}

		function FileDialog({ t, initial, onClose, onPick }) {
			const [dir, setDir] = useState(initial || '')
			const [data, setData] = useState(null)
			const [loading, setLoading] = useState(true)
			const [error, setError] = useState(null)

			useEffect(() => {
				let alive = true
				setLoading(true)
				setError(null)
				api.list(dir || undefined).then((payload) => {
					if (!alive) return
					setData(payload)
					setDir(payload.dir)
					setLoading(false)
				}).catch((e) => {
					if (!alive) return
					setError(String(e?.message ?? e))
					setLoading(false)
				})
				return () => { alive = false }
			}, [dir])

			return h('div', { className: 'lens-modal-mask', onClick: (event) => { if (event.target === event.currentTarget) onClose() } },
				h('div', { className: 'lens-modal' },
					h('div', { className: 'lens-modal-head' },
						h('button', { type: 'button', className: 'lens-btn', title: t.parent, disabled: !data?.parent, onClick: () => data?.parent && setDir(data.parent) }, Icons.back()),
						h('div', { style: { minWidth: 0, flex: 1 } },
							h('div', { className: 'lens-modal-title' }, t.chooseTitle),
							h('div', { className: 'lens-modal-crumb' }, data?.dir || dir || '~'),
						),
						h('button', { type: 'button', className: 'lens-btn', onClick: onClose }, Icons.close()),
					),
					h('div', { className: 'lens-modal-body' },
						(data?.places || []).length ? h('div', { className: 'lens-places' },
							(data.places || []).map((place) => h('button', {
								key: place.path,
								type: 'button',
								className: 'lens-place',
								onClick: () => setDir(place.path),
							}, place.name)),
						) : null,
						loading ? h('div', { style: { padding: 18, color: 'var(--lens-fg3)', fontSize: 12.5 } }, t.loading) : null,
						error ? h('div', { style: { padding: 18, color: 'var(--lens-fg3)', fontSize: 12.5 } }, error) : null,
						(data?.entries || []).map((entry) => h('button', {
							key: entry.path,
							type: 'button',
							className: 'lens-file',
							onClick: () => (entry.dir ? setDir(entry.path) : onPick(entry.path)),
						},
							entry.dir ? Icons.folder() : Icons.file(),
							h('span', { className: 'lens-file-name' }, entry.name),
							h('span', { className: 'lens-file-meta' }, entry.dir ? '' : formatSize(entry.size)),
						)),
					),
				),
			)
		}

		function formatSize(size) {
			if (!size) return ''
			if (size < 1024) return `${size} B`
			if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`
			return `${(size / 1024 / 1024).toFixed(1)} MB`
		}

		// ------------------------------------------------------------- sidebar

		function LensIcon({ size }) {
			return h('span', { style: { display: 'inline-flex', alignItems: 'center' }, title: 'Lens' }, Icons.logo(size ?? 18))
		}

		return {
			inject: ['slots', 'locale', 'layout'],
			apply(ctx) {
				const locale = pickLocale()
				const t = UI[locale]
				try {
					const disposers = [ctx.locale?.register?.('lens-reader', 'zh', UI.zh), ctx.locale?.register?.('lens-reader', 'en', UI.en)].filter(Boolean)
					ctx.effect(() => () => { for (const dispose of disposers.reverse()) { try { dispose() } catch { /* already gone */ } } }, 'lens-reader: locale')
				} catch { /* locale service optional */ }

				actions.t = t
				ctx.effect(() => ctx.slots.inject('main', () => {
					const Panel = makeReaderPanel(t, actions)
					return ctx.slots.register(
						{ name: 'main', key: 'lens-reader' },
						(props) => h(LensBoundary, { t }, h(Panel, props)),
					)
				}), 'lens-reader: main panel')

				ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register(
					{ name: 'sidebar.panellist', id: 'lens-reader', order: 58, label: t.title },
					LensIcon,
				)), 'lens-reader: sidebar entry')

				const activate = () => { try { ctx.layout?.selectPanel('lens-reader') } catch { /* panel already active */ } }

				// Agent tool result card → "open in reader"
				try {
					ctx.effect(() => ctx.slots.inject('tool.call.toolview', () => ctx.slots.register(
						{ name: 'tool.call.toolview', key: 'lens_reader' },
						function LensToolCard(props) {
							const text = String(props?.result?.text ?? props?.output ?? '')
							const match = /(\/[^\s\n]+\.(?:pdf|docx?|epub|md|markdown|html?|txt|csv|json|png|jpe?g|webp|gif))\b/iu.exec(text)
							const path = match?.[1]
							return h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, padding: '4px 2px' } },
								path ? h('button', { type: 'button', className: 'lens-btn', 'data-on': '1', onClick: () => { activate() } }, Icons.logo(14), path.split('/').pop()) : null,
							)
						},
					)), 'lens-reader: tool card')
				} catch { /* older Host without the slot */ }

				// Quote bridge: capture the composer's inputActions for "引用"
				try {
					ctx.effect(() => ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register(
						{ name: 'conversation.composer.dock', id: 'lens-reader-bridge', order: 98 },
						function LensQuoteBridge(props) {
							useEffect(() => {
								const found = findQuote(props)
								if (found) actions.quote = found
							}, [props])
							return null
						},
					)), 'lens-reader: quote bridge')
				} catch { /* dock slot optional */ }

				try {
					ctx.effect(() => ctx.shortcuts.register({
						id: 'lens-reader.open',
						label: () => 'Lens 阅读器',
						aliases: ['lens', 'reader'],
						defaults: {
							'desktop:macos': { code: 'KeyL', modifiers: ['primary', 'shift'] },
							'desktop:windows': { code: 'KeyL', modifiers: ['primary', 'shift'] },
							'desktop:linux': { code: 'KeyL', modifiers: ['primary', 'shift'] },
							'web:macos': { code: 'KeyL', modifiers: ['primary', 'shift'] },
							'web:windows': { code: 'KeyL', modifiers: ['primary', 'shift'] },
							'web:linux': { code: 'KeyL', modifiers: ['primary', 'shift'] },
						},
						resolve: () => ({ status: 'handled', run: activate }),
					}), 'lens-reader: shortcut')
				} catch { /* shortcuts optional */ }
			},
		}
	},
})

function findQuote(props) {
	if (!props || typeof props !== 'object') return null
	for (const value of Object.values(props)) {
		if (value && typeof value === 'object' && typeof value.insertQuote === 'function') return value
	}
	for (const value of Object.values(props)) {
		if (value && typeof value === 'object') {
			for (const inner of Object.values(value)) {
				if (inner && typeof inner === 'object' && typeof inner.insertQuote === 'function') return inner
			}
		}
	}
	return null
}
