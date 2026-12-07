# The whole application in one small container, for Render's free plan
# (see render.yaml): nginx in front of the web app, Django and the AI service.
# Built from the repository root.

FROM node:20-bookworm-slim AS web
WORKDIR /web
COPY frontend-web/frontend-web/package*.json ./
RUN npm ci --legacy-peer-deps
COPY frontend-web/frontend-web/ ./
# Same origin: the browser calls /django and /ws on this very host.
ENV NEXT_PUBLIC_API_BASE_URL=/django NEXT_PUBLIC_UPLOADS=False NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM python:3.11-slim
ENV PYTHONUNBUFFERED=1 REDIS_URL="" UPLOADS=False NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends nginx-light \
    && rm -rf /var/lib/apt/lists/*
COPY --from=web /usr/local/bin/node /usr/local/bin/node

WORKDIR /app/backend
COPY backend/requirements-cloud.txt .
RUN pip install --no-cache-dir -r requirements-cloud.txt
COPY backend/ ./

WORKDIR /app/web
COPY --from=web /web/.next/standalone ./
COPY --from=web /web/.next/static ./.next/static
COPY --from=web /web/public ./public

WORKDIR /app
COPY deploy/nginx.conf deploy/start.sh ./
# Compiled once here instead of at every start: the free CPU is slow.
RUN python -m compileall -q backend && chmod +x start.sh \
    && useradd --system app && mkdir -p backend/media backend/staticfiles /tmp/nginx \
    && chown -R app backend/media backend/staticfiles /tmp/nginx
USER app

EXPOSE 10000
CMD ["./start.sh"]
