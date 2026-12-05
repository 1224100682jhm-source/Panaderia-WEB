FROM node:26-alpine

WORKDIR /app

COPY --chown=node:node package.json package-lock.json ./
RUN npm ci && chown -R node:node /app

COPY --chown=node:node . .

ENV NODE_ENV=development
EXPOSE 3000

USER node

CMD ["node", "src/server.js"]
