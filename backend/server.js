import fs from "node:fs";
import "dotenv/config";
import express from "express";
import cors from "cors";
import router from "./routes/api.js";
import { db } from "./services/db.js";
if (!process.env.JWT_SECRET || !process.env.DATABASE_URL)
  throw new Error("Configure .env first");
const app = express();
app.use(cors());
app.use(express.json({ limit: "100kb" }));
app.use("/art", express.static("art"));
app.use(
  "/uploads",
  express.static("uploads", {
    setHeaders: (s) => s.setHeader("X-Content-Type-Options", "nosniff"),
  }),
);
app.use("/api", router);
app.use((r, s) =>
  s.status(404).json({ success: false, error: "Route not found" }),
);
app.use((e, r, s, n) => {
  if (r.file?.filename) fs.unlink("uploads/" + r.file.filename, () => {});
  const status =
    e.name === "MulterError"
      ? 400
      : e.status ||
        (e.code === "23505" ? 409 : e.code === "LIMIT_FILE_SIZE" ? 400 : 500);
  if (status === 500) console.error(e);
  s.status(status).json({
    success: false,
    error:
      status === 500
        ? "Server error"
        : e.code === "23505"
          ? "Email already registered"
          : e.message,
  });
});
await db.query("SELECT 1");
app.listen(process.env.PORT || 5000, () => console.log("EventHub API ready"));
