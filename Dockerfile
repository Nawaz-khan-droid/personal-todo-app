# Multi-stage production build for Node.js 24 LTS (native .ts execution + static Vite SPA)
FROM node:24-alpine AS frontend-builder

WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci

COPY frontend ./frontend
RUN npm --workspace=frontend run build

FROM node:24-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV SERVE_STATIC=true
ENV PORT=5000

COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --omit=dev --ignore-scripts

COPY backend ./backend
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

RUN chown -R node:node /app
USER node

EXPOSE 5000
CMD ["node", "backend/src/server.ts"]
