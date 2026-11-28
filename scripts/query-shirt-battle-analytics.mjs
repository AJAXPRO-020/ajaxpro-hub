import postgres from 'postgres';
const url = process.env.DATABASE_URL?.trim();
if (!url) throw new Error('DATABASE_URL ontbreekt');
const sql = postgres(url, { max: 1, connect_timeout: 10, prepare: false });
try { console.table(await sql`select event_name, count(*)::int as total from shirt_battle_analytics_events group by event_name order by event_name`); }
finally { await sql.end(); }
