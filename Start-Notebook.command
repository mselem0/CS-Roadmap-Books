#!/bin/zsh
set -eu
cd "${0:A:h}"
RUNTIME_PYTHON="/Users/mohamedselem/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3"
if [[ ! -x "$RUNTIME_PYTHON" ]]; then
  print 'Codex Python runtime was not found. Open this project in Codex to locate its current runtime.'
  exit 1
fi
if /usr/bin/curl --silent --fail --max-time 2 http://127.0.0.1:8768/api/status >/dev/null; then
  open http://127.0.0.1:8768
  exit 0
fi
print 'Notebook generator is starting. Keep this window open; Ctrl+C stops it.'
(sleep 2; open http://127.0.0.1:8768) &
exec rtk proxy "$RUNTIME_PYTHON" tools/notebooks/server.py
