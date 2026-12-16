# Alternativa sem instalar Node: docker compose up --build
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
ENV PORT=3411 DB_PATH=/data/classificados.db
VOLUME /data
EXPOSE 3411
USER node
CMD ["node", "--no-warnings", "src/server.js"]
