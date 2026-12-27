# Illustrator MCP

Windows · v1.1.3 · 31 个工具 · MCP 标准输入输出（stdio）

用矢量路径、画板和阵列制作可编辑插画，也可以在未打开 Illustrator 时生成分层 SVG。

[下载 Windows 安装包](https://github.com/Mayfly1111/illustrator-mcp/releases/tag/v1.1.3) · [安装指南](docs/安装指南.md) · [使用指南](docs/使用指南.md) · [中文 PDF 手册](安装与使用手册.pdf) · [工具参数](docs/tools.json)

![《星轨》矢量插画示例](examples/星轨-绘图示例.png)

## 可以做什么

- 用 `illustrator_compose` 新建 RGB 或 CMYK 画稿，保留返回的 `handle` 和对象 ID。
- 用 `illustrator_edit_path` 调整锚点，用 `illustrator_repeat` 排列网格或径向阵列。
- 用 `illustrator_preflight` 检查文字、细线与开放路径，预览后输出 PNG、SVG、PDF 或 AI。

## 首次安装

1. 在 [Releases](https://github.com/Mayfly1111/illustrator-mcp/releases/tag/v1.1.3) 下载 `Illustrator-MCP-1.1.3-Windows.zip`，完整解压到固定且可写的目录。也可以直接使用完整的仓库副本。
2. 准备 Windows PowerShell 5.1 和 Node.js，确保 `node --version` 能显示版本。本版在 Node.js 24 上测试，无需运行 `npm install`。
3. 双击 `Test-Offline.cmd`。看到 `PASS` 后双击 `Make-Config.cmd`，生成适合这台电脑的配置。
4. 在 Codex 中，将 `config/codex.local.toml` 里的服务段合并到 `%USERPROFILE%\.codex\config.toml`，然后重载客户端。已有同名服务时只更新该段。使用其他支持 `mcpServers` 的客户端时，请参照 `config/mcp.local.json`。
5. 启动支持 Windows COM 和对象 UUID 的 Illustrator，等待主界面就绪。无需额外面板。
6. 运行 `Test-Connection.cmd`。确认 `connected` 为 `true`。继续编辑时请保持新画稿为活动文档，并使用同一服务进程。

桌面操作需要已安装并授权的 Illustrator。更换目录后请重新生成配置。[安装指南](docs/安装指南.md) 还介绍了故障排查与卸载步骤。

## 在客户端试用

**检查连接**

> 调用 illustrator_status 检查连接。如果有打开的文档，用 illustrator_document 读取画板尺寸和图层数量。

**制作新作品**

> 新建一张 100 毫米见方的画板，画一根刻度，以画板中心为圆心均匀排成 36 根。先检查数量，再给我看预览。

## 运行示例

双击 `Demo-SVG.cmd`，可离线生成分层 SVG。下载 [《星轨》矢量源图](examples/星轨-绘图示例.svg) 或 [《归帆》徽章](examples/归帆-徽章.svg) 即可查看示例。

示例输出位于 `server/renders/`。本机配置、个人素材、预览和通信文件已列入忽略规则。完整工具说明和调用参数见 [使用指南](docs/使用指南.md) 及 [tools.json](docs/tools.json)。
