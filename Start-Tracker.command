#!/bin/zsh
# Double-click to open «رحلتي» (the study app). Builds the app if its source changed, starts the
# server (progress in tracker-data/, notes in My-Study-Notes/) and prints the phone address.
set -eu
cd "${0:A:h}"
URL="http://localhost:8765/app/"
IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)"
if [[ ! -d app/node_modules ]]; then print '⏳ أول مرة: بنزّل مكتبات الأبلكيشن…'; (cd app && npm install --silent); fi
if [[ ! -f app/dist/index.html ]] || [[ -n "$(find app/src app/index.html -newer app/dist/index.html -print -quit)" ]]; then
  print '🔨 بنبني الأبلكيشن…'; (cd app && npx vite build --logLevel warn)
fi
print ''
print '🧭 رحلتي شغالة — سيب الشباك ده مفتوح (Ctrl+C يقفلها)'
[[ -n "$IP" ]] && print "📱 على الموبايل (نفس الـ Wi‑Fi):  http://$IP:8765/app/"
print ''
if /usr/bin/curl --silent --fail --max-time 2 http://localhost:8765/api/state >/dev/null; then
  print '(السيرفر شغال أصلًا — لو اتحدّث، اقفله وشغّل الملف ده تاني)'; open "$URL"; exit 0
fi
(sleep 1; open "$URL") &
exec python3 tracker/server.py 8765
