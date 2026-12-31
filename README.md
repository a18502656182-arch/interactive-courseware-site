# 互动课件网站

面向教师的 3D 互动课件网站，计划放在 `kj.nailaobao.top`。整体规划见 [首版方案](docs/网站方案.md)。

## 现在能做什么

- 按学科、章节浏览 38 个课件，搜索课题、场景和问题，只看免费
- 看每个课件的全部场景预览
- 免费课件直接打开上课，可全屏；付费课件只能看预览，课件文件由服务器拦住
- 帮助页可以检测教室设备是否流畅

登录、付款、下载、后台还没有做。

## 运行

需要 Node.js 22，以及一份 [课件仓库](https://github.com/a18502656182-arch/html-interactive-lessons)。

```sh
npm ci
npm run import -- <课件仓库目录>   # 生成 storage/，约 110 MB，不进 Git
npm run build
npm test                           # 检查页面、权限和文件
npm start                          # http://localhost:3010
```

重新构建后必须重启网站，否则页面会丢失样式。

## 常改的地方

| 想改什么 | 位置 |
|---|---|
| 网站名称、免费课件、首页主推 | `content/settings.json`，改完重新构建 |
| 谁能打开课件 | `lib/access.ts` |
| 学科和教材 | `lib/catalog.ts`、`scripts/import.mjs` |
| 颜色和排版 | `app/globals.css` |

`content/catalog.json` 由导入脚本生成，不要手改。课件拆分的原理和测试数据见 [拆分工具](tools/courseware/README.md)。

[同行参考](同行参考/README.md) 是轻页 Lab 的调研存档，只用于研究，不能当网站素材。
