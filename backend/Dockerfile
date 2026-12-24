FROM node:22-alpine AS builder

WORKDIR /app
COPY package*.json ./
RUN npm ci

COPY tsconfig*.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev && npm install --no-save sequelize-cli

COPY --chown=node:node .sequelizerc ./
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --chown=node:node src/infrastructure/database/config.cjs ./src/infrastructure/database/config.cjs
COPY --chown=node:node src/infrastructure/database/migrations ./src/infrastructure/database/migrations
COPY --chown=node:node src/infrastructure/database/seeders ./src/infrastructure/database/seeders

USER node
EXPOSE 5000
CMD ["node", "dist/server.js"]
