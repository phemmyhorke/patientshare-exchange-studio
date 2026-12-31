#!/usr/bin/env sh
cd "$(dirname "$0")" || exit 1
echo 'Open http://127.0.0.1:4175/ in your browser.'
exec node server.mjs
