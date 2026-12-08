import { db } from './motm-db';
import { publishDiscord, type DiscordEmbed } from './discord-publisher';

export type PodcastType = 'cafe' | 'matchday' | 'unknown';
export type PodcastItem = { guid: string; title: string; description: string; publishedAt: Date | null; imageUrl: string | null; url: string; spotifyUrl: string | null; type: PodcastType };
export type IlvyEpisode = { id: string; title: string; publishedAt: Date; spotifyUrl: string | null; appleUrl: string | null; complete: boolean; type: PodcastType };
const FEED = 'https://www.omnycontent.com/d/playlist/0ca3211d-8be3-4c1c-9920-b2b5002dd803/75262cbd-76de-4ff8-9339-b50a00dfe525/be0790ce-6003-4e3f-afae-b50a00dfe52e/podcast.rss';
const strip = (v: string) => v.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/&(?:amp|apos|quot|lt|gt|nbsp);/gi, entity => ({'&amp;':'&','&apos;':"'",'&quot;':'"','&lt;':'<','&gt;':'>','&nbsp;':' '}[entity.toLowerCase()] ?? entity)).replace(/\s+/g, ' ').trim();
const tag = (x: string, n: string) => { const m = x.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, 'i')); return m ? strip(m[1]) : ''; };
const attr = (x: string, n: string, a: string) => (x.match(new RegExp(`<${n}[^>]*\\b${a}=["']([^"']+)["']`, 'i'))?.[1] ?? '').replaceAll('&amp;', '&');
const classify = (t: string): PodcastType => /matchday/i.test(t) ? 'matchday' : /café|cafe/i.test(t) ? 'cafe' : 'unknown';
export const parsePodcastFeed = (xml: string): PodcastItem[] => [...xml.matchAll(/<item[\s\S]*?<\/item>/gi)].map(m => {
  const x = m[0], title = tag(x, 'title'), link = tag(x, 'link'), published = tag(x, 'pubDate') || tag(x, 'dc:date');
  return { guid: tag(x, 'guid') || attr(x, 'enclosure', 'url'), title, description: tag(x, 'description'), publishedAt: published && Number.isFinite(Date.parse(published)) ? new Date(published) : null, imageUrl: attr(x, 'itunes:image', 'href') || attr(x, 'image', 'href') || null, url: attr(x, 'enclosure', 'url') || link, spotifyUrl: null, type: classify(title) };
}).filter(x => x.guid && x.title);
const normalize = (v: string) => v.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const shortDescription = (value: string) => { const clean = strip(value); const cutoff = clean.search(/(?:🍻|📢|Alles van AjaxPro:|Deze podcast is een onderdeel)/u); const base = cutoff > 80 ? clean.slice(0, cutoff).trim() : clean; return base.length > 180 ? `${base.slice(0, 177).replace(/\s+\S*$/, '')}…` : base; };
// Retained for existing local test tooling; ILVY is the production link source.
let tokenCache: { value: string; expires: number } | null = null;
export const spotifyEpisode = async (item: PodcastItem) => {
  if (process.env.SPOTIFY_MOCK === '1' && process.env.NODE_ENV !== 'production') return { id: `mock-${item.guid}`, url: `https://open.spotify.com/episode/mock-${encodeURIComponent(item.guid)}`, name: item.title, imageUrl: item.imageUrl };
  const id = process.env.SPOTIFY_CLIENT_ID?.trim(), secret = process.env.SPOTIFY_CLIENT_SECRET?.trim();
  if (!id || !secret) return null;
  if (!tokenCache || tokenCache.expires < Date.now()) {
    const response = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials', signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw Error(`Spotify token HTTP ${response.status}`);
    const token = await response.json() as { access_token?: string; expires_in?: number };
    if (!token.access_token) throw Error('Spotify token ontbreekt');
    tokenCache = { value: token.access_token, expires: Date.now() + Math.max(60, Math.min(token.expires_in ?? 3600, 3300)) * 1000 };
  }
  const response = await fetch(`https://api.spotify.com/v1/search?q=${encodeURIComponent(`${item.title} AjaxPro`)}&type=episode&market=NL&limit=10`, { headers: { Authorization: `Bearer ${tokenCache.value}` }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw Error(`Spotify search HTTP ${response.status}`);
  const body = await response.json() as any;
  const match = (body.episodes?.items ?? []).find((episode: any) => normalize(episode.name) === normalize(item.title));
  return match?.external_urls?.spotify ? { id: match.id, url: match.external_urls.spotify, name: match.name, imageUrl: match.images?.[0]?.url ?? null } : null;
};
const platformUrl = (v: unknown, host: string, path: RegExp): string | null => {
  if (typeof v !== 'string') return null;
  try { const u = new URL(v); return u.protocol === 'https:' && u.hostname === host && path.test(u.pathname) ? u.toString() : null; } catch { return null; }
};
export const parseIlvyResponse = (raw: unknown): IlvyEpisode[] => {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as any).podcasts)) throw Error('ILVY antwoord heeft geen podcasts');
  const result: IlvyEpisode[] = [], ids = new Set<string>();
  for (const podcast of (raw as any).podcasts) {
    if (!Array.isArray(podcast?.episodes)) throw Error('ILVY antwoord heeft geen afleveringenlijst');
    for (const episode of podcast.episodes) {
      if (typeof episode?.id !== 'string' || !/^[a-zA-Z0-9_-]{6,80}$/.test(episode.id) || typeof episode.title !== 'string' || !episode.title.trim() || !Number.isFinite(Date.parse(episode.published))) throw Error('ILVY aflevering mist een geldige id, titel of datum');
      if (ids.has(episode.id)) continue;
      ids.add(episode.id);
      result.push({ id: episode.id, title: episode.title, publishedAt: new Date(episode.published), spotifyUrl: platformUrl(episode.links?.spotify, 'open.spotify.com', /^\/episode\/[A-Za-z0-9]+$/), appleUrl: platformUrl(episode.links?.apple, 'podcasts.apple.com', /^\//), complete: episode.complete === true, type: classify(episode.title) === 'unknown' ? classify(podcast.name ?? '') : classify(episode.title) });
    }
  }
  return result.sort((a, b) => a.publishedAt.getTime() - b.publishedAt.getTime());
};
export const fetchIlvyEpisodes = async (fetchJson: (url: string) => Promise<unknown> = async url => {
  const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'AjaxPro-Podcast-Monitor/2.0' }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw Error(`ILVY HTTP ${r.status}`);
  return r.json();
}) => {
  const secret = process.env.ILVY_PODCAST_API_URL?.trim();
  if (!secret) throw Error('ILVY_PODCAST_API_URL ontbreekt');
  const url = new URL(secret);
  if (url.protocol !== 'https:' || url.hostname !== 'ilvy.com' || !url.searchParams.has('ilvy_ep')) throw Error('Ongeldige ILVY API-link');
  url.searchParams.set('limit', '40');
  url.searchParams.set('stats', '0');
  return parseIlvyResponse(await fetchJson(url.toString()));
};
const makeEmbed = (i: IlvyEpisode, metadata: PodcastItem | undefined): DiscordEmbed => ({
  title: `AjaxPro ${i.type === 'matchday' ? 'Matchday' : 'Café'}`,
  description: [metadata?.description ? shortDescription(metadata.description) : '', i.spotifyUrl ? `[Luister op Spotify](${i.spotifyUrl})` : '', i.appleUrl ? `[Luister via Apple Podcasts](${i.appleUrl})` : ''].filter(Boolean).join('\n\n'),
  url: i.spotifyUrl ?? undefined, color: 0xA50324,
  image: metadata?.imageUrl ? { url: metadata.imageUrl } : undefined,
  footer: { text: 'AjaxPro · Nieuwe podcastaflevering' },
});
export const nextPodcastCheck = (now = new Date()) => {
  const n = new Date(now); n.setMinutes(0, 0, 0); n.setTime(n.getTime() + 3600000);
  for (let i = 0; i < 48; i++) {
    const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit', hourCycle: 'h23' }).format(n));
    if (h >= 8 && h < 24) return n;
    n.setTime(n.getTime() + 3600000);
  }
  return n;
};
export const runPodcastCheck = async (force = false, fetchFeed: (url: string) => Promise<string> = async url => {
  const r = await fetch(url, { headers: { Accept: 'application/rss+xml, application/xml', 'User-Agent': 'AjaxPro-Podcast-Monitor/2.0' }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw Error(`Omny RSS HTTP ${r.status}`);
  return r.text();
}, fetchJson?: (url: string) => Promise<unknown>) => {
  const sql = db(), [settings] = await sql`SELECT * FROM podcast_settings WHERE singleton=true`;
  if (!settings || (!settings.enabled && !force)) return { status: 'disabled', count: 0 };
  try {
    const episodes = await fetchIlvyEpisodes(fetchJson);
    // ILVY is the authoritative detector. RSS enriches the embed only.
    let feed: PodcastItem[] = [];
    try { feed = parsePodcastFeed(await fetchFeed(settings.feed_url || FEED)); } catch (error) { console.warn('Podcast RSS enrichment unavailable', error instanceof Error ? error.message : 'unknown'); }
    const baseline = settings.ilvy_initialized_at ? new Date(settings.ilvy_initialized_at) : new Date();
    const firstRun = !settings.ilvy_initialized_at;
    if (firstRun) await sql`UPDATE podcast_settings SET ilvy_initialized_at=${baseline},updated_at=now() WHERE singleton=true AND ilvy_initialized_at IS NULL`;
    const existing = await sql`SELECT guid,ilvy_id,title,published_at,publication_status FROM podcast_episodes`;
    let waiting = 0;
    for (const episode of episodes) {
      const metadata = feed.find(item => normalize(item.title) === normalize(episode.title) && (!item.publishedAt || Math.abs(item.publishedAt.getTime() - episode.publishedAt.getTime()) < 86400000));
      const old = existing.find((row: any) => row.ilvy_id === episode.id) || existing.find((row: any) => !row.ilvy_id && normalize(row.title) === normalize(episode.title) && (!row.published_at || Math.abs(new Date(row.published_at).getTime() - episode.publishedAt.getTime()) < 86400000));
      const guid = old?.guid ?? `ilvy:${episode.id}`;
      const historical = firstRun || episode.publishedAt.getTime() <= baseline.getTime();
      await sql`INSERT INTO podcast_episodes(guid,ilvy_id,podcast_type,title,description,published_at,image_url,omny_url,spotify_id,spotify_url,apple_url,spotify_status,publication_status)
        VALUES(${guid},${episode.id},${episode.type},${episode.title},${metadata?.description ?? ''},${episode.publishedAt},${metadata?.imageUrl ?? null},${metadata?.url ?? ''},${episode.spotifyUrl?.split('/').pop() ?? null},${episode.spotifyUrl},${episode.appleUrl},${episode.spotifyUrl ? 'matched' : 'waiting'},${historical ? 'historical' : 'pending'})
        ON CONFLICT(guid) DO UPDATE SET ilvy_id=excluded.ilvy_id,title=excluded.title,podcast_type=excluded.podcast_type,description=COALESCE(NULLIF(excluded.description,''),podcast_episodes.description),image_url=COALESCE(excluded.image_url,podcast_episodes.image_url),omny_url=COALESCE(NULLIF(excluded.omny_url,''),podcast_episodes.omny_url),spotify_id=excluded.spotify_id,spotify_url=excluded.spotify_url,apple_url=excluded.apple_url,spotify_status=excluded.spotify_status,publication_status=CASE WHEN excluded.publication_status='pending' AND podcast_episodes.publication_status='historical' THEN 'pending' ELSE podcast_episodes.publication_status END,updated_at=now()`;
      if (historical || episode.type === 'unknown') continue;
      if (!episode.spotifyUrl || !episode.appleUrl) { waiting++; continue; }
      const [row] = await sql`SELECT publication_status FROM podcast_episodes WHERE guid=${guid}`;
      if (row?.publication_status === 'sent' || row?.publication_status === 'skipped') continue;
      if (!settings.enabled) continue;
      try {
        const podcastName = `AjaxPro ${episode.type === 'matchday' ? 'Matchday' : 'Café'}`;
        const announcementTemplate = typeof settings.template?.announcement === 'string' ? settings.template.announcement : 'Nieuwe aflevering van {podcast}: {titel}';
        const description = metadata?.description ? shortDescription(metadata.description) : '';
        const announcement = announcementTemplate.includes('{omschrijving}') ? announcementTemplate : `${announcementTemplate}\n\n{omschrijving}`;
        const body = announcement.replaceAll('{podcast}', podcastName).replaceAll('{titel}', episode.title).replaceAll('{omschrijving}', description).replace(/^@everyone\s*/i, '').trim();
        const text = `@everyone\n${(body || `Nieuwe aflevering van ${podcastName}: ${episode.title}`).slice(0, 2000)}`;
        const result = await publishDiscord({ idempotencyKey: `podcast:${episode.id}`, sourceType: 'podcast', sourceId: episode.id, text, embeds: [makeEmbed(episode, metadata)], allowedMentions: { parse: ['everyone'] }, actorDiscordUserId: 'system:podcast' });
        if (result.status === 'sent' || result.status === 'already_sent') await sql`UPDATE podcast_episodes SET publication_status='sent',published_at_discord=COALESCE(published_at_discord,now()),error=NULL,updated_at=now() WHERE guid=${guid}`;
        else if (result.status === 'failed' || result.status === 'unknown') await sql`UPDATE podcast_episodes SET publication_status='failed',error=${result.error},updated_at=now() WHERE guid=${guid}`;
      } catch (error) {
        await sql`UPDATE podcast_episodes SET publication_status='failed',error=${String(error).slice(0,500)},updated_at=now() WHERE guid=${guid}`;
        waiting++;
      }
    }
    await sql`UPDATE podcast_settings SET last_checked_at=now(),last_status=${waiting ? 'waiting' : 'ok'},last_error=NULL,updated_at=now() WHERE singleton=true`;
    return { status: waiting ? 'waiting' : 'ok', count: episodes.length, waiting, initialized: firstRun };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Onbekende podcastfout';
    await sql`UPDATE podcast_settings SET last_checked_at=now(),last_status='error',last_error=${message.slice(0,500)},updated_at=now() WHERE singleton=true`;
    return { status: 'error', count: 0, error: message };
  }
};
export const podcastFeedUrl = FEED;
