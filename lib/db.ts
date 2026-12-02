import postgres from "postgres";

// Vercel's Neon integration sets DATABASE_URL (and POSTGRES_URL). Either works.
function databaseUrl(): string {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) {
    throw new Error(
      "No database configured. Add a Neon Postgres database in Vercel (Storage tab), or set DATABASE_URL.",
    );
  }
  return url;
}

type Sql = ReturnType<typeof postgres>;
const globalForDb = globalThis as unknown as { __sql?: Sql; __schemaReady?: Promise<void> };

export function sql(): Sql {
  if (!globalForDb.__sql) {
    globalForDb.__sql = postgres(databaseUrl(), {
      max: 3,
      prepare: false, // works with pooled (pgbouncer) connection strings
      idle_timeout: 20,
      types: {
        // Return numeric columns as JS numbers instead of strings.
        numeric: { to: 1700, from: [1700], serialize: (x: number) => String(x), parse: (x: string) => Number(x) },
      },
    });
  }
  return globalForDb.__sql;
}

const SCHEMA = `
create table if not exists weeks (
  id serial primary key,
  number integer not null,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  plan jsonb
);
create table if not exists sessions (
  id serial primary key,
  week_id integer not null references weeks(id) on delete cascade,
  day text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (week_id, day)
);
create table if not exists sets (
  id serial primary key,
  session_id integer not null references sessions(id) on delete cascade,
  exercise_key text not null,
  set_number integer not null,
  weight numeric,
  band text,
  reps integer,
  seconds integer,
  logged_at timestamptz not null default now(),
  unique (session_id, exercise_key, set_number)
);
create table if not exists cardio (
  session_id integer primary key references sessions(id) on delete cascade,
  duration_min numeric,
  avg_cadence numeric,
  resistance numeric,
  avg_hr numeric,
  avg_power numeric,
  notes text,
  updated_at timestamptz not null default now()
);
create table if not exists cardio_images (
  id serial primary key,
  session_id integer not null references sessions(id) on delete cascade,
  mime text not null,
  data text not null,
  summary text,
  created_at timestamptz not null default now()
);
`;

/** Creates the tables on first use, so there is no separate setup step. */
export function ready(): Promise<void> {
  if (!globalForDb.__schemaReady) {
    globalForDb.__schemaReady = sql()
      .unsafe(SCHEMA)
      .then(() => undefined)
      .catch((err) => {
        globalForDb.__schemaReady = undefined;
        throw err;
      });
  }
  return globalForDb.__schemaReady;
}
