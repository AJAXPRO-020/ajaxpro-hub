import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchIlvyEpisodes, nextPodcastCheck, parseIlvyResponse, parsePodcastFeed, spotifyEpisode } from '../lib/podcast';

test('ILVY levert Café en Matchday met directe platformlinks en stabiele id',()=>{
  const rows=parseIlvyResponse({podcasts:[{podcast_id:37,name:'AjaxPro Café',episodes:[
    {id:'360a0fdf1b18',title:'S03E19 | Café',published:'2026-11-30T21:02:16Z',links:{spotify:'https://open.spotify.com/episode/2L6PchFD3rAq5I4OeT24D4',apple:'https://podcasts.apple.com/nl/podcast/aflevering/id1777016132?i=1000804928684'},complete:true},
    {id:'cdd63815658f',title:'S01E23 | Matchday',published:'2026-11-28T10:00:00Z',links:{spotify:'https://open.spotify.com/episode/58QsVYeqhHo8UTpTfSDwDo'},complete:false},
  ]}]});
  assert.deepEqual(rows.map(x=>x.type),['matchday','cafe']);
  assert.equal(rows[1].id,'360a0fdf1b18');
  assert.match(rows[1].appleUrl!,/podcasts\.apple\.com/);
  assert.equal(rows[0].appleUrl,null);
});

test('ILVY antwoord weigert ontbrekende ids en onbetrouwbare platformhosts',()=>{
  assert.throws(()=>parseIlvyResponse({podcasts:[{episodes:[{title:'Café',published:'2026-11-30T21:02:16Z'}]}]}),/id/);
  const [row]=parseIlvyResponse({podcasts:[{episodes:[{id:'abcdef123456',title:'Café',published:'2026-11-30T21:02:16Z',links:{spotify:'https://open.spotify.com.evil.example/episode/x',apple:'http://podcasts.apple.com/episode/x'}}]}]});
  assert.equal(row.spotifyUrl,null);assert.equal(row.appleUrl,null);
});

test('ontbrekende ILVY-link faalt gesloten',async()=>{
  const previous=process.env.ILVY_PODCAST_API_URL;delete process.env.ILVY_PODCAST_API_URL;
  try { await assert.rejects(fetchIlvyEpisodes(async()=>({podcasts:[]})),/ontbreekt/); }
  finally { if(previous===undefined)delete process.env.ILVY_PODCAST_API_URL;else process.env.ILVY_PODCAST_API_URL=previous; }
});

test('podcast feed classificeert Café en Matchday',()=>{
  const items=parsePodcastFeed(`<rss><channel><item><guid>a</guid><title><![CDATA[AjaxPro Café - aflevering 1]]></title><pubDate>Mon, 01 Dec 2026 10:00:00 GMT</pubDate><enclosure url="https://omny/audio-a.mp3"/></item><item><guid>b</guid><title>AjaxPro Matchday #2</title><pubDate>Tue, 02 Dec 2026 10:00:00 GMT</pubDate><enclosure url="https://omny/audio-b.mp3"/></item></channel></rss>`);
  assert.deepEqual(items.map(x=>x.type),['cafe','matchday']);
  assert.equal(items[0].guid,'a');
});

test('Omny-coverlink decodeert XML-entiteiten voor Discord en Staff',()=>{
  const [item]=parsePodcastFeed('<rss><item><guid>cover</guid><title>AjaxPro Café</title><itunes:image href="https://www.omnycontent.com/image.jpg?t=1&amp;size=Large"/></item></rss>');
  assert.equal(item.imageUrl,'https://www.omnycontent.com/image.jpg?t=1&size=Large');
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
  assert.equal(nextPodcastCheck(new Date('2026-03-28T22:30:00Z')).toISOString(),'2026-03-29T06:00:00.000Z');
  assert.equal(nextPodcastCheck(new Date('2026-10-24T21:30:00Z')).toISOString(),'2026-10-25T07:00:00.000Z');
});

test('zonder credentials wordt geen Spotify-match verzonnen',async()=>{
  const oldId=process.env.SPOTIFY_CLIENT_ID,oldSecret=process.env.SPOTIFY_CLIENT_SECRET,oldMock=process.env.SPOTIFY_MOCK;
  delete process.env.SPOTIFY_CLIENT_ID;delete process.env.SPOTIFY_CLIENT_SECRET;delete process.env.SPOTIFY_MOCK;
  try { const result=await spotifyEpisode({guid:'missing',title:'Geen match',description:'',publishedAt:null,imageUrl:null,url:'https://omny.example/audio.mp3',spotifyUrl:null,type:'cafe'}); assert.equal(result,null); }
  finally { if(oldId===undefined)delete process.env.SPOTIFY_CLIENT_ID;else process.env.SPOTIFY_CLIENT_ID=oldId;if(oldSecret===undefined)delete process.env.SPOTIFY_CLIENT_SECRET;else process.env.SPOTIFY_CLIENT_SECRET=oldSecret;if(oldMock===undefined)delete process.env.SPOTIFY_MOCK;else process.env.SPOTIFY_MOCK=oldMock; }
});
