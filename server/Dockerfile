FROM node:20-alpine
WORKDIR /app
COPY server.js server-store.js data.js package.json ./
ENV PORT=4310 DATA_DIR=/data
VOLUME ["/data"]
EXPOSE 4310
CMD ["node", "server.js"]
