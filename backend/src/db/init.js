const { initSchema, closeDb } = require('./index');

async function main() {
  try {
    await initSchema();
    console.log('[DB] Schema initialized successfully (19 core tables + supporting tables).');
  } catch (err) {
    console.error('[DB] Failed to initialize schema:', err);
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}

main();
