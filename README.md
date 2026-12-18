# EventHub • Event booking and ticketing

Aayush Raj | Full Stack Development | December 2026

[Watch the narrated project walkthrough](docs/EventHub-Demo.mp4) · [Database schema](backend/schema.sql)

Organizers publish events and track reservations. Attendees discover events, review the total in INR and reserve up to five active tickets per event. The app records reservations without processing payments.

![Discovery page](docs/discover.png)

## Run on Windows

Install Node.js 22.12+ with npm and start the local PostgreSQL service. For the default postgres user on port 5432, extract the entire ZIP and double-click **START.cmd**. The first run needs internet for npm. Enter your local PostgreSQL password in the masked prompt. The launcher creates the eventhub database if missing, generates a JWT secret in backend/.env, runs the schema, adds seven sample events once and launches both servers. Keep both windows open. Stop them with Ctrl+C. For custom database settings use manual setup below.

Register an Organizer account, then log in and create an event. Use docs/banner.png for a sample upload. In a private browser window register and log in as an Attendee. Find the event, choose a quantity, review, confirm and download the ticket from My bookings. Refresh the organizer dashboard to see reservations. Sample listings belong to a separate system account with no published password.

## Manual setup

1. In pgAdmin create an empty database called eventhub. Open a terminal in backend and run `npm ci`.
2. Copy .env.example to .env inside backend. Set DATABASE_URL to your PostgreSQL connection URL, URL-encoding special characters in the password. Generate JWT_SECRET locally with `node -p "require('crypto').randomBytes(48).toString('hex')"`. Set PORT to 5000. Keep .env private.
3. Run `node setup.js --demo` to apply [schema.sql](backend/schema.sql) and seed the gallery. Omit --demo for an empty installation. Run `npm start`. Check http://localhost:5000/api/events for JSON.
4. In another terminal inside frontend run `npm ci` followed by `npm run dev`. Visit http://localhost:5173. If the API origin changes, set VITE_API_URL in frontend/.env to the new origin without /api or a trailing slash and restart Vite.
5. Run `npm run build` inside frontend to produce dist. Hosting requires a React Router fallback to index.html and persistent storage for backend/uploads.

## Architecture and consistency

React functional components use hooks and React Router. Express routes verify the JWT and required role, controllers validate input and ownership, and services handle PostgreSQL locking and booking transactions. Passwords use bcrypt with cost 12. Tokens expire after eight hours. Sign out and back in to refresh them.

- A user has one role and a unique lower-case email. Organizers own events via organizer_id. Attendees own bookings via user_id. Each booking references one event.
- The event stores total and remaining capacity with a database check. Each reservation locks its event with SELECT FOR UPDATE before checking time, status, active quantity and inventory. Concurrent requests wait for that same row. The decrement and booking insert commit together or roll back together.
- Bookings retain the original decimal total. The UI sends the reviewed unit price for comparison. The database calculates the total. Editing capacity preserves sold seats. Cancelling one active booking restores its seats once. Cancelling the event also closes every associated booking and removes the listing from discovery.
- Event times use timestamptz. Input and display use browser time. Discovery date bounds cover inclusive calendar dates in Asia/Kolkata. Detail pages poll every three seconds and refresh on confirmation. The listing polls every six seconds.
- Multer checks MIME type and file signatures for JPEG, PNG and WebP up to 5 MiB. The server stores generated filenames locally. Tickets are text receipts. Current database status determines validity.

## HTTP API

Prefix paths with /api. Protected calls use an Authorization header with Bearer followed by the token. Success returns `{"success":true,"data":...}`. Errors return `{"success":false,"error":"message"}`. Creation uses 201, other successful requests use 200. Errors include 400 for invalid fields, 401 for missing or invalid login, 403 for denied access, 404 for missing records, 409 for conflicts and 500 for unexpected failures.

| Method and path | Access | Input or result |
|---|---|---|
| POST /register | Public | name, email, password (8 characters minimum, 72 bytes maximum), role (organizer or attendee) |
| POST /login | Public | email and password yield user and token |
| GET /events | Public | q, category, from, to, min, max, page starting at 1. Returns total and up to six events |
| GET /events/:id | Public | Event details and availability |
| GET /organizer/events | Organizer | Own events |
| POST /events | Organizer | Publish an event |
| PUT /events/:id | Owner | Replace details, optionally update banner |
| DELETE /events/:id | Owner | Cancel event and bookings |
| GET /events/:id/attendees | Owner | Booking status, quantities, totals and attendee details |
| POST /events/:id/bookings | Attendee | Integer quantity 1–5 and optional price as decimal string |
| GET /bookings | Attendee | Own history with event details |
| DELETE /bookings/:id | Booking owner | Cancel an upcoming reservation |

Send JSON or use multipart/form-data for event uploads. Event fields are title, description, venue, category, starts_at (future ISO timestamp with offset), price, total_seats and optional banner file. Omitting the file keeps the previous image on edit.

## Verification

With the API running against a local development database, use a new terminal in backend and run `npm test`. The Node test runner creates temporary accounts and events, checks permissions, invalid uploads, simultaneous last-seat requests, cancellation, ticket caps, capacity edits, totals and past events, then removes the fixtures. Use the same .env as the server.

## Screenshots

![Organizer form](docs/create.png)
![Combined search filters](docs/filters.png)
![Reviewing two tickets](docs/review.png)
![Attendee history](docs/bookings.png)
![Owner view](docs/attendees.png)

[Mobile discovery](docs/mobile.png) · [Organizer studio](docs/studio.png) · [Event details](docs/detail.png)
