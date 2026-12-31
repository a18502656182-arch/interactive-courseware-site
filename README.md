# 知演课堂 · 互动课件网站

面向教师的 3D 互动课件网站，计划放在 `kj.nailaobao.top`。整体规划见 [首版方案](docs/网站方案.md)。

## 现在能做什么

- 按学段、科目、册次、单元浏览课件，跨全部教材搜索，按免费和付费筛选，可切换卡片和列表
- 看课件介绍；化学和电磁感应有逐个场景的预览
- 免费课件直接打开上课，可全屏；付费课件只能看预览，课件文件由服务器拦住
- 帮助页可以检测教室设备是否流畅

登录、付款、我的课件目前只有占位页，下载和后台还没有做。

## 运行

需要 Node.js 22，以及一份 [课件仓库](https://github.com/a18502656182-arch/html-interactive-lessons)。

```sh
npm ci
npm run import -- <课件仓库目录>   # 生成 storage/，不进 Git
npm run build
npm test                           # 检查页面、权限和文件
npm start                          # http://localhost:3010
```

重新构建后必须重启网站，否则页面会丢失样式。

## 部署到服务器

目前先上架 10 个课件看效果。

两个脚本都可以重复运行，失败时自动撤回。

- `deploy/install.sh`：安装或更新。只写 `/www/courseware`，只管理 PM2 里的 `courseware-web`（端口 3010），新版本检查通过才切换，保留最近两个版本。
- `deploy/domain.sh`：接 `kj.nailaobao.top` 和 HTTPS，只需运行一次。只新增 `/etc/nginx/sites-enabled/zz-courseware.conf`。文件名必须排在 `default` 后面，否则会抢走英语网站的默认站点位置。

## 常改的地方

| 想改什么 | 位置 |
|---|---|
| 网站名称、上架名单、免费课件 | `content/settings.json`。`show` 是上架名单，写成 `[]` 就是全部 46 个；改了名单要重新导入，再构建 |
| 谁能打开课件 | `lib/access.ts` |
| 新增课件、教材和封面 | `scripts/sources.mjs`、`content/covers/`。先把 `show` 改成 `[]` 重新导入一次，更新目录。左侧栏按课件里的教材信息自动生成 |
| 颜色和排版 | `app/globals.css` |

`content/catalog.json` 由导入脚本生成，不要手改。课件拆分的原理和测试数据见 [拆分工具](tools/courseware/README.md)。

[同行参考](同行参考/README.md) 是轻页 Lab 的调研存档，只用于研究，不能当网站素材。
