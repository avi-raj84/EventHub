import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "./services/db.js";
test("EventHub API with a local database", async (t) => {
  const suffix = randomUUID() + "@example.test";
  async function call(method, path, token, body, expected) {
    const form = body instanceof FormData;
    const response = await fetch(
      "http://127.0.0.1:" + (process.env.PORT || 5000) + "/api/" + path,
      {
        method,
        headers: {
          Authorization: "Bearer " + token,
          ...(form ? {} : { "Content-Type": "application/json" }),
        },
        body: form ? body : JSON.stringify(body),
      },
    );
    const result = await response.json();
    if (expected)
      assert.equal(response.status, expected, JSON.stringify(result));
    return { ...result.data, code: response.status };
  }
  t.after(async () => {
    const ids = (
      await db.query("SELECT id FROM users WHERE email LIKE $1", ["%" + suffix])
    ).rows.map((u) => u.id);
    await db.query(
      "DELETE FROM bookings WHERE event_id IN (SELECT id FROM events WHERE organizer_id=ANY($1))",
      [ids],
    );
    await db.query("DELETE FROM events WHERE organizer_id=ANY($1)", [ids]);
    await db.query("DELETE FROM users WHERE id=ANY($1)", [ids]);
    await db.end();
  });
  async function account(name, role) {
    const body = { name, role, email: name + suffix, password: randomUUID() };
    await call("POST", "register", "", body, 201);
    return (await call("POST", "login", "", body, 200)).token;
  }
  const [org, other, a, b] = await Promise.all(
    ["org", "other", "a", "b"].map((n, i) =>
      account(n, i < 2 ? "organizer" : "attendee"),
    ),
  );
  const event = {
    title: suffix,
    description: "Test show",
    category: "Live",
    venue: "Delhi",
    price: "99.50",
    total_seats: 1,
    starts_at: new Date(Date.now() + 86400000).toISOString(),
  };
  const path = "events/" + (await call("POST", "events", org, event, 201)).id;
  const book = (who, quantity, code) =>
    call("POST", path + "/bookings", who, { quantity }, code);
  const seats = async (n) =>
    assert.equal(
      (await call("GET", path, "", undefined, 200)).available_seats,
      n,
    );
  await t.test("Authentication, ownership and validation", async () => {
    await call("POST", "events", "", event, 401);
    await call("POST", "events", a, event, 403);
    await call("PUT", path, other, event, 403);
    await call("GET", path + "/attendees", other, undefined, 403);
    await call("DELETE", path, other, undefined, 403);
    await call("POST", "events", org, { ...event, price: -1 }, 400);
    for (const size of [12, 5242881]) {
      const f = new FormData();
      for (const [key, val] of Object.entries(event)) f.append(key, val);
      f.append(
        "banner",
        new Blob([new Uint8Array(size)], { type: "image/png" }),
        "test.png",
      );
      await call("POST", "events", org, f, 400);
    }
    await book(a, 6, 400);
  });
  await t.test("Only one buyer wins the last seat", async () => {
    const outcomes = await Promise.all([book(a, 1), book(b, 1)]);
    assert.deepEqual(outcomes.map((x) => x.code).sort(), [201, 409]);
    await seats(0);
    const i = outcomes.findIndex((x) => x.code === 201);
    const url = "bookings/" + outcomes[i].id;
    await call("DELETE", url, [b, a][i], undefined, 404);
    await call("DELETE", url, [a, b][i], undefined, 200);
    await call("DELETE", url, [a, b][i], undefined, 409);
    await seats(1);
  });
  await t.test("Price, cumulative cap and event cancellation", async () => {
    await call("PUT", path, org, { ...event, total_seats: 10 }, 200);
    assert.equal((await book(a, 4, 201)).total_amount, "398.00");
    await book(a, 2, 409);
    await book(a, 1, 201);
    await call("PUT", path, org, event, 409);
    await seats(5);
    await call("DELETE", path, org, undefined, 200);
    await book(b, 1, 409);
    const rows = await call("GET", path + "/attendees", org, undefined, 200);
    assert.equal(rows[1].status, "cancelled");
    assert.equal(rows[2].status, "cancelled");
  });
  await t.test("Past events reject reservations", async () => {
    await db.query(
      "UPDATE events SET status='active',starts_at=now()-interval '1 day' WHERE title=$1",
      [suffix],
    );
    await book(b, 1, 409);
  });
});
