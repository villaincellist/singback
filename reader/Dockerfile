# SingBack score reader. Runs on any Docker host, for example a free Hugging Face Space (Docker SDK).
FROM python:3.12-slim
RUN useradd -m -u 1000 user
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
# Download the reading models into the image so the first photo is not slow
RUN homr --init
USER user
ENV HOME=/home/user PATH=/home/user/.local/bin:$PATH
COPY --chown=user service.py .
ENV PORT=7860
EXPOSE 7860
CMD ["sh", "-c", "uvicorn service:app --host 0.0.0.0 --port ${PORT}"]
