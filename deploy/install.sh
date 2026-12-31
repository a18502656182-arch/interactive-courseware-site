#!/usr/bin/env bash
# 安装或更新课件网站。只写 /www/courseware，只管理名为 courseware-web 的进程，不改 Nginx，也不动其他网站。
# 每次装到新目录，检查通过才切换，失败时旧版本继续运行。
set -euo pipefail
BASE=${BASE:-/www/courseware} PORT=${PORT:-3010} NAME=${NAME:-courseware-web} BRANCH=${BRANCH:-claude/site-plan}
SITE_REPO=${SITE_REPO:-https://github.com/a18502656182-arch/interactive-courseware-site.git}
LESSON_REPO=${LESSON_REPO:-https://github.com/a18502656182-arch/html-interactive-lessons.git}
NEED_MEM=${NEED_MEM:-900} NEED_DISK=${NEED_DISK:-3000}
say() { echo; echo "== $* =="; }
fail() { echo; echo "【没有完成】$*"; echo "其他网站没有受影响。把上面的输出发给 Claude 即可。"; exit 1; }
trap 'fail "第 $LINENO 行出错"' ERR
retry() { for i in 1 2 3 4 5 6 7 8; do "$@" && return 0; echo "第 $i 次没成功，稍后重试"; sleep 5; done; return 1; }
# 国内连 GitHub 容易断：改用 HTTP/1.1，30 秒几乎没有速度就断开重试
export GIT_CONFIG_COUNT=3 GIT_CONFIG_KEY_0=http.version GIT_CONFIG_VALUE_0=HTTP/1.1 \
  GIT_CONFIG_KEY_1=http.lowSpeedLimit GIT_CONFIG_VALUE_1=1000 GIT_CONFIG_KEY_2=http.lowSpeedTime GIT_CONFIG_VALUE_2=30

say "1/6 检查服务器"
for c in git node npm pm2 curl; do command -v $c >/dev/null || fail "缺少 $c"; done
node -e 'process.exit(+process.versions.node.split(".")[0]>22||(+process.versions.node.split(".")[0]===22&&+process.versions.node.split(".")[1]>=13)?0:1)' || fail "Node.js 版本太低：$(node -v)"
mkdir -p "$BASE/releases" "$BASE/data"; chmod 700 "$BASE/data"; pm2 ping >/dev/null
exec 9>"$BASE/.lock"; flock -n 9 || fail "已有一个安装正在进行"
mem=$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo); disk=$(df -Pm "$BASE" | awk 'NR==2{print $4}')
echo "可用内存 ${mem} MB，可用磁盘 ${disk} MB"
[ "$mem" -ge "$NEED_MEM" ] || fail "可用内存不足 ${NEED_MEM} MB"
[ "$disk" -ge "$NEED_DISK" ] || fail "可用磁盘不足 ${NEED_DISK} MB"
running=$(pm2 id "$NAME" 2>/dev/null | tr -dc '0-9,' || true)
if [ -z "$running" ] && (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; then fail "端口 $PORT 已被别的程序占用"; fi

say "2/6 下载网站程序"
NEW="$BASE/releases/$(date +%Y%m%d-%H%M%S)"
retry git clone -q --depth 1 -b "$BRANCH" "$SITE_REPO" "$NEW" || fail "网站程序下载失败"
echo "版本 $(git -C "$NEW" log -1 --format='%h %s')"

say "3/6 下载课件，只下载要上架的"
SRC="$BASE/lessons"
if [ ! -f "$SRC/.ready" ]; then
  [ -d "$SRC/.git" ] || retry git clone -q --depth 1 --filter=blob:none --no-checkout "$LESSON_REPO" "$SRC" || fail "课件下载失败"
fi
retry git -C "$SRC" fetch -q --depth 1 origin HEAD || fail "课件更新失败"
# 逐个下载，断线后只补没下完的那个。要哪些文件由 scripts/sources.mjs 决定
list=$(git -C "$SRC" -c core.quotepath=false ls-tree -r FETCH_HEAD | sed 's/^[0-9]* blob //' | node --input-type=module -e "
import { wanted } from '$NEW/scripts/sources.mjs'; import { readFileSync } from 'node:fs'
for (const l of readFileSync(0, 'utf8').split('\n')) if (l && wanted(l.slice(l.indexOf('\t') + 1))) console.log(l)")
n=0
total=$(grep -c . <<<"$list"); [ "$total" -gt 1 ] || fail "课件清单是空的"
mkdir -p "$SRC/.git/info"; cut -f2- <<<"$list" | sed 's|^|/|' > "$SRC/.git/info/sparse-checkout"
git -C "$SRC" config core.sparseCheckout true; git -C "$SRC" config core.sparseCheckoutCone false
while IFS=$'\t' read -r sha path; do
  n=$((n+1)); printf '  %d/%d %s\n' "$n" "$total" "${path##*/}"
  retry git -C "$SRC" cat-file blob "$sha" </dev/null >/dev/null || fail "网络一直不通，稍后重新运行同一条命令会接着下载"
done <<<"$list"
retry git -C "$SRC" checkout -q --detach FETCH_HEAD || fail "课件下载没有完成，重新运行一次会继续"
touch "$SRC/.ready"; du -sh "$SRC"

say "4/6 安装依赖并处理课件"
cd "$NEW"
retry nice -n 19 npm ci --no-audit --no-fund --registry="${NPM_REGISTRY:-https://registry.npmmirror.com}" || fail "依赖安装失败"
nice -n 19 node scripts/import.mjs "$SRC"

say "5/6 构建并自检"
NODE_OPTIONS=--max-old-space-size=900 NEXT_TELEMETRY_DISABLED=1 nice -n 19 npx next build | tail -4
nice -n 19 npm -s test

say "6/6 启动"
OLD=$(readlink -f "$BASE/current" 2>/dev/null || true)
start() {
  ln -sfn "$1" "$BASE/current"
  pm2 delete "$NAME" >/dev/null 2>&1 || true
  (cd "$1" && NODE_ENV=production DATA_DIR="$BASE/data" pm2 start node_modules/next/dist/bin/next --name "$NAME" --max-memory-restart 600M --time --node-args="--env-file-if-exists=$BASE/env --disable-warning=ExperimentalWarning" -- start -H 127.0.0.1 -p "$PORT" >/dev/null)
  for i in $(seq 30); do sleep 1; curl -fs -o /dev/null "http://127.0.0.1:$PORT/help" && return 0; done
  return 1
}
if ! start "$NEW"; then
  pm2 logs "$NAME" --lines 20 --nostream || true
  if [ -n "$OLD" ] && [ -d "$OLD" ]; then start "$OLD" || true; fail "新版本启动失败，已换回旧版本"; fi
  pm2 delete "$NAME" >/dev/null 2>&1 || true; fail "启动失败"
fi
[ -f ~/.pm2/dump.pm2 ] && cp ~/.pm2/dump.pm2 "$BASE/pm2-dump-before.bak"
pm2 save >/dev/null
# 只保留最近两个版本
ls -1d "$BASE"/releases/*/ | sort | head -n -2 | while read -r d; do [ "$(readlink -f "$d")" = "$(readlink -f "$BASE/current")" ] || rm -rf -- "${d:?}"; done
trap - ERR
pm2 ls; free -m | head -2
echo; echo "【安装完成】网站已在运行（端口 $PORT）。用户和订单数据在 $BASE/data，更新网站不会动它。"
[ -f "$BASE/env" ] || echo "还没有填写付款配置和管理员账号，运行：bash $BASE/current/deploy/config.sh"
