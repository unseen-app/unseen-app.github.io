# Релей на Render: бесплатно и без карты.
#
# Render собирает образ из этого файла. Контекст сборки — корень репозитория,
# поэтому файлы берутся из deno-relay/ и relay-metrics/, без копий.
FROM denoland/deno:alpine-2.9.9

WORKDIR /app
COPY deno-relay/main.ts deno-relay/cumulative-meter.mjs deno-relay/traffic-meter.mjs /app/
COPY relay-metrics/metrics-v3.mjs /relay-metrics/

# Deno пишет кеш типов: каталог должен быть доступен пользователю deno.
RUN mkdir -p /deno-dir && chown -R deno:deno /deno-dir /app /relay-metrics
ENV DENO_DIR=/deno-dir
USER deno

# Порт даёт сам Render в переменной PORT; main.ts её читает.
CMD ["run", "--no-lock", "--allow-net", "--allow-env", "/app/main.ts"]
