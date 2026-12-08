import { handleVideo } from "../lib/socials-video-http";
import {generateVandaagContent,vandaagMedia} from "../lib/ajax-vandaag-content";
import { redirect } from "../lib/discord-auth";
import { permissions } from "../lib/permissions.config";
import { DiscordRoleCheckUnavailable, getSessionWithCurrentRoles, getSessionWithPermission } from "../lib/server-permissions";
import { errorPage, page, pageHeader } from "../lib/motm-view";
import { renderToolsGrid, toolsForSession } from "../lib/portal-tools.config";
import { renderSocials } from "../api-impl/socials/index";
import { loadSocialsMatchStats, SocialsMatchStatsError } from "../lib/socials-match-stats";
import { loadProviderSnapshots, loadSocialsMatchStatsSnapshot, saveEspnSnapshot, saveSofaScoreSnapshot, saveSocialsMatchStatsSnapshot } from "../lib/socials-stats-snapshots";
import { loadProviderDiagnostics, saveProviderDiagnostics, type ProviderDiagnostic } from "../lib/provider-diagnostics";
import { importSofaScoreMatch, SofaScoreError } from "../lib/sofascore-football";
import { fotmobNeedsEspnSupplement, importEspnMatch, mergeEspnSupplement, EspnError } from "../lib/espn-football";
import { runSocialsRetry } from "../lib/socials-retry";
import { loadSocialMatchdayFixtures } from "../lib/socials-match-context";
import { loadSystemStatus, systemStatusMarkup } from "../lib/system-status";
import { contentHubPost } from "../api-impl/content-hub/index";
import { GET as pressGET, POST as pressPOST } from "../lib/press-conference-http";
import { publishDiscord } from "../lib/discord-publisher";
import { videoService } from "../lib/socials-video";
import { GET as playerRegistryGET, POST as playerRegistryPOST } from "../api-impl/player-registry-manage";
import { loadSocialsV2Settings, saveSocialsV2Settings } from "../lib/socials-v2-settings";
import { GET as podcastGET, POST as podcastPOST } from "../lib/podcast-http";
import { runPodcastCheck } from "../lib/podcast";
import { verifySocialsSchedulerRequest } from "../lib/press-scheduler-auth";

const MAX_SOCIALS_FUNCTION_UPLOAD = 3.5 * 1024 * 1024;

const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=UTF-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
async function get(request:Request){
  const view=new URL(request.url).searchParams.get("view") ?? (new URL(request.url).pathname==='/club/tools/player-registry'?'player-registry':null);
  if(view==="podcast-monitor"){
    const secret=process.env.PODCAST_SCHEDULER_SECRET?.trim();
    if(!secret||request.headers.get('authorization')!==`Bearer ${secret}`)return json({error:'Unauthorized'},401);
    const result=await runPodcastCheck();return json(result,result.status==='error'?503:200);
  }
  if(view==="content-hub"||view==="content-hub-upload-session"||view==="content-hub-download"||view==="content-hub-preview"){
    const session=await getSessionWithPermission(request,permissions.toolsSocials);
    if(!session)return redirect("/api/auth/discord-login?returnTo=/club/tools/content-hub");
    return contentHubPost(request,session);
  }
  if(view==="press-conferences")return pressGET(request);
  if(view==="podcast")return podcastGET(request);
  if(view==="socials-match-stats-retry"){
    if(request.headers.get("authorization")!==`Bearer ${process.env.CRON_SECRET?.trim()||""}`&&!verifySocialsSchedulerRequest(request))return new Response("Unauthorized",{status:401});
    return json(await runSocialsRetry());
  }
  if(view==="ajax-vandaag"||view==="ajax-vandaag-media"){
    const staff=await getSessionWithPermission(request,permissions.staffAccess);
    const allowed=staff&&await getSessionWithPermission(request,permissions.toolsSocials);
    if(!allowed)return json({error:"Geen toegang."},403);
    const url=new URL(request.url);
    try{
      if(view==="ajax-vandaag-media")return await vandaagMedia(url.searchParams.get("asset")??"")??json({error:"Beeld ontbreekt."},404);
      return json(await generateVandaagContent(url.searchParams.get("date")??"",Number(url.searchParams.get("variation")??0)));
    }catch(error){if(error instanceof RangeError)return json({error:error.message},400);console.error("Ajax Vandaag unavailable",error);return json({error:"Ajax Vandaag is tijdelijk niet beschikbaar."},503)}
  }
  const returnTo=view==="socials"||view==="socials-v2"||view==="socials-match-stats"?"/club/tools/socials":"/club/tools";
  if(view?.startsWith("socials-video")){
    const session=await getSessionWithCurrentRoles(request);
    if(!session)return json({error:"Geen toegang tot de staffomgeving."},401);
    const staff=await getSessionWithPermission(request,permissions.staffAccess);
    if(!staff)return json({error:"Geen toegang tot de staffomgeving."},403);
    const allowed=await getSessionWithPermission(request,permissions.toolsSocials);
    return allowed?handleVideo(request,allowed):json({error:"Geen toegang tot videogeneratie."},401);
  }
  const session=await getSessionWithCurrentRoles(request);
  if(!session)return redirect(`/api/auth/discord-login?returnTo=${returnTo}`);
  const staff=await getSessionWithPermission(request,permissions.staffAccess);
  if(!staff)return errorPage("Geen toegang","Deze staffomgeving is alleen beschikbaar voor Moderators, Admins en de Socials-rol.",403,session,"/club/stand","motm");
  if(view==="socials"||view==="socials-v2"){
    const allowed=await getSessionWithPermission(request,permissions.toolsSocials);
    if(!allowed)return errorPage("Geen toegang","Voor jouw Club-account is Socials niet beschikbaar.",403,session,"/club/tools","tools");
    const url=new URL(request.url);
    const localVideoPreview=process.env.NODE_ENV==="development"&&["localhost","127.0.0.1"].includes(url.hostname)&&url.searchParams.get("video-preview")==="1";
    return renderSocials(allowed,undefined,undefined,undefined,localVideoPreview,undefined,true);
  }
  if(view==="socials-match-stats"){
    const allowed=await getSessionWithPermission(request,permissions.toolsSocials);
    if(!allowed)return json({error:"forbidden"},403);
    const fixtureKey=new URL(request.url).searchParams.get("fixture")??"";
    try{const snapshot=await loadSocialsMatchStatsSnapshot(fixtureKey),providerSnapshots=await loadProviderSnapshots(fixtureKey),providerDiagnostics=await loadProviderDiagnostics(fixtureKey);if(!snapshot)return json({error:"Nog geen stats opgeslagen."},404);const api=snapshot.fotmobApi,providerSource=(api as any)?.source,fotmobState=api?(api.shots.length>0&&api.events.length>0&&Boolean(api.lineups)?"stored":"partial"):"missing",espnRecord:any=providerSnapshots.espn,espnState=!espnRecord?"not_requested":espnRecord.status==="failed"?"unavailable":Array.isArray(espnRecord.usedFields)&&espnRecord.usedFields.length?"partial":"success_no_additions",fixture=(await loadSocialMatchdayFixtures()).find(item=>item.fixture_key===fixtureKey),kickoff=fixture?new Date(fixture.kickoff_at).getTime():0,last=providerDiagnostics[0]?.created_at?new Date(providerDiagnostics[0].created_at).getTime():0,deadline=kickoff?kickoff+3*60*60*1000:0,active=Boolean(kickoff&&Date.now()<deadline&&(fotmobState!=="stored"||espnState==="not_requested")),nextAt=active?new Date(Math.max(Date.now(),last)+15*60*1000).toISOString():null;return json({...snapshot,providerSnapshots,providerDiagnostics,autoRetry:{active,nextAt,stopsAt:deadline?new Date(deadline).toISOString():null,reason:active?null:deadline&&Date.now()>=deadline?"Automatische controles gestopt na drie uur.":"Alle beschikbare gegevens zijn verwerkt."},providerStatuses:{fotmob:fotmobState,sofascore:providerSnapshots.sofascore?"stored":"missing",espn:espnState},providerDetails:{fotmob:fotmobState==="partial"?"Gedeeltelijk: opstellingen, gebeurtenissen en spelersdata; geen bruikbare shotcoördinaten.":"Volledig opgeslagen voor de beschikbare FotMob-velden.",sofascore:providerSnapshots.sofascore?"Aanvullende data opgeslagen.":"Geen data opgeslagen.",espn:espnState==="partial"?`Opgehaald; aangevuld: ${espnRecord.usedFields.join(", ")}.`:espnState==="success_no_additions"?"Opgehaald; geen aanvullende vergelijkbare gegevens beschikbaar.":espnState==="unavailable"?"Ophalen mislukt.":"Niet aangeroepen."}});}
    catch(error){
      if(error instanceof SocialsMatchStatsError)return json({error:error.message},error.status);
      console.error("Unable to load normalized Socials match statistics",error);
      return json({error:"Fout bij ophalen."},500);
    }
  }
  if(view==="socials-v2-settings"){
    const allowed=await getSessionWithPermission(request,permissions.toolsSocials);
    if(!allowed)return json({error:"Geen toegang."},403);
    try{return json({items:await loadSocialsV2Settings(new URL(request.url).searchParams.get("fixture")??"")});}
    catch(error){return json({error:error instanceof Error?error.message:"Instellingen konden niet worden geladen."},error instanceof RangeError?400:503)}
  }
  if(view==="system-status"){
    const cards=await loadSystemStatus();
    return page("Systeemstatus",systemStatusMarkup(cards),"/system-status.js?v=1",session,"tools",undefined,{stylesheets:["/system-status.css?v=3"]});
  }
  if(view==="player-registry") return playerRegistryGET(request);
  const tools=toolsForSession(session);
  return page("Staff-tools",`<main class="motm-main">${pageHeader("Staff-tools","Intern")}<p class="page-intro">Hulpmiddelen die bij jouw rechten horen.</p>${tools.length?renderToolsGrid(tools):'<section class="empty"><h2>Geen tools beschikbaar</h2><p>Voor jouw rol zijn er momenteel geen afzonderlijke tools beschikbaar.</p></section>'}</main>`,"",session,"tools");
}

export async function GET(request:Request){
  try { return await get(request); }
  catch (error) {
    if (!(error instanceof DiscordRoleCheckUnavailable)) throw error;
    return new Response("Discord is tijdelijk niet bereikbaar. Probeer het later opnieuw; je sessie blijft bewaard.", { status: 503, headers: { "Content-Type": "text/plain; charset=UTF-8", "Cache-Control": "private, no-store" } });
  }
}

export async function POST(request:Request){
  const view=new URL(request.url).searchParams.get("view") ?? (new URL(request.url).pathname==='/club/tools/player-registry'?'player-registry':null);
  if(view==="player-registry") return playerRegistryPOST(request);
  if(view==="socials-v2-settings"){
    const session=await getSessionWithPermission(request,permissions.toolsSocials);
    if(!session)return json({error:"Geen toegang."},403);
    const url=new URL(request.url),origin=request.headers.get("origin");
    if(origin&&origin!==url.origin||request.headers.get("sec-fetch-site")==="cross-site")return json({error:"Ongeldige herkomst."},403);
    try{
      const body=await request.json(),result=await saveSocialsV2Settings({fixtureKey:String(body.fixtureKey??""),generatorId:String(body.generatorId??""),settings:body.settings&&typeof body.settings==="object"&&!Array.isArray(body.settings)?body.settings:{},baseVersion:Number.isInteger(body.baseVersion)&&body.baseVersion>=0?body.baseVersion:0,actorDiscordUserId:session.userId});
      return json(result,'conflict' in result?409:200);
    }catch(error){return json({error:error instanceof Error?error.message:"Instellingen konden niet worden opgeslagen."},error instanceof RangeError||error instanceof SyntaxError?400:503)}
  }
  if(view==="socials-publish"){
    const session=await getSessionWithPermission(request,permissions.toolsSocials);
    if(!session)return json({error:"Geen toegang tot publiceren."},403);
    const url=new URL(request.url),origin=request.headers.get("origin");
    if(origin&&origin!==url.origin||request.headers.get("sec-fetch-site")==="cross-site")return json({error:"Ongeldige herkomst."},403);
    const form=await request.formData(),kind=String(form.get("kind")??""),text=String(form.get("text")??"").trim();
    try{
      if(kind==="video"){
        const jobId=String(form.get("jobId")??"");
        if(!/^[0-9a-f-]{36}$/i.test(jobId))return json({error:"Ongeldige video."},400);
        const job=await videoService().media(jobId);
        const response=await fetch(job.output_url!,{redirect:"error",signal:AbortSignal.timeout(55_000)});
        if(!response.ok)return json({error:"De video kon niet worden opgehaald."},502);
        const length=Number(response.headers.get("content-length"));
        if(Number.isFinite(length)&&length>10*1024*1024)return json({error:"Deze video is groter dan de Discord-uploadlimiet."},413);
        const data=new Uint8Array(await response.arrayBuffer());
        if(data.byteLength>10*1024*1024)return json({error:"Deze video is groter dan de Discord-uploadlimiet."},413);
        return json(await publishDiscord({idempotencyKey:`socials:video:${jobId}`,sourceType:"socials-video",sourceId:jobId,text,actorDiscordUserId:session.userId,attachment:{data,filename:`ajaxpro-socials-${jobId}.mp4`,mimeType:"video/mp4"}}));
      }
      if(kind!=="image")return json({error:"Ongeldig publicatietype."},400);
      const file=form.get("file");
      if(!(file instanceof File)||file.size>MAX_SOCIALS_FUNCTION_UPLOAD)return json({error:"Deze afbeelding is te groot voor de publicatiefunctie."},413);
      const sourceId=String(form.get("sourceId")??"").trim(),idempotencyKey=String(form.get("idempotencyKey")??"").trim();
      if(!sourceId||!idempotencyKey)return json({error:"Publicatiegegevens ontbreken."},400);
      return json(await publishDiscord({idempotencyKey,sourceType:"socials-image",sourceId,text,actorDiscordUserId:session.userId,attachment:{data:new Uint8Array(await file.arrayBuffer()),filename:file.name,mimeType:file.type}}));
    }catch(error){
      if(error instanceof RangeError||error instanceof TypeError)return json({error:error.message},400);
      console.error("Socials Discord publication failed",error instanceof Error?error.name:"unknown");
      return json({error:error instanceof Error?error.message:"Publiceren naar Discord mislukt."},503);
    }
  }
  if(view?.startsWith("content-hub")){
    const session=await getSessionWithPermission(request,permissions.toolsSocials);
    if(!session)return new Response("Forbidden",{status:403});
    return contentHubPost(request,session);
  }
  if(view==="press-conferences")return pressPOST(request);
  if(view==="podcast"){
    const session=await getSessionWithPermission(request,permissions.portalAccess);
    if(!session)return new Response("Unauthorized",{status:401});
    const staff=await getSessionWithPermission(request,permissions.staffAccess);
    if(!staff)return new Response("Forbidden",{status:403});
    return podcastPOST(request);
  }
  const internalImport=view==="socials-match-stats-import-internal";
  if(internalImport&&request.headers.get("authorization")!==`Bearer ${process.env.CRON_SECRET?.trim()||""}`)return new Response("Unauthorized",{status:401});
  const session=internalImport?null:await getSessionWithPermission(request,permissions.portalAccess);
  if(!internalImport&&!session)return new Response("Unauthorized",{status:401});
  const staff=internalImport?null:await getSessionWithPermission(request,permissions.staffAccess);
  if(!internalImport&&!staff)return new Response("Forbidden",{status:403});
  if(view==="socials-video"){
    const allowed=await getSessionWithPermission(request,permissions.toolsSocials);
    return allowed?handleVideo(request,allowed):json({error:"Geen toegang tot videogeneratie."},403);
  }
  if(view!=="socials-match-stats-import"&&!internalImport)return new Response("Method not allowed",{status:405,headers:{Allow:"GET"}});
  const allowed=internalImport||await getSessionWithPermission(request,permissions.toolsSocials);
  if(!allowed)return json({error:"forbidden"},403);
  let fixtureKey="";try{fixtureKey=String((await request.json())?.fixture??"")}catch{return json({error:"Ongeldige wedstrijd."},400)}
  try{
    const diagnostics:ProviderDiagnostic[]=[]; let stored=await loadSocialsMatchStatsSnapshot(fixtureKey),fotmobStatus:"success"|"stored"="stored";
    try{
      const imported=await loadSocialsMatchStats(fixtureKey,{onDiagnostic:diagnostic=>diagnostics.push(diagnostic)});
      await saveSocialsMatchStatsSnapshot(imported);
      stored=await loadSocialsMatchStatsSnapshot(fixtureKey);
      if(!stored||stored.match.fotmobId!==imported.match.fotmobId||stored.players.length!==imported.players.length)throw new SocialsMatchStatsError("Stats opgehaald, maar opslag kon niet worden bevestigd.",500);
      fotmobStatus="success";
    }catch(error){
      if(!stored)throw error;
      console.warn("FotMob import unavailable; using stored snapshot",error instanceof Error?error.name:"unknown");
    }
    if(stored&&fotmobNeedsEspnSupplement(stored)){
      try{
        const fixture=(await loadSocialMatchdayFixtures()).find(candidate=>candidate.fixture_key===fixtureKey);
        if(fixture){const espn=await importEspnMatch(fixture),merged=mergeEspnSupplement(stored,espn.payload);await saveEspnSnapshot(fixtureKey,{status:"success",fetchedAt:espn.fetchedAt,eventId:espn.eventId,sourceEndpoints:espn.sourceEndpoints,usedFields:merged.usedFields});if(merged.usedFields.length){await saveSocialsMatchStatsSnapshot({...merged.payload,fixtureKey});stored=await loadSocialsMatchStatsSnapshot(fixtureKey);}}
      }catch(error){await saveEspnSnapshot(fixtureKey,{status:"failed",error:error instanceof EspnError?error.message:"ESPN-import mislukt."});console.warn("ESPN fallback unavailable",error instanceof EspnError?error.message:error instanceof Error?error.name:"unknown")}
    }
    let sofaScoreError:string|null=null;
    try{
      const fixture=(await loadSocialMatchdayFixtures()).find(candidate=>candidate.fixture_key===fixtureKey);
      if(fixture)await saveSofaScoreSnapshot(fixtureKey,await importSofaScoreMatch(fixture,{onDiagnostic:diagnostic=>diagnostics.push(diagnostic)}));
    }catch(error){sofaScoreError=error instanceof SofaScoreError?error.message:"SofaScore-import mislukt.";console.warn("SofaScore enrichment unavailable",error instanceof Error?error.name:"unknown")}
    await saveProviderDiagnostics(fixtureKey,diagnostics);
    const providerSnapshots=await loadProviderSnapshots(fixtureKey),providerDiagnostics=await loadProviderDiagnostics(fixtureKey);
    const espnRecord:any=providerSnapshots.espn;
    const espnStatus=!espnRecord?"not_requested":espnRecord.status==="failed"?"unavailable":Array.isArray(espnRecord.usedFields)&&espnRecord.usedFields.length?"partial":"success_no_additions";
    return json({...stored,providerSnapshots,providerDiagnostics,providerWarnings:sofaScoreError?[sofaScoreError]:[],providerStatuses:{fotmob:fotmobStatus,sofascore:sofaScoreError?(providerSnapshots.sofascore?"stored":"unavailable"):"success",espn:espnStatus},providerDetails:{espn:espnStatus==="partial"?`Opgehaald; aangevuld: ${espnRecord.usedFields.join(", ")}.`:espnStatus==="success_no_additions"?"Opgehaald; geen aanvullende vergelijkbare gegevens beschikbaar.":espnStatus==="unavailable"?"Ophalen mislukt.":"Niet aangeroepen."}});
  }
  catch(error){
    if(error instanceof SocialsMatchStatsError)return json({error:error.message},error.status);
    console.error("Unable to import Socials match statistics",error);
    return json({error:"Fout bij ophalen."},500);
  }
}
