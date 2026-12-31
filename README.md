# 知演课堂 · 互动课件网站

面向教师的 3D 互动课件网站，网址是 https://kj.nailaobao.top。整体规划见 [首版方案](docs/网站方案.md)。

## 现在能做什么

- 按学段、科目、册次、单元浏览课件，跨全部教材搜索，按免费和付费筛选，可切换卡片和列表
- 看课件介绍；化学和电磁感应有逐个场景的预览
- 免费课件直接打开上课，可全屏；付费课件只能看预览，课件文件由服务器拦住
- 帮助页可以检测教室设备是否流畅

- 和英语网站一样的会员方式：付款得到兑换码，用“用户名 + 密码 + 兑换码”注册并开通；会员分月卡、季卡、年卡、永久卡和试用卡，有效期内全部课件可用；忘记密码用兑换码重设
- 管理页 `/admin`：生成兑换码、改价格、查用户和订单、给用户重设密码、退款后收回会员

离线下载、网页上传课件还没有做。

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

2026-12-31 首次部署到 https://kj.nailaobao.top ，与英语网站同一台服务器。已从外部确认：首页显示 10 个课件，免费课件能运行，付费课件返回 403，英语主站和测试站正常。证书由 certbot 自动续期，本次到期日 2027-03-31。教室设备的流畅度待测。

更新网站：推送代码后在服务器运行 `deploy/install.sh`。旧版本里的脚本也能用，它会自己下载最新代码：

```sh
bash /www/courseware/current/deploy/install.sh
```

三个脚本都可以重复运行。

- `deploy/install.sh`：安装或更新。只写 `/www/courseware`，只管理 PM2 里的 `courseware-web`（端口 3010），新版本检查通过才切换，保留最近两个版本。
- `deploy/domain.sh`：接 `kj.nailaobao.top` 和 HTTPS，只需运行一次。只新增 `/etc/nginx/sites-enabled/zz-courseware.conf`。文件名必须排在 `default` 后面，否则会抢走英语网站的默认站点位置。

- `deploy/config.sh`：填写 ZPay 配置，存到服务器的 `/www/courseware/env`（仅 root 可读），并建立管理员账号。

用户、订单、兑换码都在 `/www/courseware/data/main.db`（SQLite），更新网站不会动它。每天自动备份到 `data/backup/`，留 14 份。**备份目前和网站在同一台服务器，正式收费前要再存一份到 OSS。**

### 付款规则

付款通知 `/pay/notify` 核对签名、商户号、订单号和金额，全部一致才生成兑换码，重复通知只生成一个。登录后购买的会直接续到账号上。会员到期时间由用过的兑换码推算，作废某个码后自动重算。通知没到时，付款结果页会主动向 ZPay 查单。规则都在 `lib/shop.ts` 和 `lib/zpay.ts`，对应测试在 `scripts/test-shop.mjs`。

## 常改的地方

| 想改什么 | 位置 |
|---|---|
| 联系方式 | `content/settings.json` 的 `contact`，会显示在帮助页和购买说明 |
| 会员价格 | 管理页 `/admin` |
| 网站名称、上架名单、免费课件 | `content/settings.json`。`show` 是上架名单，写成 `[]` 就是全部 46 个；改了名单要重新导入，再构建 |
| 谁能打开课件 | `lib/access.ts` |
| 新增课件、教材和封面 | `scripts/sources.mjs`、`content/covers/`。先把 `show` 改成 `[]` 重新导入一次，更新目录。左侧栏按课件里的教材信息自动生成 |
| 颜色和排版 | `app/globals.css` |

`content/catalog.json` 由导入脚本生成，不要手改。课件拆分的原理和测试数据见 [拆分工具](tools/courseware/README.md)。

[同行参考](同行参考/README.md) 是轻页 Lab 的调研存档，只用于研究，不能当网站素材。
