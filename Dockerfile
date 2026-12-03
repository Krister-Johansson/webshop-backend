# One image per app: docker build --build-arg APP=orders -t webshop-orders .
# APP is one of items, orders, customers, payments, deliveries, gateway.
FROM node:26-slim AS build
ARG APP
RUN npm install --global pnpm@12.23.0
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter "./packages/**" build
RUN if [ -f "apps/${APP}/prisma/schema.prisma" ]; then pnpm --filter "@webshop/${APP}" db:generate; fi
RUN pnpm --filter "@webshop/${APP}" build
RUN pnpm --filter "@webshop/${APP}" deploy --prod --legacy /out

FROM node:26-slim
ARG APP
ENV NODE_ENV=production \
    LOG_FORMAT=json \
    APP=${APP}
WORKDIR /app
COPY --from=build /out .
# Services with a database apply their migrations at start; MIGRATE_ON_START=false skips that
# when a job runs them instead. Prisma takes a lock, so replicas starting together are safe.
CMD ["sh", "-c", "if [ -f prisma/schema.prisma ] && [ \"${MIGRATE_ON_START:-true}\" = true ]; then node_modules/.bin/prisma migrate deploy; fi; exec node dist/main.js"]
