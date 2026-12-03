# 1. Aşama: derleme
FROM node:24-alpine AS build
WORKDIR /app

# Bağımlılıklar (package dosyaları değişmezse bu adım önbellekten gelir)
COPY gateway/package.json gateway/package-lock.json gateway/
RUN cd gateway && npm ci

# Kod ve ortak tipler
COPY gateway gateway
COPY shared shared
RUN cd gateway && npm run build && npm prune --omit=dev

# 2. Aşama: çalıştırma
FROM node:24-alpine
WORKDIR /app/gateway
ENV NODE_ENV=production
COPY --from=build /app/gateway/node_modules ./node_modules
COPY --from=build /app/gateway/dist ./dist
COPY --from=build /app/gateway/package.json ./package.json
USER node
EXPOSE 8000
CMD ["node", "dist/gateway/src/index.js"]