FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
EXPOSE 8082
CMD ["npx", "expo", "start", "--port", "8082", "--host", "lan"]
