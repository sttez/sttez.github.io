# 海边小站维护说明

- 网站用 GitHub Pages 发布纯静态文件。页面交互用原生 JavaScript，构建脚本只在本地和 GitHub Actions 运行。
- 入口分别是 index.html、knowledge.html、editor.html。样式、图片、模块和编辑器的本地依赖在 station/。保留第三方许可证。
- 在 languages、frameworks、cs-fundamentals、practices 或 tools 中写 UTF-8 Markdown，可建子目录。分类目录和标签由构建数据自动生成。写作示例见 practices/writing-guide.md。
- 依赖安装、构建、测试和本地预览命令见 README.md。只从 _site/ 预览，不要直接编辑构建产物。
- 发布前验证首页、文章路由、全文搜索、图谱和编辑器。编辑器连接 GitHub 仅用于主动上传和发布，勿把令牌写入仓库、构建产物或草稿。
- master 推送触发 .github/workflows/pages.yml。保留 Git 历史以推导文章日期。
