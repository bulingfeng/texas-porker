FROM node:24-bookworm-slim AS api
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund && mkdir -p /app/data && chown node:node /app/data
COPY tsconfig.json ./
COPY server ./server
USER node
CMD ["npm","run","api"]

FROM node:24-bookworm-slim AS rooms
WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --chown=node:node frontend/server.js frontend/room-service.js frontend/game.js frontend/rooms.js frontend/access-control.js frontend/accounts.js frontend/model-agent.js frontend/training.js ./
COPY --chown=node:node admin-web /admin-web
RUN mkdir -p /app/data && chown node:node /app/data && chmod 700 /app/data
USER node
CMD ["node","server.js"]

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ .
RUN npm run build

FROM nginx:alpine AS web
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
