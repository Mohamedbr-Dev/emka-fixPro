#!/bin/sh
set -e

# The database is ready before anything is served.
cd /app/backend
python manage.py migrate --noinput
if [ "$DEMO_RESET" = "True" ]; then
  python manage.py seed_demo --reset
fi
python manage.py create_admin --from-env  # ADMIN_EMAIL / ADMIN_PASSWORD, set on the host

# Internal services, only reachable from inside the container.
(cd models && exec uvicorn main:app --host 127.0.0.1 --port 8001 --log-level warning) &
daphne -b 127.0.0.1 -p 8000 backend.asgi:application &
(cd /app/web && HOSTNAME=127.0.0.1 PORT=3000 exec node server.js) &

# Render sends visitors as soon as the port is open: open it only once
# the web app and the API both answer.
python - <<'EOF'
import time, urllib.error, urllib.request
for url in ("http://127.0.0.1:3000/", "http://127.0.0.1:8000/api/demo-login/"):
    for _ in range(300):
        try:
            urllib.request.urlopen(url, timeout=2)
            break
        except urllib.error.HTTPError:
            break  # it answers (Django refuses this internal address as a host)
        except OSError:
            time.sleep(0.5)
EOF

# Render starts the container with an empty /tmp: what the image put there is gone.
mkdir -p /tmp/nginx
sed "s/listen PORT;/listen ${PORT:-10000};/" /app/nginx.conf > /tmp/nginx/nginx.conf
exec nginx -c /tmp/nginx/nginx.conf -g "daemon off;"
