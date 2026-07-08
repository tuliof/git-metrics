# Multi-stage Bun-based image
FROM oven/bun:1 as base
WORKDIR /app
COPY package.json ./
RUN bun install
COPY src ./src
COPY README.md .
ENV PORT=8080
CMD ["bun", "run", "src/index.ts"]
