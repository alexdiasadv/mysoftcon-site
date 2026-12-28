FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY editorial/backend/requirements.txt .
RUN pip install --no-cache-dir --disable-pip-version-check -r requirements.txt && mkdir /data && chown 10001:10001 /data && chmod 700 /data
COPY editorial/backend/ ./
COPY caderno ./caderno
USER 10001:10001
RUN python test_panel.py
EXPOSE 8000
CMD ["python","-m","uvicorn","main:app","--host","0.0.0.0","--port","8000","--no-proxy-headers","--no-access-log","--limit-concurrency","32"]
