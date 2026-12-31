import type { Pool } from "pg";

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/**
 * Sample reports look like real ones on the map, so they are only allowed in
 * a database on this computer.
 */
export function assertDevelopmentDatabase(env: NodeJS.ProcessEnv) {
  if (!env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required to add sample reports");
  }
  const { hostname } = new URL(env.DATABASE_URL);
  if (env.NODE_ENV === "production" || !LOCAL_HOSTS.includes(hostname)) {
    throw new Error(
      "Sample reports can only be added to a local development database",
    );
  }
}

/** Adds the sample reports, or makes them recent again if they exist. */
export async function addSampleReports(pool: Pool) {
  await pool.query(`
    INSERT INTO devices (id, device_token)
    VALUES ('00000000-0000-0000-0000-000000000001', 'sample-device')
    ON CONFLICT (device_token) DO NOTHING;

    INSERT INTO reports (
      id, reporter_device_id, location, type, severity, description,
      created_at, last_confirmed_at
    )
    VALUES
      (
        '00000000-0000-0000-0000-000000000101',
        '00000000-0000-0000-0000-000000000001',
        ST_SetSRID(ST_MakePoint(10.1815, 36.8065), 4326)::geography,
        'flooding',
        'dangerous',
        'Water pooling on the road after heavy rain.',
        now() - interval '12 minutes',
        now() - interval '5 minutes'
      ),
      (
        '00000000-0000-0000-0000-000000000102',
        '00000000-0000-0000-0000-000000000001',
        ST_SetSRID(ST_MakePoint(10.17, 36.82), 4326)::geography,
        'pothole',
        'caution',
        'Large pothole near the bus stop.',
        now() - interval '45 minutes',
        now() - interval '28 minutes'
      )
    ON CONFLICT (id) DO UPDATE SET
      status = 'active',
      resolved_at = NULL,
      created_at = EXCLUDED.created_at,
      last_confirmed_at = EXCLUDED.last_confirmed_at;
  `);
}
