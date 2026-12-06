# Hob 社区 · 公开网页

线上地址：<https://ldt471146.github.io/hob-packages/>

## 文件在哪

GitHub Pages 的「分支 + 目录」发布只支持仓库根目录或 `/docs`，`/site` 目录需要额外的 Actions workflow。
为了少一层构建，页面源文件直接放在仓库根目录：

| 文件 | 作用 |
|---|---|
| `index.html` | 页面结构、meta（title / description / og）、页脚 |
| `site.css` | 样式：Hob 社区页同一套配色与间距、深色模式、响应式 |
| `site.js` | 读 `index.json`，搜索 / 筛选 / 排序，`#/p/<id>` hash 路由进详情 |
| `.nojekyll` | 关掉 GitHub Pages 的 Jekyll 处理，原样发布静态文件 |

本文件只是说明，不参与发布。

## 本地预览

在仓库根目录起一个静态服务器（不要直接双击 `index.html`，`file://` 下 `fetch` 会被浏览器拦）：

```bash
python3 -m http.server 8000
```

打开 <http://localhost:8000/>。改完文件刷新即可，没有构建步骤。

想预览「有数据」的样子，可以把 `index.json` 临时换成带 `packages` 的版本（本地改完记得还原，别提交）。

## 怎么更新

- **数据**：只改 `index.json`。Hob 里投稿成功后索引会自动更新，页面不用动。
- **页面**：改 `index.html` / `site.css` / `site.js` 后提交到 `main`，GitHub Pages 会自动重新发布（通常 1 分钟内）。
- **索引地址**：`site.js` 顶部的 `INDEX_URL`，默认是同目录的 `index.json`，跟着站点一起发布。
- **缓存**：页面用 `fetch(INDEX_URL, { cache: 'no-cache' })` 读索引，浏览器每次会向服务器确认；GitHub Pages 自己的 CDN 大约有 10 分钟缓存，投稿后没立刻看到属正常。

## 页面行为

- 列表：搜索（名称 / 简介 / 作者 / 标签 / 标识）、类型（全部 / 助手 / 群）、分类、排序（最新 / 名称）。
- 详情：`#/p/<id>`，可直接分享链接；展示作者、版本、许可证、体积、最低 Hob 版本、技能（索引里有 `skills` 时）、模型（有 `models` 时）、安装三步、下载按钮和可展开的 SHA-256。
- 空索引：显示「社区还没有内容」和投稿三步引导，不是白屏。
- 读取失败：显示原因和「重试」按钮。
- 下架（`status` 为 `withdrawn` / `revoked`）的条目不进列表，直链打开会提示已下架。
