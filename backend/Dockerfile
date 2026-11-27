FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8000

WORKDIR /app

# Install runtime dependencies first cleanly
COPY requirements.txt .
RUN pip install --upgrade pip && \
    pip install -r requirements.txt

# Optional headless Chromium for Playwright browse tool; falls back cleanly to httpx+BS4 if omitted
ARG INSTALL_PLAYWRIGHT_BROWSER=0
RUN if [ "$INSTALL_PLAYWRIGHT_BROWSER" = "1" ]; then pip install playwright && playwright install --with-deps chromium; fi

COPY main.py astra_metrics.py ./

EXPOSE 8000

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
