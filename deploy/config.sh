#!/usr/bin/env bash
# 填写 ZPay 付款配置，建立管理员账号。付款配置只保存在服务器的 /www/courseware/env（仅 root 可读）。
# 可以重复运行，直接回车表示保留原来的值。密码和密钥输入时不显示。
set -euo pipefail
BASE=${BASE:-/www/courseware} NAME=${NAME:-courseware-web} PORT=${PORT:-3010}
OLD_API=${OLD_API:-/www/api-test /www/api}
FILE="$BASE/env"; umask 077
[ -d "$BASE/current" ] || { echo "请先安装网站"; exit 1; }
old() { [ -f "$FILE" ] && sed -n "s/^$1=\"\(.*\)\"$/\1/p" "$FILE" | head -1 || true; }
tail4() { [ -n "$1" ] && echo "已填写，结尾 ${1: -4}" || echo "未填写"; }
clean() { case "$1" in *[\"\\\$\`]*|*$'\n'*) echo "内容里有不支持的符号" >&2; exit 1;; esac; }
ask() { local v; read -r -p "$1 [$(old "$2" | grep . || echo 未填写)]：" v; v=$(tr -d '[:space:]' <<<"$v"); echo "${v:-$(old "$2")}"; }
hide() { local v; read -r -s -p "$1（$(tail4 "$(old "$2")")，输入时不显示）：" v; echo >&2; v=$(tr -d '[:space:]' <<<"$v"); echo "${v:-$(old "$2")}"; }

echo "== 1/2 ZPay 付款 =="
pid=$(old ZPAY_PID) key=$(old ZPAY_KEY) use=n
for d in $OLD_API; do
  k=$(sed -n 's/^ZPAY_KEY=//p' "$d/.env" 2>/dev/null | head -1 | tr -d "\r\"' " || true)
  p=$(sed -n 's/^ZPAY_PID=//p' "$d/.env" 2>/dev/null | head -1 | tr -d "\r\"' " || true)
  [ -n "$p" ] || p=$(grep -ohE 'ZPAY_PID *=.*' "$d/api/pay_create.js" 2>/dev/null | grep -oE '[0-9]{4,}' | head -1 || true)
  if [ -n "$k" ] && [ -n "$p" ]; then
    read -r -p "找到英语网站的 ZPay 配置（商户号 $p，密钥结尾 ${k: -4}），新网站也用它吗？输入 y 或 n：" use
    case "$use" in y|Y) pid=$p key=$k use=y;; *) use=n;; esac
    break
  fi
done
if [ "$use" != y ]; then pid=$(ask "ZPay 商户号" ZPAY_PID); key=$(hide "ZPay 密钥" ZPAY_KEY); fi

echo; echo "== 2/2 管理员账号 =="
echo "用来登录网站的管理页。用户名用英文字母、数字或下划线。不想改就直接回车。"
read -r -p "管理员用户名：" admin; admin=$(tr -d '[:space:]' <<<"$admin")
if [ -n "$admin" ]; then
  while :; do
    read -r -s -p "管理员密码（至少 8 位，输入时不显示）：" pw; echo; read -r -s -p "再输入一次：" pw2; echo
    [ "$pw" = "$pw2" ] || { echo "两次不一样，请重新输入"; continue; }
    [ "${#pw}" -ge 8 ] || { echo "至少 8 位，请重新输入"; continue; }
    break
  done
fi

for v in "$pid" "$key"; do clean "$v"; done
[ -f "$FILE" ] && cp -p "$FILE" "$FILE.bak"
cat > "$FILE.new" <<N
SITE_URL="${SITE_URL:-https://kj.nailaobao.top}"
ZPAY_PID="$pid"
ZPAY_KEY="$key"
N
mv "$FILE.new" "$FILE"; chmod 600 "$FILE"

echo; echo "== 检查 =="
if [ -n "$admin" ]; then (cd "$BASE/current" && printf '%s\n%s\n' "$admin" "$pw" | DATA_DIR="$BASE/data" node --disable-warning=ExperimentalWarning scripts/admin.mjs) || bad=1; fi
[ -n "$pid" ] && [ -n "$key" ] && echo "付款：已填写，要付一笔小额订单才能确认" || echo "付款：没有填，暂时不能在线付款"
pm2 restart "$NAME" >/dev/null
for i in $(seq 20); do sleep 1; curl -fs -o /dev/null "http://127.0.0.1:$PORT/help" && { echo; [ -z "${bad:-}" ] && echo "【配置完成】已保存并重启网站。" || echo "【没有完成】管理员账号没有保存，请换个用户名再运行一次。付款配置已保存。"; exit "${bad:-0}"; }; done
echo "【没有完成】网站重启后没有响应，把下面的输出发给 Claude："; pm2 logs "$NAME" --lines 15 --nostream; exit 1
