import express from "express";
import jwt from "jsonwebtoken";
import multer from "multer";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import * as a from "../controllers/api.js";
import { fail } from "../services/db.js";
fs.mkdirSync("uploads", { recursive: true });
const types = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (r, f, cb) =>
    cb(
      types[f.mimetype]
        ? null
        : Object.assign(new Error("JPEG, PNG or WebP only"), { status: 400 }),
      !!types[f.mimetype],
    ),
});
function save(r, s, n) {
  try {
    if (r.file) {
      const b = r.file.buffer;
      const t = r.file.mimetype;
      const valid =
        t === "image/jpeg"
          ? b[0] === 255 && b[1] === 216 && b[2] === 255
          : t === "image/png"
            ? b
                .subarray(0, 8)
                .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
            : b.toString("ascii", 0, 4) === "RIFF" &&
              b.toString("ascii", 8, 12) === "WEBP";
      if (!valid) fail(400, "Invalid image content");
      r.file.filename = randomUUID() + types[t];
      fs.writeFileSync("uploads/" + r.file.filename, b);
    }
    n();
  } catch (e) {
    n(e);
  }
}
const auth = (role) => (r, s, n) => {
  try {
    r.user = jwt.verify(
      (r.headers.authorization || "").replace(/^Bearer /, ""),
      process.env.JWT_SECRET,
    );
  } catch {
    return n(Object.assign(new Error("Login required"), { status: 401 }));
  }
  if (r.user.role !== role)
    return n(Object.assign(new Error("Permission denied"), { status: 403 }));
  n();
};
const wrap =
  (fn, status = 200) =>
  async (r, s, n) => {
    try {
      if (
        ["POST", "PUT"].includes(r.method) &&
        (!r.body || Array.isArray(r.body))
      )
        fail(400, "Request object required");
      s.status(status).json({ success: true, data: await fn(r) });
    } catch (e) {
      n(e);
    }
  };
const router = express.Router();
router.param("id", (r, s, n, id) =>
  /^\d+$/.test(id) && Number(id) > 0 && Number(id) <= 2147483647
    ? n()
    : n(Object.assign(new Error("Invalid ID"), { status: 400 })),
);
router.post("/register", wrap(a.register, 201));
router.post("/login", wrap(a.login));
router.get("/events", wrap(a.list));
router.get("/organizer/events", auth("organizer"), wrap(a.mine));
router.get("/events/:id", wrap(a.detail));
router.post(
  "/events",
  auth("organizer"),
  upload.single("banner"),
  save,
  wrap(a.create, 201),
);
router.put(
  "/events/:id",
  auth("organizer"),
  upload.single("banner"),
  save,
  wrap(a.edit),
);
router.delete("/events/:id", auth("organizer"), wrap(a.cancelEvent));
router.get("/events/:id/attendees", auth("organizer"), wrap(a.attendees));
router.post("/events/:id/bookings", auth("attendee"), wrap(a.booking, 201));
router.get("/bookings", auth("attendee"), wrap(a.myBookings));
router.delete("/bookings/:id", auth("attendee"), wrap(a.cancelBooking));
export default router;
