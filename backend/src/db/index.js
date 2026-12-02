const path = require('path');
const fs = require('fs');
const { Pool } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

let pool = null;
let pglite = null;
let initialized = false;

async function getDb() {
  if (initialized) {
    return pool || pglite;
  }

  if (process.env.DATABASE_URL) {
    let connStr = process.env.DATABASE_URL.trim();
    let useSsl = process.env.PGSSL === 'true';
    try {
      const parsed = new URL(connStr);
      const sslMode = parsed.searchParams.get('sslmode');
      if (sslMode && sslMode !== 'disable') useSsl = true;
      parsed.searchParams.delete('channel_binding');
      parsed.searchParams.delete('sslmode');
      connStr = parsed.toString();
    } catch {
      // Keep original connectionString if not a standard URL
    }
    pool = new Pool({
      connectionString: connStr,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
    });
    // Test connection
    await pool.query('SELECT 1');
    console.log('[DB] Connected to external PostgreSQL via DATABASE_URL');
  } else {
    const { PGlite } = require('@electric-sql/pglite');
    const dataDir = path.resolve(__dirname, '../../data/pgdata');
    fs.mkdirSync(dataDir, { recursive: true });
    pglite = new PGlite(dataDir);
    await pglite.waitReady;
    console.log(`[DB] Connected to embedded PostgreSQL (PGlite) at ${dataDir}`);
  }

  initialized = true;
  return pool || pglite;
}

async function query(sql, params = []) {
  const db = await getDb();
  if (pool) {
    return pool.query(sql, params);
  }
  return db.query(sql, params);
}

async function exec(sql) {
  const db = await getDb();
  if (pool) {
    return pool.query(sql);
  }
  return db.exec(sql);
}

async function withTransaction(fn) {
  const db = await getDb();
  if (pool) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn({
        query: (sql, params = []) => client.query(sql, params),
      });
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } else {
    return db.transaction(async (tx) => {
      return fn({
        query: (sql, params = []) => tx.query(sql, params),
      });
    });
  }
}

async function initSchema() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  await exec(sql);
}

/**
 * Multi-row INSERT in chunks (fast seeding / timetable generation).
 * runner: optional transaction object with a query() method.
 */
async function bulkInsert(table, columns, rows, runner = null, chunkSize = 400) {
  if (!rows.length) return;
  const run = runner ? (sql, params) => runner.query(sql, params) : (sql, params) => query(sql, params);
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const params = [];
    const values = chunk.map((row) => {
      const ph = row.map((v) => {
        params.push(v);
        return `$${params.length}`;
      });
      return `(${ph.join(',')})`;
    });
    await run(`INSERT INTO ${table} (${columns.join(',')}) VALUES ${values.join(',')}`, params);
  }
}

async function closeDb() {
  if (pool) {
    await pool.end();
    pool = null;
  }
  if (pglite) {
    await pglite.close();
    pglite = null;
  }
  initialized = false;
}

module.exports = {
  getDb,
  query,
  exec,
  withTransaction,
  initSchema,
  bulkInsert,
  closeDb,
};
