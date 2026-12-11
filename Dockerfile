FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
# config.json + data/ live in /home-dir (mounted by start.sh)
CMD ["node", "--disable-warning=ExperimentalWarning", "dist/server/index.js", "--home", "/home-dir"]
