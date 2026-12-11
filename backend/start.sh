#!/bin/sh
set -eu
umask 077
if [ ! -s "$SECRET_KEY_FILE" ]; then
    openssl rand -hex 48 > "$SECRET_KEY_FILE.tmp"
    mv "$SECRET_KEY_FILE.tmp" "$SECRET_KEY_FILE"
fi
export SECRET_KEY="$(cat "$SECRET_KEY_FILE")"
if [ ! -s /tls/localhost.crt ] || ! openssl x509 -in /tls/localhost.crt -checkend 86400 -noout; then
    openssl req -x509 -newkey rsa:2048 -nodes -days 365 -subj /CN=localhost \
        -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" \
        -keyout /tls/localhost.key -out /tls/localhost.crt
fi
alembic upgrade head
exec uvicorn app.main:app --host 0.0.0.0 --port 8000
