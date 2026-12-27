# 海边知识库

<p align="center" class="project-badges">
  <a href="https://github.com/sttez" target="_blank" rel="noopener"><img src="https://img.shields.io/badge/GitHub-sttez-red.svg" alt="GitHub · sttez"></a>
  <a href="https://sttez.github.io/knowledge.html#/" target="_blank" rel="noopener"><img src="https://img.shields.io/badge/知识库-Knowledge-blue.svg" alt="知识库 · Knowledge"></a>
  <a href="https://mindhub.vercel.app/" target="_blank" rel="noopener"><img src="https://img.shields.io/badge/工作台-MindHub-7653BD.svg" alt="工作台 · MindHub"></a>
  <a href="https://footprintmatrix.xyz/" target="_blank" rel="noopener"><img src="https://img.shields.io/badge/印记-Yinji-008475.svg" alt="印记 · Yinji"></a>
  <a href="https://sttez-blog.vercel.app/" target="_blank" rel="noopener"><img src="https://img.shields.io/badge/博客-Blog-C15827.svg" alt="博客 · Blog"></a>
  <a href="https://sttez.github.io/" target="_blank" rel="noopener"><img src="https://img.shields.io/badge/海边小站-STTEZ-394885.svg" alt="海边小站 · STTEZ"></a>
</p>

## 在线写作

打开[在线编辑器](https://sttez.github.io/editor.html)，填写标题、分类和标签，正文直接写 Markdown。电脑和手机上都可以在知识库首页的文章列表底部找到「写文章」。分栏模式左侧预览，右侧编辑。点击左上角「返回」会先保存本地草稿。文件名可留空自动生成，也可以填写 `web/css-cache` 这样的子路径。同名文件会停止发布，当前编辑器只用于新增笔记。

- **预览和草稿**　无需登录即可使用。浏览器本地保留一份草稿和配图。导出只下载 Markdown 文件。点击右侧写作提示可以插入示例。
- **连接 GitHub**　在官方设置中创建短期细粒度令牌，仅授权 `sttez/sttez.github.io` 的 Contents 读写权限。只在自己的正式站点输入令牌。令牌仅用于当前页面的 GitHub API 请求，刷新后需重新连接。不要在正文或截图中包含令牌。
- **添加配图**　支持粘贴、拖放和文件选择。单张上限 8 MB。连接后会自动向 GitHub 上传图片对象，即使之后删除草稿也不能撤回上传，请勿使用私密图片。尚未连接时图片保留在本地。
- **发布**　点击「发布文章」，将文章和仍引用的图片一次提交到 master。提交成功后可从提示进入 Actions 查看部署。发布前请检查图片和链接，构建失败不会撤销已经公开的提交。

## 写一篇笔记

[打开知识库](https://sttez.github.io/knowledge.html#/) · [写作规范与模板](practices/writing-standard.md) · [阅读示例](https://sttez.github.io/knowledge.html#/practices/writing-guide) · [查看示例源码](practices/writing-guide.md)

将 UTF-8 编码的 `.md` 文件放到下列任一目录，可以继续嵌套子目录。推送到 `master` 后，GitHub Actions 会检查文章、生成索引并发布到 GitHub Pages。首页、分类、标签、图谱、全文搜索和阅读统计都从索引生成，无需维护侧边栏。

| 目录 | 用途 |
| --- | --- |
| `languages/` | 编程语言 |
| `frameworks/` | 框架与工具 |
| `cs-fundamentals/` | 计算机基础 |
| `practices/` | 开发实践 |
| `tools/` | 工具与资源 |

最简单的文章只需要一个一级标题和正文。也可以在文件最上方添加 YAML，所有字段均可省略。

```markdown
---
title: 观察网页加载
tags: [浏览器, 性能]
description: 用网络面板检查资源请求。
draft: false
---

# 观察网页加载

先打开浏览器的网络面板。

## 第一次刷新

记录本次页面请求了哪些资源。
```

- 未指定标题时取首个一级标题或文件名。摘要默认取首段前 120 字，标签默认取分类和子目录名。阅读时间按每分钟 300 字估算。
- `date` 和 `updated` 默认取 Git 首次和最近一次提交日期，也可以写成 `YYYY-MM-DD`。可选的 `cover` 指向列表封面图片。
- 在 `assets/images/` 放图片，使用 `![说明](/assets/images/example.png)`。也支持文章旁边的相对路径图片。用 `[另一篇](../tools/example.md)` 引用实际存在的笔记，图谱会显示关联。
- `draft: true`、`README.md` 和以 `_` 或 `.` 开头的文章或目录不会进入索引。**公开仓库里的草稿仍然公开**，不要提交隐私内容。原生 HTML 会保留，只发布可信内容。
- 主题、收藏和阅读进度只保存在当前浏览器。按 `/` 搜索，点击标签筛选文章。

## 本地构建与预览

使用 Python 3.12，在仓库根目录运行以下命令。修改文章后重新运行构建，再刷新页面。

```sh
python -m pip install -r requirements.txt
python -m unittest discover -s tests
python scripts/build.py
python -m http.server 8131 --bind 127.0.0.1 --directory _site
```

打开 [本地知识库](http://127.0.0.1:8131/knowledge.html#/) 查看结果。`_site/` 是可重新生成的输出目录，不要在里面写文章。构建失败时，可在 [Actions](https://github.com/sttez/sttez.github.io/actions) 查看出错的文件和原因。
