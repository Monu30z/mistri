# Mistri: hire trusted local workers

A MERN app where **workers** (plumbers, electricians, carpenters, painters...) create a profile, **customers** search, book and pay them, chat live, and leave reviews.

| Need | How it is built |
|---|---|
| Register and sign in | JWT auth, bcrypt (cost 12), two roles: `customer` and `worker`, login rate limit |
| Find and hire | Search by trade, city, skill, rating and price. Booking flow with a strict status machine |
| Payment gateway | **Razorpay** orders, HMAC signature check, webhook safety net. Built-in DEMO mode with no keys |
| Reviews | Only the customer of a *completed* job can review it, once. Rating average is recomputed on the server |
| Live chat | **Socket.IO (WebSocket)**: saved messages, typing, online status, "Seen", unread badges |
| Animation | **GSAP** (hero timeline, ScrollTrigger line + counters) and **Three.js** (meshing gears hero) |
| Responsive | Mobile-first CSS with phone, tablet and desktop breakpoints. Respects `prefers-reduced-motion` |

## Run it

You need Node 18.18+ and MongoDB (local, or a free MongoDB Atlas URI).

```bash
npm run install:all            # installs root, server and client
cp server/.env.example server/.env
# edit server/.env: set MONGO_URI and a long random JWT_SECRET
npm run seed                   # optional: 12 demo workers, 3 demo customers, reviews
npm run dev                    # API on :5000, website on http://localhost:5173
```

Demo logins (after `npm run seed`), password `Password@123` for all:
`asha@demo.mistri.dev` (customer), `rohit@demo.mistri.dev` (customer), `ramesh@demo.mistri.dev` (plumber), `imran@demo.mistri.dev` (electrician).

Try the whole loop with two browsers (one normal, one private window): customer books Ramesh, Ramesh accepts, customer pays, both chat, Ramesh marks it done, customer reviews.

### Payments
- **No Razorpay keys (default in development):** DEMO mode. "Pay" records a fake payment so you can test the full flow. No money moves. This is disabled automatically when `NODE_ENV=production`.
- **Real payments:** put `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` (use *test* keys first) in `server/.env`. Optional webhook: point Razorpay to `https://YOUR-DOMAIN/api/payments/webhook` and set `RAZORPAY_WEBHOOK_SECRET`.

### Deploy as one service
```bash
npm run build          # builds client/dist
NODE_ENV=production npm start   # Express serves API, WebSocket and the built site together
```
Works on Render, Railway, a VPS, etc. Set the env vars from `.env.example` on the host.

## Job flow

```
customer sends request -> pending
   worker accepts      -> accepted   (worker declines -> rejected, customer cancels -> cancelled)
   customer pays       -> paid       (Razorpay order + signature verified on the server)
   worker marks done   -> completed
   customer reviews    -> rating shown on the worker profile
```
The price is always `hourlyRate x hours`, calculated on the server. Every status change is an atomic update that checks the current status, so double clicks and races cannot skip a step.

## Project layout

```
server/src
  app.js, index.js        Express setup (helmet CSP, CORS, rate limits), startup
  socket.js               WebSocket chat (auth, rooms, typing, presence, read receipts)
  models/                 User, Booking, Review, Conversation, Message
  routes/                 auth, workers, meta, bookings, payments, reviews, chat
  seed.js                 demo data
client/src
  pages/                  Home, Workers, WorkerDetail, Login, Register, Dashboard, Chat, Profile
  components/             Hero3D (Three.js), Navbar, WorkerCard, Stars, Modal ...
  context/                Auth, Socket (one connection per user), Toast
  lib/motion.js           GSAP setup + reduced-motion aware hook
```

## API summary

| Method and path | Who | What |
|---|---|---|
| `POST /api/auth/register`, `/login` | public | create account, sign in |
| `GET/PATCH /api/auth/me` | signed in | profile |
| `GET /api/workers`, `/api/workers/:id` | public | search, profile with reviews (email/phone hidden) |
| `POST /api/bookings` | customer | send job request |
| `GET /api/bookings/mine` | both | my jobs |
| `PATCH /api/bookings/:id/status` | both | `accept`, `reject`, `complete`, `cancel` (role checked) |
| `POST /api/payments/order`, `/verify` | customer | Razorpay order, verify payment |
| `POST /api/reviews` | customer | review a completed job |
| `GET /api/chat/conversations`, `/unread`, `/with/:id` | signed in | inbox, badge, history |

WebSocket events: `message:send`, `message:new`, `message:read`, `messages:read`, `typing`, `presence`, `presence:query`, `booking:update`.

## Before you go live (honest checklist)
1. **Payouts.** Right now the customer pays the platform account. Paying workers out, taking a commission and issuing refunds needs Razorpay Route or manual payouts, plus a refund path for paid jobs that are cancelled.
2. **Token storage.** The JWT lives in `localStorage` for simplicity. For stricter security move it to an httpOnly cookie (and read it in the socket handshake).
3. **Trust and safety.** Add worker verification (ID/KYC), profile photos (upload to S3 or Cloudinary), email or OTP verification, and a report/block option in chat.
4. **Scale.** Search uses regex filters, fine for thousands of workers. Add a MongoDB text/Atlas Search index and geo queries ("near me") next. For more than one server instance add the Socket.IO Redis adapter.
5. **Tests and monitoring.** Add API tests (Jest + supertest) and error tracking (Sentry).
