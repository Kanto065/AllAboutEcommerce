# AllAboutEcommerce

All About Craft BD online shop: React + Vite storefront and admin dashboard (`frontend/`), Express API (`backend/`),
PostgreSQL for data, MinIO for product images, Firebase for sign-in.

```
frontend/   React 18, Vite, Tailwind, TanStack Query, Firebase Auth
backend/    Express 5, pg, MinIO, Firebase ID-token checks (jose)
deploy/     Caddy site file for the VPS
docker-compose.yml   postgres + minio + api + web
```

## Run locally

Needs Node 20+ and a PostgreSQL and a MinIO server (Docker is easiest):

```sh
docker run -d --name allabout-pg -p 5432:5432 -e POSTGRES_USER=allabout -e POSTGRES_PASSWORD=allabout -e POSTGRES_DB=allabout postgres:16-alpine
docker run -d --name allabout-minio -p 9000:9000 -e MINIO_ROOT_USER=allabout -e MINIO_ROOT_PASSWORD=allabout-secret minio/minio server /data

cd backend  && cp .env.example .env && npm install && npm run dev     # http://localhost:5000
cd frontend && cp .env.example .env.local   # fill in the Firebase web config
npm install && npm run dev                                           # http://localhost:5173
```

The Vite dev server forwards `/api` and `/uploads` to the backend, so the frontend needs no API URL.

## How it fits together

- One site: the web app at `/`, the API at `/api/*`, images at `/uploads/<file>`. Image URLs are stored as
  relative `/uploads/...` paths, so moving to a new domain needs no data change.
- The frontend sends the signed-in user's Firebase ID token. The API checks it: shoppers can only read and change
  their own cart, wishlist and orders; product, category, banner, order-status and user-role changes need a user
  whose `role` is `admin` in the `users` table.
- Orders are placed in one database transaction. Stock is checked and decremented in the same step, so stock
  can't go negative and a failed order leaves nothing half-written.
- Each former MongoDB collection is a PostgreSQL table `(id, doc jsonb, created_at)`; the API returns the same
  JSON shapes as before.

## Deploy (shared VPS)

On the server in `/opt/allabout`:

```sh
cp .env.example .env                # set real passwords
# frontend/.env.production holds the VITE_* Firebase config used at build time
docker compose up -d --build
cp deploy/allabout.caddy /opt/caddy-sites.d/ && docker exec platform-caddy-1 caddy reload --config /etc/caddy/Caddyfile
```

Add the site's hostname to Firebase console > Authentication > Settings > Authorized domains, or Google and
Facebook sign-in will refuse to open.

## One-time data import from MongoDB

`backend/scripts/migrate-from-mongo.js` copies every MongoDB collection into PostgreSQL (keeping ids) and the old
`uploads/` folder into MinIO, rewriting `https://server.allaboutcraftbd.(shop|com)/uploads/` URLs to `/uploads/`.
Re-running it skips what is already there.
