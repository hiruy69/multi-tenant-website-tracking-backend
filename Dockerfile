# builder (install ALL dependencies and build)
FROM node:22.13-alpine AS builder

RUN corepack enable

WORKDIR /app

COPY package.json yarn.lock ./
COPY prisma ./prisma/

RUN yarn install --frozen-lockfile

COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src/

RUN npx prisma generate
RUN yarn build

# deps (production dependencies only)
FROM node:22.13-alpine AS deps

RUN corepack enable

WORKDIR /app

COPY package.json yarn.lock ./
COPY prisma ./prisma/

RUN yarn install --frozen-lockfile --production
RUN npx prisma generate

# API Nest.js API server
FROM node:22.13-alpine AS api

ENV NODE_ENV=production
USER node
WORKDIR /app

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --from=builder --chown=node:node /app/prisma ./prisma
COPY --chown=node:node package.json ./

CMD ["node", "dist/src/main.js"]

# worker SQS consumer
FROM node:22.13-alpine AS worker

RUN npm install -g pm2

ENV NODE_ENV=production
USER node
WORKDIR /app

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --from=builder --chown=node:node /app/prisma ./prisma
COPY --chown=node:node package.json ecosystem.config.cjs ./

CMD ["pm2-runtime", "ecosystem.config.cjs"]

# migrator (runs prisma migrate deploy at runtime, then exits)
FROM node:22.13-alpine AS migrator

WORKDIR /app

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/tsconfig.json ./
COPY package.json ./

CMD ["sh", "-c", "npx prisma migrate deploy && npx prisma db seed"]
