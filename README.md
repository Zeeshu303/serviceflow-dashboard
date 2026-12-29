# ServiceFlow | Field operations dashboard

A working full-stack portfolio demo for a fictional field-service company. It replaces the scattered work-order spreadsheet with a single operations workspace for monitoring assignments, customer records, and service completion.

![ServiceFlow operations overview](docs/overview.png)

## What it does

- **Operations overview:** live counts for open and urgent work, today's assignments, overdue orders, completed work over the last seven days, and completed order value.
- **Work orders:** searchable, filterable, sortable and paginated. Create, update or delete an order; select its client, service, technician, due date, priority and status.
- **Clients:** add or edit an account, search the directory, and inspect real order counts and completed-order values.
- **Activity & status charts:** computed from database records, not hard-coded chart data.
- **Persistent storage:** SQLite automatically initializes with fictional sample data. Edits survive page reloads and server restarts.
- **Responsive UX:** desktop and mobile views, keyboard-operable forms and navigation, validation, loading states, empty states, error messages and confirmation before deletion.

## Stack

| Layer | Tools |
| --- | --- |
| Frontend | React 19, Vite, CSS, Lucide icons |
| API | Express 5, Node.js |
| Storage | Node's built-in SQLite module, relational schema and indexed queries |
| Tests | Node test runner, HTTP integration tests |
| Deployment | Local development or a production build served by Express |

The repository has no cloud-service dependency, API key, account or external image requirement.

## Run locally

Requires **Node.js 22.13+** (tested on Node 24.24.0) and npm.

```bash
npm ci
npm run dev
```

Open **http://127.0.0.1:5173**. Vite forwards API requests to the local Express server at port 4173.

For a production build:

```bash
npm run build
npm start
```

Open **http://127.0.0.1:4173**. The server serves the bundled frontend and API from the same origin. Set `PORT`, `HOST` (defaults to loopback), or `DATABASE_PATH` if needed. The default database lives at `data/serviceflow.sqlite`, excluded from Git. Use a new database path to initialize a fresh set of sample records.

## Quality checks

```bash
npm test
npm run build
# or both
npm run check
```

The integration suite covers seeded joins, work-order creation and completion, filtering, deletion, metric updates, invalid inputs, client creation/editing, duplicate-client handling and database persistence across reopen. The production build was also checked in a separate local headless Chromium session; screenshots below are from that running app.

## Screens

### Work orders

![Work orders, filtered by status](docs/work-orders.png)

### Client editing

![Client directory with editing dialog](docs/client-edit.png)

### Mobile

<img src="docs/mobile.png" alt="Mobile operations overview" width="360" />

## Architecture

```text
src/
  main.jsx        React routes, charts, filters, forms and API interactions
  styles.css      Responsive dashboard design
server/
  index.js        Express entry point and static production hosting
  api.js          REST routes, validation, serialization and error handling
  db.js           SQLite schema, seed records and database initialization
test/
  api.test.js     Real HTTP and persistence integration tests
scripts/
  dev.mjs         Local dev process runner
docs/
  *.png           Screenshots of the tested app
```

### API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/meta` | Supported statuses, services, technicians and today's UTC date |
| GET | `/api/overview` | Live aggregate metrics and activity |
| GET | `/api/orders?search=&status=&priority=&service=` | Filter work orders |
| GET | `/api/orders/:id` | Read an order |
| POST | `/api/orders` | Create an order |
| PATCH | `/api/orders/:id` | Update an order |
| DELETE | `/api/orders/:id` | Delete an order |
| GET | `/api/clients` | List clients with aggregate order stats |
| POST | `/api/clients` | Create a client |
| PATCH | `/api/clients/:id` | Update a client |

Amounts are stored as integers in cents. SQL parameters are bound rather than interpolated, and API inputs are validated against domain rules. Client references are enforced by foreign keys. Dates are represented as ISO calendar dates and demo metrics use UTC for consistency.

## Scope and limitations

This is a single-user local demonstration, built with AI assistance to demonstrate UI, API and data-model design. It is not client work, does not use real customer data, and is not a production-ready multi-tenant service. Before internet-facing deployment, add authentication, authorization, auditing, backups, production rate limiting, and appropriate operational controls. The technician list is intentionally fixed for the demo; completed order value is not proof of cash received.

## Live Netlify demo

Netlify serves the Vite build and the Node.js API through a function at `/api/*`. It uses an isolated, randomly identified browser workspace and conditional Netlify Blobs writes to persist a SQLite database snapshot across functions and deployments. Refreshes preserve changes in the same browser; clearing browser storage or using another browser starts a fresh workspace. The standard self-hosted Express and SQLite commands remain unchanged. No actual customer data should be entered; this deliberately limited fictional portfolio demo is not an authenticated production service. Follow Netlify's published usage limits. No paid database or external credentials are required for the demo configuration.
