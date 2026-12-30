FROM node:22-alpine
WORKDIR /app

COPY package.json package-lock.json ./
COPY server/package.json ./server/
COPY client/package.json ./client/
RUN npm ci

COPY . .
RUN npm run build && mkdir -p /data

ENV NODE_ENV=production
ENV DB_PATH=/data/todo.db
# Render injects its own PORT at runtime; server/src/index.js reads process.env.PORT.
EXPOSE 3001

CMD ["npm", "start"]
