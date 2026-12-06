# Build context: frontend/ (campushub-integration compose: context ../campushub-web-gateway/frontend)

# ---- Stage 1: build the Vite app ----
FROM node:24-alpine AS build
WORKDIR /app

# Vite embeds VITE_* variables into the bundle at build time,
# so they must be present as ENV while `npm run build` runs.
ARG VITE_API_BASE_URL=http://localhost:8000
ARG VITE_WS_URL=ws://localhost:8080/ws
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_WS_URL=$VITE_WS_URL

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---- Stage 2: serve static files with nginx ----
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
