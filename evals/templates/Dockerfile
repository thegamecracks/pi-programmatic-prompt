FROM oven/bun:1.5.0

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl git \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package/ /opt/pi-programmatic-prompt/
RUN cd /opt/pi-programmatic-prompt && bun install --frozen-lockfile

COPY agent/ /root/.pi/agent/
COPY workspace/ /app/
