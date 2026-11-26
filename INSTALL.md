# Lens 阅读器 · 安装说明

这是一个 DeepSeek Harness（DSH）桌面端插件：多格式文件阅读 + 划词 AI 辅助 + 笔记/高亮。

## 对方需要什么

- **DSH Desktop** 0.2.2 及以上（本插件在 0.2.2-rc.3 上开发验证）。
- 至少配置好一个模型服务（DeepSeek Account 或 DeepSeek 官方），否则 AI 栏无法回答。
- 联网检索是可选能力：DSH 自带 `web_search` 可用时才会生效。
- Word/PPT/Excel 的原样渲染使用 DSH 自带的 LibreOffice 组件，**不需要另外装 Office/WPS**。

## 安装（推荐，交给 DSH 里的 Agent 做）

1. 把压缩包解压到任意目录，例如 `~/Plugins/dsh-lens-reader`。
2. 在 DSH 里新开一个会话，把下面这句话发给 Agent（把路径换成实际路径）：

   > 用 plugin_manager 的 install_bundle，把 /Users/你/Plugins/dsh-lens-reader 安装到当前 profile。

3. Agent 会调用 `plugin_manager`（可能需要你在弹窗里允许一次完整文件访问）。
4. **刷新页面**（`⌘R` / `Ctrl+R`）。左侧栏出现「Lens 阅读器」图标即安装成功。

## 安装（手动，不想用 Agent 时）

在 DSH 的 web 控制台或终端执行（`<包目录>` 换成解压后的绝对路径）：

```bash
dsh plugin --profile desktop add <包目录>
```

如果没有 `dsh` CLI，也可以直接编辑 profile 的 `package.json`：在 `dependencies` 里加
`"dsh-lens-reader": "link:<包目录>"`，在 `dsh.profile.bundles` 里加 `"dsh-lens-reader"`，
然后在 profile 目录执行 `pnpm install`，最后刷新页面。

## 离线包

- `dsh-lens-reader-<版本>.zip`：源码包（不含 `node_modules`），安装时由 pnpm 联网拉依赖。
- `dsh-lens-reader-<版本>-offline.zip`：带 `node_modules`，适合目标机器不能联网装依赖的情况。
  即使离线安装，插件本身仍可正常使用；只是 AI 与联网检索需要模型服务可达。

## 使用要点

- 侧栏「Lens 阅读器」→ 拖入文件 / 选文件 / 粘贴绝对路径。
- 选中文字出现浮动条：翻译、解释、总结、高亮、复制、引用；「框选」可把区域截图放进待发送区。
- 右侧 AI 栏：切换模型与思考强度（默认选最高档）、联网开关（允许联网，不是每次必搜）、
  「文件列表」「我的笔记」。
- 笔记与高亮只存在本机浏览器存储，不写回源文件；换机器不会同步。

## 卸载

让 Agent 调用 `plugin_manager` 卸载 `dsh-lens-reader`，或从 profile 的 `dsh.profile.bundles`
里移除后刷新页面。数据目录 `~/.dsh/lens-reader` 可手动删除。
