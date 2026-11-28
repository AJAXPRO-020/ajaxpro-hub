import postgres from 'postgres';
const EVENTS = new Set(['visit', 'homepage_click', 'battle_start', 'battle_complete', 'share']);
let client;
const db = () => {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error('DATABASE_URL ontbreekt');
  return client ??= postgres(url, { max: 2, idle_timeout: 20, connect_timeout: 5, prepare: false });
};
export async function recordShirtBattleEvent(eventName, path = '/shirts') {
  if (!EVENTS.has(eventName)) return false;
  await db()`insert into shirt_battle_analytics_events (event_name, path) values (${eventName}, ${path === '/shirts' ? path : '/shirts'})`;
  return true;
}
