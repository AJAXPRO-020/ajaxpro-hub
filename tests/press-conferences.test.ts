import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { allowedByRobots, sitemapLinks, dueLocalHour, daytimeLocalHour, mergeCandidates, parseAjaxArticle, type Fixture } from '../lib/press-conferences';
import { verifyPressSchedulerRequest, verifySocialsSchedulerRequest } from '../lib/press-scheduler-auth';
const fixtures: Fixture[] = [{fixture_key:'ajax-atalanta',home_team:'Ajax',away_team:'Atalanta',kickoff_at:'2026-10-22T19:00:00Z'}];
test('official article yields one dated match without invented time',()=>{
 const html='<h1>Ajax werkt toe naar Atalanta</h1><main>Na afloop van de training vond de persconferentie plaats. Datum: 21.10.2026</main>';
 const item=parseAjaxArticle(html,'https://www.ajax.nl/artikelen/persconferentie-atalanta/',fixtures,new Date('2026-11-06'),new Date('2026-10-21'));
 assert.equal(item?.fixtureKey,'ajax-atalanta'); assert.equal(item?.startsAt,null); assert.equal(item?.eventDate,'2026-10-21');
});
test('real Ajax announcement resolves event date from explicit weekday, not stale publication date',()=>{
 const html='<h1>Persco in aanloop naar Atalanta-thuis woensdag live te volgen</h1><p>In aanloop naar het duel met Atalanta vindt er woensdag een persconferentie plaats. Trainer Míchel Sánchez schuift samen met Marc ter Stegen vanaf 14:00 uur aan. Het persmoment is live te volgen op de Ajax-kanalen.</p><span>Datum:</span> 01.10.2026';
 const item=parseAjaxArticle(html,'https://www.ajax.nl/artikelen/persco-in-aanloop-naar-atalanta-thuis-woensdag-live-te-volgen/',fixtures,new Date('2026-10-21T12:00:00Z'),new Date('2026-10-21T11:42:53Z'));
 assert.equal(item?.eventDate,'2026-10-21');assert.equal(item?.startsAt?.toISOString(),'2026-10-21T12:00:00.000Z');
});
test('deduplicates links and candidates, preserving official source and YouTube link',()=>{
 assert.equal(sitemapLinks('<url><loc>https://www.ajax.nl/artikelen/persconferentie-a/</loc><lastmod>2026-11-06T08:00:00Z</lastmod></url>',new Date('2026-11-01')).length,1);
 const base={fixtureKey:'x',kind:'preview' as const,eventDate:'2026-11-06',startsAt:null,status:'announced' as const,sourceUrl:'https://www.youtube.com/watch?v=abcdefghijk',watchLinks:{YouTube:'https://www.youtube.com/watch?v=abcdefghijk'},priority:1};
 const merged=mergeCandidates([base,{...base,sourceUrl:'https://www.ajax.nl/artikelen/a/',priority:2,watchLinks:{'Ajax.nl':'https://www.ajax.nl/artikelen/a/'}}]);
 assert.equal(merged.length,1);assert.match(merged[0].sourceUrl,/ajax.nl/);assert.ok(merged[0].watchLinks.YouTube);
});
test('recent official articles are inspected even without a press keyword in the URL',()=>{
 const xml='<url><loc>https://www.ajax.nl/artikelen/ajax-werkt-toe-naar-psv/</loc><lastmod>2026-11-14T10:00:00Z</lastmod></url>';
 assert.equal(sitemapLinks(xml,new Date('2026-09-01'),new Date('2026-11-14T12:00:00Z')).length,1);
 assert.equal(sitemapLinks(xml,new Date('2026-09-01'),new Date('2026-11-18T12:00:00Z')).length,0);
 const article='<h1>Persconferentie in aanloop naar Atalanta</h1><p>Woensdag vindt de persconferentie plaats.</p><span>Datum:</span> 21.10.2026';
 assert.equal(parseAjaxArticle(article,'https://www.ajax.nl/artikelen/ajax-werkt-toe-naar-atalanta/',fixtures,new Date('2026-10-21'),new Date('2026-10-21'))?.fixtureKey,'ajax-atalanta');
});
test('local scheduling handles standard, match-eve and DST hours',()=>{
 assert.equal(dueLocalHour(new Date('2026-11-06T07:00:00Z'),[]),true);
 assert.equal(dueLocalHour(new Date('2026-11-06T08:00:00Z'),[]),false);
 assert.equal(dueLocalHour(new Date('2026-11-06T11:00:00Z'),[]),true);
 assert.equal(dueLocalHour(new Date('2026-07-06T06:00:00Z'),[]),true);
 assert.equal(dueLocalHour(new Date('2026-07-06T10:00:00Z'),[]),true);
 assert.equal(dueLocalHour(new Date('2026-10-25T07:00:00Z'),[]),true);
 assert.equal(dueLocalHour(new Date('2026-11-06T10:00:00Z'),[{...fixtures[0],kickoff_at:'2026-11-07T14:00:00Z'}]),true);
});
test('hourly source checks run only from 08:00 through 22:59 Dutch time',()=>{
 assert.equal(daytimeLocalHour(new Date('2026-11-14T06:07:00Z')),false);
 assert.equal(daytimeLocalHour(new Date('2026-11-14T07:07:00Z')),true);
 assert.equal(daytimeLocalHour(new Date('2026-11-14T21:07:00Z')),true);
 assert.equal(daytimeLocalHour(new Date('2026-11-14T22:07:00Z')),false);
 assert.equal(daytimeLocalHour(new Date('2026-07-14T05:07:00Z')),false);
 assert.equal(daytimeLocalHour(new Date('2026-07-14T06:07:00Z')),true);
 assert.equal(daytimeLocalHour(new Date('2026-07-14T20:07:00Z')),true);
 assert.equal(daytimeLocalHour(new Date('2026-07-14T21:07:00Z')),false);
});
test('robots disallow and more specific allow',()=>{
 assert.equal(allowedByRobots('User-agent: *\nDisallow: /artikelen/','/artikelen/a'),false);
 assert.equal(allowedByRobots('User-agent: *\nDisallow: /\nAllow: /artikelen/','/artikelen/a'),true);
 assert.equal(allowedByRobots('User-agent: *\nDisallow: /*.axd','/artikelen/persco/'),true);
 assert.equal(allowedByRobots('User-agent: *\nDisallow: /*.axd','/sitemap'),true);
 assert.equal(allowedByRobots('User-agent: *\nDisallow: /*.axd','/file.axd'),false);
});
test('Cloudflare cron signs the press and Socials endpoints; stale and wrong signatures fail',async()=>{
 const config=readFileSync(new URL('../cloudflare/press-conferences/wrangler.toml',import.meta.url),'utf8');
 const schedule=config.match(/^crons\s*=\s*(\[.*\])$/m);
 assert.ok(schedule);
 assert.deepEqual(JSON.parse(schedule[1]),['7 * * * *','0 * * * *','*/15 * * * *']);
 const worker=(await import('../cloudflare/press-conferences/worker.mjs')).default;
 const secret='press-conference-local-test-secret-0123456789';
 const before=globalThis.fetch;
 const calls:string[]=[];
 globalThis.fetch=async (input,init)=>{
   calls.push(String(input));
   assert.match(String(input),/^https:\/\/ajaxpro\.fans\/api\/(press-conferences\?action=check|club-tools\?view=socials-match-stats-retry)$/);
   const request=new Request(String(input),init);
   const isSocials=String(input).includes('socials-match-stats-retry');
   assert.equal(isSocials?verifySocialsSchedulerRequest(request,Math.floor(Date.now()/1000),secret):verifyPressSchedulerRequest(request,Math.floor(Date.now()/1000),secret),true);
   if(isSocials) assert.equal(verifySocialsSchedulerRequest(new Request('https://ajaxpro.fans/api/club-tools?view=socials-match-stats-retry',{headers:request.headers}),Math.floor(Date.now()/1000),secret),true);
   else assert.equal(verifyPressSchedulerRequest(new Request('https://ajaxpro.fans/api/press-conferences?view=press-conferences&action=check',{headers:request.headers}),Math.floor(Date.now()/1000),secret),true);
   if(isSocials) return Response.json({status:'not-due',count:0});
   assert.equal(verifyPressSchedulerRequest(new Request('https://ajaxpro.fans/api/press-conferences?view=socials&action=check',{headers:request.headers}),Math.floor(Date.now()/1000),secret),false);
   assert.equal(verifyPressSchedulerRequest(new Request('https://ajaxpro.fans/api/club-tools?view=press-conferences&action=check',{headers:request.headers}),Math.floor(Date.now()/1000),secret),true);
   assert.equal(verifyPressSchedulerRequest(new Request('https://ajaxpro.fans/api/club-tools?view=press-conferences&action=check&view=press-conferences',{headers:request.headers}),Math.floor(Date.now()/1000),secret),true);
   assert.equal(verifyPressSchedulerRequest(new Request('https://ajaxpro.fans/api/club-tools?view=socials&action=check',{headers:request.headers}),Math.floor(Date.now()/1000),secret),false);
   assert.equal(verifyPressSchedulerRequest(new Request('https://ajaxpro.fans/api/next-match?view=motm-announcement',{headers:request.headers}),Math.floor(Date.now()/1000),secret),false);
   assert.equal(verifyPressSchedulerRequest(request,Math.floor(Date.now()/1000)+301,secret),false);
   return Response.json({status:'not-due',count:0});
 };
 try { await worker.scheduled({cron:'7 * * * *'}, {PRESS_SCHEDULER_SECRET:secret}); assert.deepEqual(calls,['https://ajaxpro.fans/api/press-conferences?action=check','https://ajaxpro.fans/api/club-tools?view=socials-match-stats-retry']); }
 finally {globalThis.fetch=before;}
 const timestamp=String(Math.floor(Date.now()/1000));
 const wrong=createHmac('sha256','different-secret-01234567890123456789').update(`${timestamp}\nGET\n/api/press-conferences?action=check`).digest('hex');
 assert.equal(verifyPressSchedulerRequest(new Request('https://ajaxpro.fans/api/press-conferences?action=check',{headers:{'x-ajaxpro-timestamp':timestamp,'x-ajaxpro-signature':wrong}}),Number(timestamp),secret),false);
 assert.equal((await worker.fetch()).status,404);
});
