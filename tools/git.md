# Git 常用操作指南

> Git 是最流行的分布式版本控制系统，本文整理日常开发中的高频操作。

## 基础配置

> [!TIP]
> 首次使用 Git 前务必先配置用户信息，否则无法提交。

```bash
# 设置用户信息
git config --global user.name "Your Name"
git config --global user.email "your@email.com"

# 设置默认编辑器
git config --global core.editor "code --wait"

# 查看配置
git config --list
```

## 仓库操作

<!-- tabs:start -->

#### **初始化**

```bash
# 初始化仓库
git init
```

#### **克隆**

```bash
# 克隆远程仓库
git clone https://github.com/user/repo.git

# 克隆指定分支
git clone -b dev https://github.com/user/repo.git

# 克隆到指定目录
git clone https://github.com/user/repo.git my-project
```

<!-- tabs:end -->

## 日常工作流

<!-- panels:start -->

<!-- div:left-panel -->

### 暂存与提交

```bash
# 查看状态
git status

# 暂存文件
git add file.txt        # 暂存单个文件
git add .               # 暂存所有改动
git add -p              # 交互式暂存

# 提交
git commit -m "feat: 添加用户登录功能"

# 修改最近一次提交（未 push 时）
git commit --amend -m "fix: 修正提交信息"
```

<!-- div:right-panel -->

### 推送与拉取

```bash
# 推送到远程
git push origin main

# 首次推送新分支
git push -u origin feature/login

# 拉取远程更新
git pull origin main

# 拉取并变基（保持线性历史）
git pull --rebase origin main
```

<!-- panels:end -->

## 分支管理

> [!NOTE]
> 分支是 Git 的核心能力，建议为每个功能或修复创建独立分支。

```bash
# 查看分支
git branch          # 本地分支
git branch -r       # 远程分支
git branch -a       # 所有分支

# 创建并切换分支
git checkout -b feature/login
# 或 (Git 2.23+)
git switch -c feature/login

# 合并分支
git merge feature/login

# 删除分支
git branch -d feature/login        # 已合并
git branch -D feature/login        # 强制删除
```

## 撤销与回退

> [!WARNING]
> `reset --hard` 会永久丢弃改动，操作前请确认。

<!-- tabs:start -->

#### **撤销修改**

```bash
# 撤销工作区修改
git checkout -- file.txt
git restore file.txt               # Git 2.23+

# 撤销暂存
git reset HEAD file.txt
git restore --staged file.txt
```

#### **回退提交**

```bash
# 回退提交（保留改动在工作区）
git reset --soft HEAD~1

# 回退提交（保留改动在暂存区）
git reset --mixed HEAD~1

# 彻底回退（丢弃改动）
git reset --hard HEAD~1

# 创建一个反向提交来撤销（推荐，安全）
git revert <commit-hash>
```

<!-- tabs:end -->

## 暂存工作区

```bash
# 保存当前改动
git stash

# 保存并添加说明
git stash save "WIP: 登录页面开发中"

# 查看暂存列表
git stash list

# 恢复最近一次暂存
git stash pop

# 恢复但不删除暂存记录
git stash apply stash@{0}

# 清除所有暂存
git stash clear
```

## 查看历史

<!-- tabs:start -->

#### **日志查看**

```bash
git log                            # 完整日志
git log --oneline                  # 简洁模式
git log --oneline --graph          # 图形化展示
git log --oneline -10              # 最近 10 条
```

#### **差异对比**

```bash
# 查看工作区与暂存区的差异
git diff

# 查看暂存区与上次提交的差异
git diff --staged

# 查看两次提交之间的差异
git diff commit1..commit2

# 查看某文件的修改历史
git log --follow file.txt
```

#### **追溯修改**

```bash
# 查看某次提交的改动
git show <commit-hash>

# 查看谁修改了哪些行
git blame file.txt
```

<!-- tabs:end -->

## 标签管理

```bash
# 创建标签
git tag v1.0.0                     # 轻量标签
git tag -a v1.0.0 -m "第一个正式版本"  # 附注标签

# 推送标签
git push origin v1.0.0
git push origin --tags             # 推送所有标签

# 删除标签
git tag -d v1.0.0
```

## 常见场景

<!-- panels:start -->

<!-- div:left-panel -->

### 合并多个 commit

```bash
# 交互式变基，合并最近 3 个 commit
git rebase -i HEAD~3
# 在编辑器中将 pick 改为 squash (s)
```

### 修改历史提交信息

```bash
git rebase -i HEAD~2
# 将 pick 改为 reword (r)
```

### 找回误删的分支

```bash
# 查看所有操作记录
git reflog

# 根据 reflog 找到 commit hash 后恢复
git checkout -b recovered-branch <commit-hash>
```

<!-- div:right-panel -->

### 解决冲突

```bash
# 1. 拉取或合并时出现冲突
git pull origin main

# 2. 查看冲突文件
git status

# 3. 手动编辑冲突文件，保留需要的代码

# 4. 标记冲突已解决
git add file.txt

# 5. 完成合并
git commit
```

> [!TIP]
> 推荐使用 `git mergetool` 配置可视化合并工具（如 VS Code）来解决冲突。

<!-- panels:end -->

## 提交规范

推荐使用 [Conventional Commits](https://www.conventionalcommits.org/) 规范：

| 类型 | 说明 |
|------|------|
| `feat` | 新功能 |
| `fix` | 修复 Bug |
| `docs` | 文档更新 |
| `style` | 代码格式（不影响逻辑） |
| `refactor` | 重构 |
| `perf` | 性能优化 |
| `test` | 测试相关 |
| `chore` | 构建/工具变更 |

```bash
git commit -m "feat(auth): 添加微信登录支持"
git commit -m "fix(api): 修复分页参数越界问题"
git commit -m "docs: 更新部署文档"
```
