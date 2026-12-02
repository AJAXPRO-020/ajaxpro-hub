import test from 'node:test';
import assert from 'node:assert/strict';
import { nextPodcastCheck, parsePodcastFeed, spotifyEpisode } from '../lib/podcast';

test('podcast feed classificeert Café en Matchday',()=>{
  const items=parsePodcastFeed(`<rss><channel><item><guid>a</guid><title><![CDATA[AjaxPro Café - aflevering 1]]></title><pubDate>Mon, 01 Dec 2026 10:00:00 GMT</pubDate><enclosure url="https://omny/audio-a.mp3"/></item><item><guid>b</guid><title>AjaxPro Matchday #2</title><pubDate>Tue, 02 Dec 2026 10:00:00 GMT</pubDate><enclosure url="https://omny/audio-b.mp3"/></item></channel></rss>`);
  assert.deepEqual(items.map(x=>x.type),['cafe','matchday']);
  assert.equal(items[0].guid,'a');
});

test('Spotify mock levert een directe episode-link zonder credentials',async()=>{
  const old=process.env.SPOTIFY_MOCK;process.env.SPOTIFY_MOCK='1';
  try { const result=await spotifyEpisode({guid:'a',title:'AjaxPro Café test',description:'',publishedAt:null,imageUrl:null,url:'https://omny/audio.mp3',spotifyUrl:null,type:'cafe'}); assert.match(result!.url,/open\.spotify\.com\/episode/); }
  finally { if(old===undefined)delete process.env.SPOTIFY_MOCK;else process.env.SPOTIFY_MOCK=old; }
});

test('volgende podcastcontrole respecteert Europe/Amsterdam en nachtvenster',()=>{
  assert.equal(nextPodcastCheck(new Date('2026-01-15T07:30:00Z')).toISOString(),'2026-01-15T08:00:00.000Z');
  assert.equal(nextPodcastCheck(new Date('2026-01-15T22:30:00Z')).toISOString(),'2026-01-16T07:00:00.000Z');
  assert.equal(nextPodcastCheck(new Date('2026-07-15T21:30:00Z')).toISOString(),'2026-07-16T06:00:00.000Z');
  assert.equal(nextPodcastCheck(new Date('2026-07-15T22:30:00Z')).toISOString(),'2026-07-16T06:00:00.000Z');
});

test('zonder credentials wordt geen Spotify-match verzonnen',async()=>{
  const oldId=process.env.SPOTIFY_CLIENT_ID,oldSecret=process.env.SPOTIFY_CLIENT_SECRET,oldMock=process.env.SPOTIFY_MOCK;
  delete process.env.SPOTIFY_CLIENT_ID;delete process.env.SPOTIFY_CLIENT_SECRET;delete process.env.SPOTIFY_MOCK;
  try { const result=await spotifyEpisode({guid:'missing',title:'Geen match',description:'',publishedAt:null,imageUrl:null,url:'https://omny.example/audio.mp3',spotifyUrl:null,type:'cafe'}); assert.equal(result,null); }
  finally { if(oldId===undefined)delete process.env.SPOTIFY_CLIENT_ID;else process.env.SPOTIFY_CLIENT_ID=oldId;if(oldSecret===undefined)delete process.env.SPOTIFY_CLIENT_SECRET;else process.env.SPOTIFY_CLIENT_SECRET=oldSecret;if(oldMock===undefined)delete process.env.SPOTIFY_MOCK;else process.env.SPOTIFY_MOCK=oldMock; }
});
