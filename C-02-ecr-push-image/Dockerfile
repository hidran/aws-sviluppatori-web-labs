# Stage 1: preparazione dipendenze/artefatti di produzione
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json ./
# Se il progetto aggiunge dipendenze in futuro, usa: npm ci --omit=dev
COPY server.mjs ./

# Stage 2: immagine runtime minimale e sicura
FROM node:22-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV APP_ENV=aws-container
ENV APP_VERSION=1.0.0

COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/server.mjs ./server.mjs

# Esegui sempre il processo come utente non-root
USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Forma exec (array JSON): permette a Node.js di ricevere SIGTERM direttamente come PID 1
CMD ["node", "server.mjs"]
