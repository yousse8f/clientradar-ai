FROM node:24-bookworm-slim AS ui
WORKDIR /ui
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM nginx:alpine AS frontend
COPY --from=ui /ui/dist /usr/share/nginx/html
COPY infrastructure/nginx.conf /etc/nginx/conf.d/default.conf

FROM python:3.12-slim AS service
WORKDIR /srv/radar
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8000 DATABASE_URL=sqlite:////data/radar.db
COPY requirements.lock .
RUN pip install --no-cache-dir -r requirements.lock && useradd -m radar && mkdir /data && chown radar /data
COPY backend backend
COPY research_engine research_engine
COPY ai_engine ai_engine
COPY infrastructure infrastructure
COPY alembic.ini .
USER radar

FROM service AS worker
CMD ["celery","-A","backend.jobs:celery","worker","--concurrency=1","-l","INFO"]
FROM service AS scheduler
CMD ["celery","-A","backend.jobs:celery","beat","-s","/tmp/beat","-l","INFO"]
FROM service AS api
COPY --from=ui /ui/dist frontend/dist
EXPOSE 8000
HEALTHCHECK CMD python -c "import urllib.request,os; urllib.request.urlopen('http://127.0.0.1:'+os.environ['PORT']+'/ready', timeout=4)"
CMD ["sh","-ec","alembic upgrade head && python -m backend.bootstrap && exec uvicorn backend.main:app --host 0.0.0.0 --port $PORT"]
