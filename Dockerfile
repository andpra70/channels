FROM oven/bun:1

WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4000

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

COPY src/server ./src/server
COPY src/client/public ./src/client/public
COPY telegram2sms/telegram2sms.apk ./src/client/public/telegram2sms.apk

USER bun
EXPOSE 4000
CMD ["bun", "src/server/server.ts"]
