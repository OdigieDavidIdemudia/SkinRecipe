FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

# MediaPipe's C bindings need the EGL/GLES/GL system libraries. Render's native
# Python image does not include them, so the API runs as this container.
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        libgles2 \
        libegl1 \
        libgl1 \
        libglib2.0-0 \
        libsm6 \
        libxext6 \
        libxrender1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY api/requirements.txt ./api/requirements.txt
RUN pip install --no-cache-dir -r api/requirements.txt

COPY api ./api
COPY scripts ./scripts
RUN python scripts/fetch_model.py \
    && useradd --create-home --uid 10001 appuser \
    && chown -R appuser:appuser /app

ENV PORT=8000 \
    HOME=/home/appuser
USER appuser
EXPOSE 8000

CMD ["sh", "-c", "uvicorn api.app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
