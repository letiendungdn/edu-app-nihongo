FROM python:3.12.8-slim AS dependencies
WORKDIR /app
ENV PIP_NO_CACHE_DIR=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1
RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*
COPY services/ml-service/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

FROM dependencies AS test
COPY services/ml-service/requirements-test.txt ./requirements-test.txt
RUN pip install --no-cache-dir -r requirements-test.txt
COPY services/ml-service/app ./app
COPY services/ml-service/tests ./tests
RUN python -m app.train --source synthetic --output /app/models/srs-model.joblib
RUN python -m pytest -q

FROM dependencies AS runtime
ENV HF_HOME=/app/model-cache \
    SRS_MODEL_PATH=/app/models/srs-model.joblib
COPY services/ml-service/app ./app
RUN python -m app.train --source synthetic --output "${SRS_MODEL_PATH}"
RUN groupadd --system --gid 10001 app \
    && useradd --system --uid 10001 --gid app --home-dir /app app \
    && mkdir -p /app/model-cache \
    && chown -R app:app /app
USER 10001:10001
EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=3s --retries=5 --start-period=20s \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=2)"
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
