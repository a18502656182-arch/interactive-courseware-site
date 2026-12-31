#!/usr/bin/env bash
# 给课件网站接上域名和 HTTPS。只新增 Nginx 的一个站点文件，不改已有文件；任何一步失败都会撤掉它。
set -euo pipefail
DOMAIN=${DOMAIN:-kj.nailaobao.top} PORT=${PORT:-3010} BASE=${BASE:-/www/courseware}
OTHERS=${OTHERS:-https://nailaobao.top https://test.nailaobao.top}
SITES=${SITES:-/etc/nginx/sites-enabled}
# 文件名要排在 default 后面：Nginx 会把读到的第一个 443 站点当默认站点，不能抢了英语网站的位置
CONF="$SITES/zz-courseware.conf" BAK="$BASE/nginx-before.bak"
check() { for u in $OTHERS; do printf '%s ' "$u"; curl -ks -m 15 -o /dev/null -w '%{http_code}\n' "$u" || echo 000; done; }
undo() {
  trap - ERR; echo; echo "【没有完成】$1"
  if [ -f "$BAK" ]; then cp "$BAK" "$CONF"; else rm -f "$CONF"; fi
  nginx -t >/dev/null 2>&1 && nginx -s reload; echo "已撤回本次改动，其他网站保持原样："; check; echo "把上面的输出发给 Claude 即可。"; exit 1
}
trap 'undo "第 $LINENO 行出错"' ERR

mkdir -p "$BASE/acme"
if [ -f "$CONF" ]; then cp "$CONF" "$BAK"; else rm -f "$BAK"; fi
command -v certbot >/dev/null || undo "缺少 certbot"
nginx -t >/dev/null 2>&1 || undo "Nginx 现有配置本身有错误，没有动它"
curl -fs -o /dev/null "http://127.0.0.1:$PORT/help" || undo "课件网站没有运行，请先执行安装"
if nginx -T 2>/dev/null | grep -E '^\s*server_name' | grep -qw -- "$DOMAIN" && [ ! -f "$BAK" ]; then undo "$DOMAIN 已在别的配置里出现"; fi
echo "== 改动前 =="; before=$(check); echo "$before"

http="server {
    listen 80;
    server_name $DOMAIN;
    location ^~ /.well-known/acme-challenge/ { root $BASE/acme; }
    location / { return 301 https://\$host\$request_uri; }
}"
if [ ! -f "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" ]; then
  echo "== 申请证书 =="
  echo "$http" > "$CONF"; nginx -t 2>&1 | tail -1; nginx -s reload; sleep 1
  certbot certonly --webroot -w "$BASE/acme" -d "$DOMAIN" -n --agree-tos --register-unsafely-without-email --deploy-hook "nginx -s reload" || undo "证书申请失败"
fi

echo "== 接入域名 =="
cat > "$CONF" <<N
# 课件网站，由 deploy/domain.sh 生成
$http
server {
    listen 443 ssl http2;
    server_name $DOMAIN;
    ssl_certificate /etc/letsencrypt/live/$DOMAIN/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$DOMAIN/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_set_header X-Forwarded-Proto https;
    }
}
N
nginx -t 2>&1 | tail -2; nginx -t >/dev/null 2>&1 || undo "新配置没有通过检查"
nginx -s reload; sleep 2
code=$(curl -s -m 15 --resolve "$DOMAIN:443:127.0.0.1" -o /dev/null -w '%{http_code}' ${CURL_EXTRA:-} "https://$DOMAIN/help" || true)
[ "$code" = 200 ] || undo "新域名返回 $code"
echo "== 改动后 =="; after=$(check); echo "$after"
[ "$before" = "$after" ] || undo "其他网站的状态和改动前不一样"
trap - ERR
echo; echo "【接入完成】打开 https://$DOMAIN"
