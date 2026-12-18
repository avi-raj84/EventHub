import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { db, tx, lock, fail, upcoming } from "../services/db.js";
import { book, cancel } from "../services/booking.js";
const one = async (sql, args) => (await db.query(sql, args)).rows[0];
export async function register(r) {
  let { name, email, password, role } = r.body;
  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof email !== "string" ||
    !/^\S+@\S+\.\S+$/.test(email) ||
    typeof password !== "string" ||
    password.length < 8 ||
    Buffer.byteLength(password) > 72 ||
    !["organizer", "attendee"].includes(role)
  )
    fail(400, "Valid name, email, role and 8–72 character password required");
  return one(
    "INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id,name,email,role",
    [name.trim(), email.toLowerCase(), await bcrypt.hash(password, 12), role],
  );
}
export async function login(r) {
  const { email, password } = r.body;
  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    Buffer.byteLength(password) > 72
  )
    fail(400, "Email and password required");
  const u = await one("SELECT * FROM users WHERE email=$1", [
    email.toLowerCase(),
  ]);
  if (!u || !(await bcrypt.compare(password, u.password_hash)))
    fail(401, "Invalid credentials");
  const user = { id: u.id, name: u.name, role: u.role };
  return {
    user,
    token: jwt.sign(user, process.env.JWT_SECRET, { expiresIn: "8h" }),
  };
}
export async function list(r) {
  const {
    q = "",
    category = "",
    from = "",
    to = "",
    max = "",
    min = "",
    page = "1",
  } = r.query;
  if (
    Object.values(r.query).some((v) => typeof v !== "string") ||
    !/^\d{1,7}$/.test(page) ||
    [min, max].some((x) => x && !/^\d{1,9}(\.\d{1,2})?$/.test(x)) ||
    [from, to].some(
      (x) =>
        x &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(x) ||
          !Number.isFinite(Date.parse(x)) ||
          new Date(x).toISOString().slice(0, 10) !== x),
    ) ||
    (from && to && from > to) ||
    (min && max && +min > +max)
  )
    fail(400, "Check date and price ranges");
  const p = Number(page);
  if (
    !Number.isInteger(p) ||
    p < 1 ||
    [min, max].some(
      (v) => v !== "" && (!Number.isFinite(Number(v)) || Number(v) < 0),
    ) ||
    [from, to].some((v) => v && !Number.isFinite(Date.parse(v)))
  )
    fail(400, "Invalid filters");
  const args = [
    `%${q}%`,
    category,
    from || null,
    to || null,
    min || null,
    max || null,
  ];
  const where =
    "status='active' AND starts_at>now() AND title ILIKE $1 AND ($2='' OR lower(category)=lower($2)) AND ($3::timestamptz IS NULL OR starts_at >= $3) AND ($4::timestamptz IS NULL OR starts_at < $4::timestamptz + interval '1 day') AND ($5::numeric IS NULL OR price >= $5) AND ($6::numeric IS NULL OR price <= $6)";
  const total = Number(
    (await one(`SELECT count(*) AS n FROM events WHERE ${where}`, args)).n,
  );
  return {
    total,
    events: (
      await db.query(
        `SELECT * FROM events WHERE ${where} ORDER BY starts_at,id LIMIT 6 OFFSET $7`,
        [...args, (p - 1) * 6],
      )
    ).rows,
  };
}
export async function detail(r) {
  const e = await one("SELECT * FROM events WHERE id=$1", [r.params.id]);
  if (!e) fail(404, "Event not found");
  return e;
}
function fields(r) {
  const b = r.body;
  if (
    typeof b.starts_at !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T/.test(b.starts_at) ||
    !["number", "string"].includes(typeof b.price) ||
    !/^\d{1,9}(\.\d{1,2})?$/.test(b.price) ||
    !["number", "string"].includes(typeof b.total_seats) ||
    !/^\d{1,7}$/.test(b.total_seats)
  )
    fail(400, "Invalid date, price or capacity");
  const strings = ["title", "description", "venue", "category"];
  if (
    strings.some((k) => typeof b[k] !== "string" || !b[k].trim()) ||
    !Number.isFinite(Date.parse(b.starts_at)) ||
    new Date(b.starts_at) <= new Date() ||
    b.price === "" ||
    !Number.isFinite(Number(b.price)) ||
    Number(b.price) < 0 ||
    !Number.isInteger(Number(b.total_seats)) ||
    Number(b.total_seats) < 1
  )
    fail(
      400,
      "Complete all event fields with valid future date, price and seats",
    );
  return [
    ...strings.map((k) => b[k].trim()),
    b.starts_at,
    Number(b.price),
    Number(b.total_seats),
    r.file ? "/uploads/" + r.file.filename : null,
  ];
}
export async function create(r) {
  const a = fields(r);
  return one(
    "INSERT INTO events(title,description,venue,category,starts_at,price,total_seats,banner_url,organizer_id,available_seats) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$7) RETURNING *",
    [...a, r.user.id],
  );
}
function own(e, r) {
  if (e.organizer_id !== r.user.id) fail(403, "Not your event");
}
export const edit = (r) =>
  tx(async (c) => {
    const e = await lock(c, r.params.id);
    own(e, r);
    upcoming(e);
    const a = fields(r);
    const sold = e.total_seats - e.available_seats;
    if (a[6] < sold) fail(409, "Capacity below booked seats");
    return (
      await c.query(
        "UPDATE events SET title=$1,description=$2,venue=$3,category=$4,starts_at=$5,price=$6,total_seats=$7,banner_url=coalesce($8,banner_url),available_seats=$7::integer-$9::integer WHERE id=$10 RETURNING *",
        [...a, sold, e.id],
      )
    ).rows[0];
  });
export const cancelEvent = (r) =>
  tx(async (c) => {
    const e = await lock(c, r.params.id);
    own(e, r);
    await c.query("UPDATE bookings SET status='cancelled' WHERE event_id=$1", [
      e.id,
    ]);
    await c.query(
      "UPDATE events SET status='cancelled',available_seats=total_seats WHERE id=$1",
      [e.id],
    );
    return { id: e.id };
  });
export const mine = async (r) =>
  (
    await db.query(
      "SELECT * FROM events WHERE organizer_id=$1 ORDER BY starts_at",
      [r.user.id],
    )
  ).rows;
export async function attendees(r) {
  const e = await detail(r);
  own(e, r);
  return (
    await db.query(
      "SELECT b.*,u.name,u.email FROM bookings b JOIN users u ON u.id=b.user_id WHERE event_id=$1 ORDER BY b.id",
      [e.id],
    )
  ).rows;
}
export const myBookings = async (r) =>
  (
    await db.query(
      "SELECT b.*,e.title,e.starts_at,e.venue FROM bookings b JOIN events e ON e.id=b.event_id WHERE b.user_id=$1 ORDER BY e.starts_at",
      [r.user.id],
    )
  ).rows;
export const booking = (r) =>
  book(r.params.id, r.user.id, r.body.quantity, r.body.price);
export const cancelBooking = (r) => cancel(r.params.id, r.user.id);
