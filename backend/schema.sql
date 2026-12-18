CREATE TABLE IF NOT EXISTS users(id serial PRIMARY KEY,
  name text NOT NULL,
  email text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK(role IN ('organizer',
  'attendee')),
  created_at timestamptz DEFAULT now());

CREATE TABLE IF NOT EXISTS events(id serial PRIMARY KEY,
  organizer_id int NOT NULL REFERENCES users(id),
  title text NOT NULL,
  description text NOT NULL,
  venue text NOT NULL,
  category text NOT NULL,
  starts_at timestamptz NOT NULL,
  price numeric(12,
  2) NOT NULL CHECK(price>=0),
  total_seats int NOT NULL CHECK(total_seats>0),
  available_seats int NOT NULL CHECK(available_seats BETWEEN 0 AND total_seats),
  banner_url text,
  status text NOT NULL DEFAULT 'active' CHECK(status IN ('active',
  'cancelled')));

CREATE TABLE IF NOT EXISTS bookings(id serial PRIMARY KEY,
  event_id int NOT NULL REFERENCES events(id),
  user_id int NOT NULL REFERENCES users(id),
  quantity int NOT NULL CHECK(quantity BETWEEN 1 AND 5),
  total_amount numeric(12,
  2) NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK(status IN ('active',
  'cancelled')),
  created_at timestamptz DEFAULT now());

CREATE INDEX IF NOT EXISTS booking_event_user ON bookings(event_id,
  user_id);

CREATE INDEX IF NOT EXISTS event_upcoming ON events(starts_at,
  id) WHERE status='active';
CREATE INDEX IF NOT EXISTS booking_user ON bookings(user_id);

CREATE INDEX IF NOT EXISTS organizer_events ON events(organizer_id);

