import { tx, lock, fail, upcoming } from "./db.js";
export const book = (id, user, q, price) =>
  tx(async (c) => {
    if (!Number.isInteger(q) || q < 1 || q > 5) fail(400, "Choose 1–5 tickets");
    const e = await lock(c, id);
    upcoming(e);
    if (price !== undefined && price !== e.price)
      fail(409, "Price changed. Review the new total.");
    const used = Number(
      (
        await c.query(
          "SELECT coalesce(sum(quantity),0) AS n FROM bookings WHERE event_id=$1 AND user_id=$2 AND status='active'",
          [id, user],
        )
      ).rows[0].n,
    );
    if (used + q > 5) fail(409, "Maximum five active tickets per event");
    if (e.available_seats < q) fail(409, "Not enough seats");
    await c.query(
      "UPDATE events SET available_seats=available_seats-$2 WHERE id=$1",
      [id, q],
    );
    return (
      await c.query(
        "INSERT INTO bookings(event_id,user_id,quantity,total_amount) VALUES($1,$2,$3,$3::integer*$4::numeric) RETURNING *",
        [id, user, q, e.price],
      )
    ).rows[0];
  });
export const cancel = (id, user) =>
  tx(async (c) => {
    const b = (
      await c.query("SELECT * FROM bookings WHERE id=$1 AND user_id=$2", [
        id,
        user,
      ])
    ).rows[0];
    if (!b) fail(404, "Booking not found");
    const e = await lock(c, b.event_id);
    upcoming(e);
    const changed = (
      await c.query(
        "UPDATE bookings SET status='cancelled' WHERE id=$1 AND status='active' RETURNING *",
        [id],
      )
    ).rows[0];
    if (!changed) fail(409, "Already cancelled");
    await c.query(
      "UPDATE events SET available_seats=available_seats+$2 WHERE id=$1",
      [e.id, b.quantity],
    );
    return changed;
  });
