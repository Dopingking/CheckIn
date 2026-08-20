import 'dotenv/config';
import fs from 'fs';
import pg from 'pg';

const file = process.argv[2];
if (!file) {
  console.error('Usage: tsx server/runSql.ts <path-to-sql-file>');
  process.exit(1);
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL is not set. Add it to your .env file first.');
  process.exit(1);
}

const sql = fs.readFileSync(file, 'utf-8');

const client = new pg.Client({
  connectionString,
  ssl: connectionString.includes('localhost') ? false : { rejectUnauthorized: false },
});

async function main() {
  await client.connect();
  try {
    await client.query(sql);
    console.log(`Ran ${file} successfully.`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Failed to run SQL file:', err.message);
  process.exit(1);
});
