FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git && rm -rf /var/lib/apt/lists/* && npm install -g @openai/codex && codex --version && codex app-server --help > /dev/null
ENV CODEX_HOME=/home/node/.codex
RUN mkdir -p /home/node/.codex /work && chown node:node /home/node/.codex /work
COPY schema.json /opt/schema.json
COPY catalog.mjs /opt/catalog.mjs
COPY bridge.mjs /opt/bridge.mjs
WORKDIR /work
USER node
CMD ["node","/opt/bridge.mjs"]
