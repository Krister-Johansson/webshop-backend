# Webshop backend

Five NestJS services and a gateway for a demo webshop. Each service is an Apollo Federation 2 subgraph (code first) with its own Postgres database through Prisma 7. The services talk to each other only through Azure Event Hubs; they never call each other over HTTP. Hive Gateway composes the subgraphs into one supergraph, which the shop and the admin panel in `../webshop-frontend` call. There is no sign-in anywhere. The workspace rules and the local infrastructure are in `../AGENTS.md` and `../docker-compose.yml`.

## Commands

Run them in this folder. Start the infrastructure first (`docker compose up -d` in `..`).

| Task                                            | Command                                                           |
| ----------------------------------------------- | ----------------------------------------------------------------- |
| Install                                         | `pnpm install`                                                    |
| Generate the Prisma clients                     | `pnpm db:generate`                                                |
| Apply migrations                                | `pnpm db:migrate`                                                 |
| Seed items and customers                        | `pnpm db:seed`                                                    |
| New migration in one service                    | `pnpm --filter @webshop/<service> db:migrate:dev --name <change>` |
| Run everything (watch)                          | `pnpm dev`                                                        |
| Write `supergraph.graphql` and `schema.graphql` | `pnpm compose` (the subgraphs must be running)                    |
| Lint and format check                           | `pnpm lint`                                                       |
| Fix lint and format                             | `pnpm lint:fix`                                                   |
| Type check                                      | `pnpm typecheck`                                                  |
| Unit tests                                      | `pnpm test`                                                       |
| Build                                           | `pnpm build`                                                      |
| Image for one app                               | `docker build --build-arg APP=<app> -t webshop-<app> .`           |

Before you call a change done, run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build`. When a GraphQL type changes, run the services, then `pnpm compose`, and commit `schema.graphql` and `supergraph.graphql` with the change. The frontend copies `schema.graphql` with its own `pnpm schema`.

## Layout

| Path                                   | What it holds                                                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/items` (port 4001)               | `Item` (`@key id`): catalog, price, stock, and `reserved` and `available` from the reservations. Mutations `createItem`, `updateItem`, `setItemStock`. `stock/` keeps reservations in step with the order and payment events. At start it publishes `ItemUpserted` for every item, so orders always has the whole catalog. `imageUrl` is a path the frontends serve; the seed sets `/images/items/<sku in lower case>.jpg`. |
| `apps/orders` (port 4002)              | `Order` (`@key id`): checkout (`placeOrder`) and the admin's actions (`acceptOrder`, `cancelOrder`, `markLineOutOfStock`, `refundOrder`, `refundLine`). Adds `Customer.orders`; `OrderLine.item` points at items. `order-rules.ts` holds what the admin may do in each state; `allowedActions` on orders and lines exposes it to the UI. `catalog/` keeps the copy of names and prices that checkout reads.                 |
| `apps/customers` (port 4003)           | `Customer` (`@key id`): name, email, address. `createCustomer`. No events.                                                                                                                                                                                                                                                                                                                                                  |
| `apps/payments` (port 4004)            | `Payment` (`@key id`) with its refunds. Adds `Order.payment` and `Order.payments`. The card provider is simulated in `payment-rules.ts`.                                                                                                                                                                                                                                                                                    |
| `apps/deliveries` (port 4005)          | `Delivery` (`@key id`) with tracking number and carrier. Adds `Order.delivery`. `markDelivered`.                                                                                                                                                                                                                                                                                                                            |
| `apps/gateway` (port 4000)             | Hive Gateway runtime. It reads `_service { sdl }` from every subgraph in `SUBGRAPHS`, composes with `@theguild/federation-composition` and serves `/graphql` (GraphiQL in the browser). It composes again every `POLL_INTERVAL_MS` and keeps the last good supergraph when composition fails.                                                                                                                               |
| `packages/events`                      | `@webshop/events`: every event's zod schema and hub (`contracts.ts`), `EventBus` (publish, `on`, consumers) and `EventsModule.forRoot`.                                                                                                                                                                                                                                                                                     |
| `packages/service-kit`                 | `@webshop/service-kit`: `bootstrap`, `subgraphModule` (the federation driver), `HealthController` and `env` helpers.                                                                                                                                                                                                                                                                                                        |
| `apps/*/prisma/`                       | Each service's schema, migrations and seed. `src/generated/` is Prisma output and is gitignored.                                                                                                                                                                                                                                                                                                                            |
| `apps/*/src/prisma/`                   | `PrismaService`, `/health` (answers once the database does) and `PrismaInbox`.                                                                                                                                                                                                                                                                                                                                              |
| `eventhubs/Config.json`                | The Event Hubs emulator's hubs and consumer groups. `../docker-compose.yml` mounts it.                                                                                                                                                                                                                                                                                                                                      |
| `postgres/init.sql`                    | Creates one database per service in the local Postgres.                                                                                                                                                                                                                                                                                                                                                                     |
| `schema.graphql`, `supergraph.graphql` | Written by `pnpm compose`. The client schema and the composed supergraph.                                                                                                                                                                                                                                                                                                                                                   |
| `Dockerfile`                           | One multi-stage file for every app (`--build-arg APP=...`). The image runs `prisma migrate deploy` at start unless `MIGRATE_ON_START=false`, then `node dist/main.js`, with JSON logs.                                                                                                                                                                                                                                      |

## Events

Each service publishes only to the hub with its own name and reads other hubs with a consumer group named after itself. The partition key is the order ID (the item ID for item events), so the events about one order stay in order.

| Event                 | Hub        | Published when                                                                       | Read by                                                                                         |
| --------------------- | ---------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `ItemUpserted`        | items      | An item is created or changed, and for every item at start                           | orders: name and price copy                                                                     |
| `OrderPlaced`         | orders     | Checkout                                                                             | items: reserves stock; deliveries: keeps the address                                            |
| `OrderAccepted`       | orders     | The admin accepts                                                                    | payments: reserves the amount on the card                                                       |
| `OrderCancelled`      | orders     | The admin cancels                                                                    | items: releases reservations; payments: releases reserved money; deliveries: cancels the parcel |
| `OrderLineOutOfStock` | orders     | The admin marks a line out of stock                                                  | items: sets the item's stock to 0                                                               |
| `RefundRequested`     | orders     | The admin refunds a shipped order or a line, or a capture lands on a cancelled order | payments: pays it back                                                                          |
| `PaymentAuthorized`   | payments   | The amount is reserved                                                               | orders: PAYMENT_RESERVED; deliveries: books the parcel                                          |
| `PaymentFailed`       | payments   | The card declined the reservation                                                    | orders: PAYMENT_FAILED                                                                          |
| `PaymentCompleted`    | payments   | The reserved money is captured, after `DeliveryCreated`                              | orders: `paymentCaptured`; items: commits stock                                                 |
| `PaymentReleased`     | payments   | The reserved money went back, after `DeliveryFailed` or `OrderCancelled`             | orders: history                                                                                 |
| `RefundCompleted`     | payments   | A refund was paid                                                                    | orders: marks the lines refunded; items: returns them to stock                                  |
| `DeliveryCreated`     | deliveries | The parcel is booked                                                                 | orders: stores the tracking number, SHIPPED; payments: captures                                 |
| `DeliveryFailed`      | deliveries | The carrier does not serve the address (`DELIVERY_COUNTRIES`)                        | orders: DELIVERY_FAILED; payments: releases the reserved money                                  |
| `DeliveryDelivered`   | deliveries | The admin marks it delivered                                                         | orders: DELIVERED                                                                               |

The money moves in two steps. Accepting an order only reserves it (payment AUTHORIZED). Payments takes it (COMPLETED) once deliveries has booked the parcel and sent the tracking number. When the parcel cannot be booked, or the admin cancels before that, payments gives the reservation back (RELEASED), so the customer never pays for an order that does not ship.

An order goes PLACED, ACCEPTED, PAYMENT_RESERVED, SHIPPED and DELIVERED. It waits in PAYMENT_FAILED or DELIVERY_FAILED, where the admin can accept it again (a new reservation and a new booking) or cancel it, and it can end CANCELLED or REFUNDED (every line refunded or out of stock). The admin can cancel until the parcel is booked, mark lines out of stock while no money is reserved, and refund once the money is captured (`paymentCaptured`). A line is ACTIVE, OUT_OF_STOCK, REFUND_PENDING or REFUNDED. An item's reservation goes RESERVED, then COMMITTED when the payment is captured (stock goes down), RELEASED when the order is cancelled or the line goes out of stock, and RETURNED when a captured line is refunded (stock goes back up).

The demo has two ways to fail on purpose: an order above `PAYMENT_LIMIT_CENTS` (the expedition tent) ends in PAYMENT_FAILED, and an address outside `DELIVERY_COUNTRIES` (for example US) ends in DELIVERY_FAILED with the money released.

The bus delivers each event at least once. Every service with a consumer records handled event IDs in its `ProcessedEvent` table (the inbox) and skips repeats. A handler that throws is tried three times, then the event is logged as dropped. Checkpoints and partition ownership live in Azurite blob storage, so two replicas of a service share the partitions. An event goes out after the database change commits, without an outbox: if publishing fails, the mutation returns an error and the change stays.

Log lines name each event with `correlationId` (the order) and `eventId`: `Published <type> to <hub> ...` and `Received <type> from <hub> ...`.

## Conventions

- One folder per feature under `src/` with its module, model, resolver, service and specs.
- ESM project: relative imports end in `.js` in the Nest apps. The gateway and the packages' tests run as TypeScript in Node and import `.ts`.
- Rules that decide what may happen (order actions, reservation moves, the payment provider) are plain functions in `*-rules.ts` files with unit tests.
- A type another subgraph owns is declared with `@key(fields: "id")` and only the fields this service adds, as `Customer` in orders or `Order` in payments. Value types get service-specific names (`ShippingAddress`, `DeliveryAddress`, `PaymentRefund`), so the subgraphs never define one type differently.
- A new event goes in `packages/events/src/contracts.ts` with its hub. A new consumer group goes in `eventhubs/Config.json`; restart the emulator after changing it.
- Change a database with `db:migrate:dev`. Never edit an applied migration.
- Services never import from each other. Biome blocks it; share contracts through `@webshop/events`.
- Throw Nest exceptions with messages a person can act on.
- Nothing in this repository, its commit messages or pull requests names the coding assistant used to write it.

## Environment

Every variable has a local default, so `pnpm dev` needs no `.env`. Each app's `.env.example` lists its variables.

| Variable                       | Where                   | Meaning                                                                                                                            |
| ------------------------------ | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`                         | all                     | Listen port. Defaults 4000 to 4005.                                                                                                |
| `DATABASE_URL`                 | services                | The service's database. Default `postgresql://postgres:docker@localhost:5436/<service>`.                                           |
| `EVENTHUBS_CONNECTION_STRING`  | services with events    | Default: the local emulator. In a container on the compose network use `Endpoint=sb://eventhubs;...;UseDevelopmentEmulator=true;`. |
| `STORAGE_CONNECTION_STRING`    | services with consumers | Blob storage for checkpoints. Default `UseDevelopmentStorage=true` (Azurite on localhost).                                         |
| `CHECKPOINT_CONTAINER`         | services with consumers | Blob container for checkpoints. Default `checkpoints`.                                                                             |
| `LOG_FORMAT`                   | services                | `json` writes one JSON object per line. The Docker image sets it.                                                                  |
| `PAYMENT_LIMIT_CENTS`          | payments                | Charges above this are declined. Default 1000000 (10 000 kr).                                                                      |
| `PAYMENT_DELAY_MS`             | payments                | How long a charge takes. Default 1500.                                                                                             |
| `CARRIER`, `DELIVERY_DELAY_MS` | deliveries              | The carrier name (default `Demo Post`) and how long booking takes (default 1000).                                                  |
| `SUBGRAPHS`                    | gateway                 | `name=url` pairs, comma separated. Defaults to the five services on localhost.                                                     |
| `POLL_INTERVAL_MS`             | gateway                 | How often the gateway composes again. Default 30000.                                                                               |
| `MIGRATE_ON_START`             | Docker image            | `false` skips `prisma migrate deploy` at start.                                                                                    |

## Dependency pins

- `graphql` stays on 16.x; `@nestjs/graphql` 14 and Apollo Server 5 need it.
- `typescript` stays on 6.x; `@nestjs/graphql` 14 supports 5.5 to 6.
- `prisma`, `@prisma/client` and `@prisma/adapter-pg` stay on stable 7.x.
- The gateway needs `@graphql-mesh/transport-http` next to `@graphql-hive/gateway-runtime`; the runtime loads it by name when it first calls a subgraph.
