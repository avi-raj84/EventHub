# EventHub — Event Booking & Ticketing System
React + Express + PostgreSQL internship project. Organizer and attendee roles; JWT and bcryptjs (bcrypt-compatible hashing). INR display is a design choice; booking is a reservation, not a payment gateway.

## Local setup (Windows)
1. Install Node.js 20+ and PostgreSQL. In pgAdmin create database `eventhub`, open its Query Tool, and execute `backend/schema.sql`.
2. Open this folder in VS Code. In a terminal run `cd backend`, `npm install`, then `Copy-Item .env.example .env` (PowerShell). Edit `.env` with your actual PostgreSQL password and a long random JWT secret. Run `npm start`.
3. In a second terminal from the project root run `cd frontend`, `npm install`, `npm run dev`. Open the URL Vite prints.
4. Register an organizer and an attendee with different emails. Create a future event as organizer, then log in as attendee to book it.

## Environment
Backend: DATABASE_URL, JWT_SECRET, PORT (5000). Frontend optional VITE_API_URL (default http://localhost:5000). Never commit actual .env. Local uploads are stored in backend/uploads.

## API (prefix /api)
| Method | Path | Access |
|---|---|---|
| POST | /register, /login | Public |
| GET | /events, /events/:id | Public |
| GET | /organizer/events | Organizer |
| POST | /events | Organizer |
| PUT, DELETE | /events/:id | Owner |
| GET | /events/:id/attendees | Owner |
| POST | /events/:id/bookings | Attendee |
| GET | /bookings | Attendee |
| DELETE | /bookings/:id | Booking owner |

Event search query: q, category, from, to, min, max, page. Event creation/edit uses multipart form fields and optional banner. Booking body: {"quantity":1}. Responses: {success:true,data:...} or {success:false,error:...}.

## Database and concurrency
See backend/schema.sql. Users have many events and bookings; events have many bookings. All seat mutations lock the event row in a transaction before changing bookings and availability. Active bookings count toward the five-ticket limit. Cancelling a booking returns seats once; cancelling an event cancels all its bookings. Event detail polls every three seconds. Existing booking prices remain unchanged when event price is edited.

## Verification checklist (not yet executed against PostgreSQL)
- Register both roles; reject invalid credentials and duplicate email.
- Create, edit, filter, paginate and cancel events; reject invalid images and unauthorized access.
- Book tickets, reject more than five active tickets, cancel and verify seats return.
- Create an event with one seat; simultaneously book from two attendee accounts: exactly one should succeed.
- Cancel event and verify all bookings are cancelled; reject past events.

## Screenshots and demo
Add actual screenshots after local execution: homepage, organizer, event detail, bookings. Record a 3–5 minute demo: login as organizer, create/edit event and upload banner; login as attendee, search/filter, book and cancel; show attendee list and event cancellation. Publish repository and video links via Lark. Make meaningful Git commits as you review and improve the code; do not fabricate prior history.
