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

COPY .sequelizerc ./
COPY --from=builder /app/dist ./dist
COPY src/infrastructure/database/config.cjs ./src/infrastructure/database/config.cjs
COPY src/infrastructure/database/migrations ./src/infrastructure/database/migrations
COPY src/infrastructure/database/seeders ./src/infrastructure/database/seeders

EXPOSE 5000
CMD ["node", "dist/server.js"]
