FROM node:24-bookworm-slim AS ui
WORKDIR /ui
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM nginx:alpine AS frontend
COPY --from=ui /ui/dist /usr/share/nginx/html
COPY infrastructure/nginx.conf /etc/nginx/conf.d/default.conf

FROM python:3.12-slim AS service
WORKDIR /srv/radar
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 MALLOC_ARENA_MAX=2 PORT=8000 DATABASE_URL=sqlite:////data/radar.db
COPY requirements.lock .
RUN pip install --no-cache-dir -r requirements.lock && useradd -m radar && mkdir /data && chown radar /data
COPY backend backend
COPY research_engine research_engine
COPY ai_engine ai_engine
COPY infrastructure infrastructure
COPY alembic.ini .
USER radar

FROM service AS worker
CMD ["celery","-A","backend.jobs:celery","worker","--concurrency=1","--without-gossip","--without-mingle","--without-heartbeat","-l","INFO"]
FROM service AS scheduler
CMD ["celery","-A","backend.jobs:celery","beat","-s","/tmp/beat","-l","INFO"]
FROM service AS api
COPY --from=ui /ui/dist frontend/dist
EXPOSE 8000
HEALTHCHECK --interval=60s --timeout=6s --start-period=60s CMD python -c "import urllib.request,os; urllib.request.urlopen('http://127.0.0.1:'+os.environ['PORT']+'/health', timeout=4)"
CMD ["python", "-m", "backend.serve"]

FROM api AS production
ENV APP_ENV=production SECURE_COOKIE=1 DATABASE_URL=""
