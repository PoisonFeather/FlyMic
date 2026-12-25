FROM node:26-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm install --omit=dev
COPY server ./server
COPY public ./public
COPY scripts ./scripts
ENV NODE_ENV=production PORT=8901 FLYMIC_DATA_DIR=/app/data
EXPOSE 8901
CMD ["node", "server/index.mjs"]
