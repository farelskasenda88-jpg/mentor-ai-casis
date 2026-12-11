# Caddy + Caddyfile proyek (dibangun dari repo supaya tidak bergantung pada file di VPS).
FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
