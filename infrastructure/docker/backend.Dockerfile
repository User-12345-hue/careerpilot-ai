FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npm install tsx
COPY . .
RUN mkdir -p /app/storage/resumes /app/data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://localhost:3000/api/v1/health || exit 1
CMD ["npx", "tsx", "server.ts"]
