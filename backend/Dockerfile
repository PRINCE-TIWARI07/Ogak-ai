# Generic Dockerfile for any backend service.
#
# Build from the `backend/` directory so the shared/ modules stay at the same
# relative path the services import them from:
#
#   docker build -f Dockerfile --build-arg SERVICE=gateway -t ogak-gateway .
#   docker build -f Dockerfile --build-arg SERVICE=services/auth -t ogak-auth .
#   docker build -f Dockerfile --build-arg SERVICE=services/chat -t ogak-chat .
#   docker build -f Dockerfile --build-arg SERVICE=services/agent -t ogak-agent .
FROM node:20-alpine

ARG SERVICE=gateway

ENV NODE_ENV=production

WORKDIR /app

# Install dependencies first so Docker can cache this layer.
COPY shared ./shared
COPY ${SERVICE}/package*.json ./${SERVICE}/
RUN cd ${SERVICE} && (npm ci --omit=dev || npm install --omit=dev)

# Application code (shared + selected service only).
COPY ${SERVICE} ./${SERVICE}

WORKDIR /app/${SERVICE}

# Services bind to PORT from the environment (defaults: 8000-8003).
EXPOSE 8000

CMD ["node", "index.js"]
