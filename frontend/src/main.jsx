import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import "./style.css";
const base = import.meta.env.VITE_API_URL || "http://localhost:5000";
let session = JSON.parse(localStorage.getItem("eventhub") || "null");
async function api(path, method = "GET", body) {
  const res = await fetch(base + "/api" + path, {
    method,
    headers: {
      ...(session ? { Authorization: "Bearer " + session.token } : {}),
      ...(body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
    },
    body:
      body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  const j = await res.json();
  if (!j.success) throw Error(j.error);
  return j.data;
}
const money = (n) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
    n,
  );
const date = (n) =>
  new Date(n).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
function useLoad(path, poll = 0) {
  const [data, set] = useState(null),
    [error, err] = useState("");
  const seq = React.useRef(0);
  async function reload() {
    const version = ++seq.current;
    try {
      const x = await api(path);
      if (version === seq.current) {
        set(x);
        err("");
      }
    } catch (e) {
      if (version === seq.current) err(e.message);
    }
  }
  useEffect(() => {
    set(null);
    err("");
    reload();
    const t = poll ? setInterval(reload, poll) : null;
    return () => {
      seq.current++;
      clearInterval(t);
    };
  }, [path, poll]);
  return { data, error, reload };
}
function State({ data, error }) {
  return error ? (
    <p className="error">{error}</p>
  ) : data === null ? (
    <p>Loading…</p>
  ) : null;
}
function Banner({ e }) {
  return e.banner_url ? (
    <img className="banner" src={base + e.banner_url} />
  ) : (
    <div className="banner placeholder">
      ✦ <span>{e.category}</span>
    </div>
  );
}
function Home() {
  const [f, F] = useState({
      q: "",
      category: "",
      from: "",
      to: "",
      min: "",
      max: "",
    }),
    [page, P] = useState(1);
  const { data, error } = useLoad(
    "/events?" + new URLSearchParams({ ...f, page }),
    6000,
  );
  return (
    <>
      <section className="hero">
        <small>EVENT GUIDE / DELHI NCR</small>
        <h1>
          Find your next <i>plan.</i>
        </h1>
        <p>Live shows, workshops and weekends worth sharing.</p>
      </section>
      <h2>Upcoming events</h2>
      <div className="filters">
        {Object.entries(f).map(([k, v]) => (
          <label key={k}>
            {
              {
                q: "Search title",
                category: "Category",
                from: "From",
                to: "To",
                min: "Min price",
                max: "Max price",
              }[k]
            }
            <input
              placeholder={
                {
                  q: "Search events",
                  category: "e.g. Music",
                  min: "₹ 0",
                  max: "Any price",
                }[k]
              }
              type={
                ["from", "to"].includes(k)
                  ? "date"
                  : ["min", "max"].includes(k)
                    ? "number"
                    : "text"
              }
              value={v}
              onChange={(e) => {
                F({ ...f, [k]: e.target.value });
                P(1);
              }}
            />
          </label>
        ))}
      </div>
      <State data={data} error={error} />
      <div className="grid">
        {data?.events.map((e) => (
          <article key={e.id}>
            <Banner e={e} />
            <div className="pad">
              <small>{e.category}</small>
              <h3>{e.title}</h3>
              <p>
                {date(e.starts_at)}
                <br />
                {e.venue}
              </p>
              <p>
                {money(e.price)} · {e.available_seats} seats left
              </p>
              <Link className="button" to={"/event/" + e.id}>
                View event ↗
              </Link>
            </div>
          </article>
        ))}
      </div>
      {data?.total === 0 && (
        <p>
          No events found.{" "}
          <button
            onClick={() => {
              F({ q: "", category: "", from: "", to: "", min: "", max: "" });
              P(1);
            }}
          >
            Clear filters
          </button>
        </p>
      )}
      <div className="actions">
        <button disabled={page === 1} onClick={() => P(page - 1)}>
          Previous
        </button>
        <span>Page {page}</span>
        <button
          disabled={!data || page * 6 >= data.total}
          onClick={() => P(page + 1)}
        >
          Next
        </button>
      </div>
    </>
  );
}
function Auth({ register = false, onLogin }) {
  const nav = useNavigate(),
    [error, E] = useState("");
  return (
    <form
      className="panel narrow"
      onSubmit={async (e) => {
        e.preventDefault();
        E("");
        const b = Object.fromEntries(new FormData(e.target));
        try {
          if (register) {
            await api("/register", "POST", b);
            nav("/login");
          } else {
            session = await api("/login", "POST", b);
            localStorage.setItem("eventhub", JSON.stringify(session));
            onLogin();
            nav(session.user.role === "organizer" ? "/organizer" : "/");
          }
        } catch (e) {
          E(e.message);
        }
      }}
    >
      <h1>{register ? "Create account" : "Welcome back"}</h1>
      {register && (
        <label>
          Name
          <input name="name" required />
        </label>
      )}
      <label>
        Email
        <input name="email" type="email" required />
      </label>
      <label>
        Password
        <input name="password" type="password" required minLength={8} />
      </label>
      {register && (
        <label>
          Role
          <select name="role">
            <option value="attendee">Attendee</option>
            <option value="organizer">Organizer</option>
          </select>
        </label>
      )}
      <p className="error">{error}</p>
      <button>{register ? "Register" : "Sign in"}</button>
    </form>
  );
}
function Detail() {
  const { id } = useParams(),
    { data: e, error, reload } = useLoad("/events/" + id, 3000),
    [q, Q] = useState(1),
    [msg, M] = useState(""),
    [review, R] = useState(false),
    [busy, B] = useState(false);
  if (!e) return <State data={e} error={error} />;
  return (
    <div className="detail">
      <Banner e={e} />
      <div className="panel">
        <small>{e.category}</small>
        <h1>{e.title}</h1>
        <p>
          {date(e.starts_at)} · {e.venue}
        </p>
        <p>{e.description}</p>
        <h2>{money(e.price)} / ticket</h2>
        <p>
          {e.status === "cancelled"
            ? "Event cancelled"
            : e.available_seats + " seats available"}{" "}
          · updates every 3 seconds
        </p>
        {session?.user.role === "attendee" &&
          e.status === "active" &&
          new Date(e.starts_at) > new Date() && (
            <>
              <label>
                Tickets (up to 5)
                <input
                  type="number"
                  min="1"
                  max="5"
                  value={q}
                  onChange={(x) => {
                    Q(Number(x.target.value));
                    R(false);
                  }}
                />
              </label>
              <p>Total: {money(q * e.price)}</p>
              {review && (
                <p>
                  Review • {q} × {money(e.price)} at {e.venue}
                </p>
              )}
              <button
                disabled={
                  busy ||
                  q < 1 ||
                  q > 5 ||
                  q > e.available_seats ||
                  !Number.isInteger(q)
                }
                onClick={async () => {
                  if (!review) return R(e.price);
                  if (review !== e.price) {
                    R(false);
                    return M("Price changed, please review again.");
                  }
                  B(true);
                  try {
                    await api("/events/" + id + "/bookings", "POST", {
                      quantity: q,
                      price: e.price,
                    });
                    M("Booking confirmed!");
                    R(false);
                    reload();
                  } catch (e) {
                    M(e.message);
                    R(false);
                    reload();
                  } finally {
                    B(false);
                  }
                }}
              >
                {review ? "Confirm booking" : "Review booking"}
              </button>
            </>
          )}
        {!session && <Link to="/login">Sign in to book</Link>}
        <p role="status">{msg || error}</p>
      </div>
    </div>
  );
}
function Bookings() {
  const { data, error, reload } = useLoad("/bookings"),
    [msg, M] = useState("");
  return (
    <>
      <h1>My bookings</h1>
      <State data={data} error={error} />
      <p>{msg}</p>
      {["Upcoming", "Past"].map((group) => (
        <section key={group}>
          <h2>{group}</h2>
          {data
            ?.filter(
              (b) =>
                new Date(b.starts_at) > new Date() === (group === "Upcoming"),
            )
            .map((b) => (
              <article className="pad" key={b.id}>
                <h3>{b.title}</h3>
                <p>
                  {date(b.starts_at)} · {b.venue}
                </p>
                <p>
                  {b.quantity} tickets · {money(b.total_amount)} · {b.status}
                </p>
                {group === "Upcoming" && b.status === "active" && (
                  <>
                    <a
                      className="button"
                      download={"Ticket-" + b.id + ".txt"}
                      href={
                        "data:text/plain;charset=utf-8," +
                        encodeURIComponent(
                          [
                            "EventHub   /   Admission ticket #" + b.id,
                            b.title,
                            b.venue,
                            date(b.starts_at),
                            session.user.name,
                            b.quantity + " tickets",
                            money(b.total_amount),
                            "Subject to current booking status",
                          ].join("\n"),
                        )
                      }
                    >
                      Download ticket
                    </a>{" "}
                    <button
                      onClick={async () => {
                        if (!confirm("Cancel booking?")) return;
                        try {
                          await api("/bookings/" + b.id, "DELETE");
                          reload();
                        } catch (e) {
                          M(e.message);
                        }
                      }}
                    >
                      Cancel booking
                    </button>
                  </>
                )}
              </article>
            ))}
          {data &&
            !data.some(
              (b) =>
                new Date(b.starts_at) > new Date() === (group === "Upcoming"),
            ) && <p>No bookings.</p>}
        </section>
      ))}
    </>
  );
}
function Organizer() {
  const { data, error, reload } = useLoad("/organizer/events"),
    [edit, E] = useState(null),
    [msg, M] = useState(""),
    [people, S] = useState(null);
  return (
    <>
      <h1>Organizer studio</h1>
      <button
        onClick={() => {
          E({});
          S(null);
          M("");
        }}
      >
        + Create event
      </button>
      {edit && (
        <form
          key={edit.id || "new"}
          className="panel editor"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            f.set("starts_at", new Date(f.get("starts_at")).toISOString());
            if (!f.get("banner").size) f.delete("banner");
            try {
              await api(
                "/events" + (edit.id ? "/" + edit.id : ""),
                edit.id ? "PUT" : "POST",
                f,
              );
              E(null);
              M("Event saved");
              reload();
            } catch (e) {
              M(e.message);
            }
          }}
        >
          <h2>{edit.id ? "Edit" : "Create"} event</h2>
          {[
            "title",
            "description",
            "venue",
            "category",
            "starts_at",
            "price",
            "total_seats",
          ].map((k) => (
            <label key={k}>
              {{ starts_at: "Date and time", price: "Ticket price (₹)" }[k] ||
                k.replaceAll("_", " ")}
              <input
                required
                name={k}
                type={
                  k === "starts_at"
                    ? "datetime-local"
                    : ["price", "total_seats"].includes(k)
                      ? "number"
                      : "text"
                }
                step={k === "price" ? "0.01" : undefined}
                defaultValue={
                  k === "starts_at" && edit[k]
                    ? new Date(
                        new Date(edit[k]).getTime() -
                          new Date(edit[k]).getTimezoneOffset() * 60000,
                      )
                        .toISOString()
                        .slice(0, 16)
                    : (edit[k] ?? "")
                }
              />
            </label>
          ))}
          <label>
            Banner (JPEG, PNG, WebP; max 5 MB)
            <input
              type="file"
              name="banner"
              accept="image/jpeg,image/png,image/webp"
            />
          </label>
          <button>Save event</button>{" "}
          <button type="button" onClick={() => E(null)}>
            Close
          </button>
        </form>
      )}
      <p role="status">{msg}</p>
      <State data={data} error={error} />
      {data?.length === 0 && <p>No events yet.</p>}
      {data?.map((e) => (
        <article className="pad" key={e.id}>
          <h3>{e.title}</h3>
          <p>
            {date(e.starts_at)} · {e.venue}
          </p>
          <p>
            {e.status} · {e.available_seats}/{e.total_seats} seats available
          </p>
          <div className="actions">
            {e.status === "active" && new Date(e.starts_at) > new Date() && (
              <>
                <button
                  onClick={() => {
                    E(e);
                    S(null);
                    window.scrollTo(0, 0);
                  }}
                >
                  Edit
                </button>
                <button
                  onClick={async () => {
                    if (confirm("Cancel event and all bookings?"))
                      try {
                        await api("/events/" + e.id, "DELETE");
                        S(null);
                        reload();
                      } catch (e) {
                        M(e.message);
                      }
                  }}
                >
                  Cancel event
                </button>
              </>
            )}
            <button
              onClick={async () => {
                try {
                  S({
                    title: e.title,
                    rows: await api("/events/" + e.id + "/attendees"),
                  });
                } catch (e) {
                  M(e.message);
                }
              }}
            >
              View attendees
            </button>
          </div>
        </article>
      ))}
      {people && (
        <section className="panel modal">
          <h2>{people.title} — attendees</h2>
          {people.rows.length === 0 && <p>No bookings.</p>}
          {people.rows.map((b) => (
            <p key={b.id}>
              {b.name} · {b.email} · {b.quantity} tickets · {b.status}
            </p>
          ))}
          <button onClick={() => S(null)}>Close</button>
        </section>
      )}
    </>
  );
}
function Scroll() {
  const loc = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  return null;
}
function App() {
  const [, refresh] = useState(0);
  const update = () => refresh((x) => x + 1);
  return (
    <BrowserRouter>
      <Scroll />
      <header>
        <Link className="brand" to="/">
          ◈ EventHub
        </Link>
        <nav>
          <Link to="/">Discover</Link>
          {session?.user.role === "organizer" && (
            <Link to="/organizer">Organizer</Link>
          )}
          {session?.user.role === "attendee" && (
            <Link to="/bookings">My bookings</Link>
          )}
          {session ? (
            <>
              <span>{session.user.name}</span>
              <Link
                to="/"
                onClick={() => {
                  session = null;
                  localStorage.removeItem("eventhub");
                  update();
                }}
              >
                Logout
              </Link>
            </>
          ) : (
            <>
              <Link to="/login">Login</Link>
              <Link className="button" to="/register">
                Register
              </Link>
            </>
          )}
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route
            path="/login"
            element={<Auth key="login" onLogin={update} />}
          />
          <Route
            path="/register"
            element={<Auth key="register" register onLogin={update} />}
          />
          <Route path="/event/:id" element={<Detail />} />
          <Route
            path="/organizer"
            element={
              session?.user.role === "organizer" ? (
                <Organizer />
              ) : (
                <p>Organizer login required.</p>
              )
            }
          />
          <Route
            path="/bookings"
            element={
              session?.user.role === "attendee" ? (
                <Bookings />
              ) : (
                <p>Attendee login required.</p>
              )
            }
          />
        </Routes>
      </main>
      <footer>EventHub · Discover. Connect. Experience.</footer>
    </BrowserRouter>
  );
}
createRoot(document.getElementById("root")).render(<App />);
