import fs from "node:fs";
import { randomBytes } from "node:crypto";
import pg from "pg";
import "dotenv/config";
if (!fs.existsSync(".env")) {
  const password = process.env.EVENTHUB_PG_PASSWORD;
  if (!password)
    throw Error("Copy .env.example to .env and configure your database first.");
  const url = new URL("postgresql://postgres@localhost:5432/postgres");
  url.password = password;
  const root = new pg.Client({ connectionString: url.href });
  await root.connect();
  if (
    !(await root.query("SELECT 1 FROM pg_database WHERE datname='eventhub'"))
      .rowCount
  )
    await root.query("CREATE DATABASE eventhub");
  await root.end();
  url.pathname = "/eventhub";
  process.env.DATABASE_URL = url.href;
  fs.writeFileSync(
    ".env",
    "DATABASE_URL=" +
      url.href +
      "\nJWT_SECRET=" +
      randomBytes(48).toString("hex") +
      "\nPORT=5000\n",
    { flag: "wx" },
  );
}
if (!process.env.DATABASE_URL) throw Error("Set DATABASE_URL");
const { db } = await import("./services/db.js");
await db.query(fs.readFileSync("schema.sql", "utf8"));
if (process.argv.includes("--demo")) {
  const { default: bcrypt } = await import("bcryptjs");
  const u = await db.query(
    "INSERT INTO users(name,email,password_hash,role) VALUES('Studio One','studio@example.test',$1,'organizer') ON CONFLICT DO NOTHING RETURNING id",
    [await bcrypt.hash(randomBytes(32).toString("hex"), 12)],
  );
  if (u.rowCount) {
    const events = [
      [
        "Afterglow Live",
        "Music",
        "The Piano Room, Gurugram",
        799,
        "Three indie acts share one stage for a night of synth-pop and acoustic sets. Doors open at 6 PM.",
      ],
      [
        "Clay & Colour",
        "Workshop",
        "Studio 12, Delhi",
        450,
        "Build and glaze a small ceramic cup. Materials and kiln firing included.",
      ],
      [
        "City Strides 5K",
        "Sports",
        "Leisure Valley, Gurugram",
        250,
        "Run a flat five-kilometre loop with local pace groups. Meet at the north gate.",
      ],
      [
        "Design Assembly",
        "Design",
        "Habitat Centre, Delhi",
        599,
        "Join designers for hands-on critiques and a portfolio exchange.",
      ],
      [
        "Rooftop Comedy",
        "Comedy",
        "Sector 29, Gurugram",
        399,
        "A rotating lineup of local stand-up comics under the stars.",
      ],
      [
        "Vinyl Sundays",
        "Music",
        "Green Park, Delhi",
        0,
        "Bring a favourite record for an evening of shared listening.",
      ],
      [
        "Street Frames",
        "Photography",
        "Lodhi Colony, Delhi",
        350,
        "A guided photo walk through the art district. Bring any camera.",
      ],
    ];
    for (const [
      i,
      [title, category, venue, price, description],
    ] of events.entries()) {
      const start = new Date();
      start.setUTCDate(start.getUTCDate() + 7 + i * 2);
      start.setUTCHours(i === 2 ? 1 : 13, 30, 0, 0);
      await db.query(
        "INSERT INTO events(organizer_id,title,category,venue,price,description,starts_at,total_seats,available_seats,banner_url) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8,$9)",
        [
          u.rows[0].id,
          title,
          category,
          venue,
          price,
          description,
          start,
          40 + i * 15,
          "/art/" + i + ".svg",
        ],
      );
    }
  }
}
await db.end();
console.log("EventHub database ready");
