FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages ./packages
COPY services ./services
RUN npm ci
WORKDIR /app/services
RUN npm run prisma:generate -w @edu/nihongo-services
RUN npm run build:payment -w @edu/nihongo-services
WORKDIR /app
RUN npm prune --omit=dev

FROM node:22-alpine AS runner
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
WORKDIR /app/services
ENV NODE_ENV=production
ENV NODE_PATH=/app/node_modules
COPY --from=builder /app/node_modules /app/node_modules
COPY --from=builder /app/services/node_modules ./node_modules
COPY --from=builder /app/services/dist ./dist
COPY --from=builder /app/packages /app/packages
RUN rm -rf node_modules/@prisma/client \
    && mkdir -p node_modules/@prisma \
    && ln -sfn /app/packages/prisma-nihongo/generated/client node_modules/@prisma/client
USER node
EXPOSE 3001
CMD ["node", "dist/apps/payment-service/services/payment-service/src/main.js"]
