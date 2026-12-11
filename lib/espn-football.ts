import { teamNamesMatch } from "./team-name-match";
import type { FotMobSocialsMatch, FotMobMatchEvent } from "./fotmob-socials-parser";
import type { SocialMatchdayFixture } from "./socials-match-context";

const ORIGIN="https://site.api.espn.com/apis/site/v2/sports/soccer";
type Obj=Record<string,any>;
const obj=(v:any):Obj=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
const arr=(v:any):any[]=>Array.isArray(v)?v:[];
const num=(v:any)=>{if(v==null||v==="")return null;const n=Number(v);return Number.isFinite(n)?n:null};
const stat=(rows:any[],name:string)=>{const x=rows.find(row=>row?.name===name);return num(x?.value??x?.displayValue)};

export type EspnSnapshot={source:"espn";eventId:string;fetchedAt:string;sourceEndpoints:string[];raw:Obj;payload:FotMobSocialsMatch};
export type EspnSupplementResult={payload:FotMobSocialsMatch;usedFields:string[]};
export class EspnError extends Error { constructor(message:string,readonly status=502,options?:ErrorOptions){super(message,options)} }

const usable=(value:unknown)=>value!==null&&value!==undefined;
const playerKey=(value:unknown)=>String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const mergeStats=(base:any,supplement:any)=>Object.fromEntries(Object.keys(base).map(key=>[key,usable(base[key])?base[key]:supplement?.[key]??null]));

export const mergeEspnSupplement=(base:FotMobSocialsMatch,espn:FotMobSocialsMatch):EspnSupplementResult=>{
  const usedFields:string[]=[];
  const teamStats=mergeStats(base.teamStats,espn.teamStats) as FotMobSocialsMatch["teamStats"],opponentTeamStats=mergeStats(base.opponentTeamStats,espn.opponentTeamStats) as FotMobSocialsMatch["opponentTeamStats"];
  if(JSON.stringify(teamStats)!==JSON.stringify(base.teamStats)||JSON.stringify(opponentTeamStats)!==JSON.stringify(base.opponentTeamStats))usedFields.push("teamstats");
  const supplementByName=new Map(espn.players.map(player=>[playerKey(player.name),player]));
  const players=base.players.map(player=>{const supplement=supplementByName.get(playerKey(player.name));if(!supplement)return player;const merged=mergeStats(player,supplement) as FotMobSocialsMatch["players"][number];return merged});
  if(players.some((player,index)=>JSON.stringify(player)!==JSON.stringify(base.players[index])))usedFields.push("playerstats");
  const fotmobApi=base.fotmobApi?{...base.fotmobApi,
    events:base.fotmobApi.events.length?base.fotmobApi.events:espn.fotmobApi?.events??[],
    shots:base.fotmobApi.shots.length?base.fotmobApi.shots:espn.fotmobApi?.shots??[],
    lineups:base.fotmobApi.lineups??espn.fotmobApi?.lineups??null
  }:espn.fotmobApi;
  if(base.fotmobApi&&fotmobApi){if(!base.fotmobApi.events.length&&fotmobApi.events.length)usedFields.push("events");if(!base.fotmobApi.shots.length&&fotmobApi.shots.length)usedFields.push("shots");if(!base.fotmobApi.lineups&&fotmobApi.lineups)usedFields.push("lineups")}
  return {payload:{...base,teamStats,opponentTeamStats,players,fotmobApi},usedFields};
};

export const fotmobNeedsEspnSupplement=(snapshot:FotMobSocialsMatch)=>Boolean(!snapshot.fotmobApi||!snapshot.fotmobApi.shots.length||!snapshot.fotmobApi.events.length||!snapshot.fotmobApi.lineups||Object.values(snapshot.teamStats).some(value=>value===null)||Object.values(snapshot.opponentTeamStats).some(value=>value===null)||snapshot.players.some(player=>player.xg===null||player.xa===null));

const request=async(url:string,fetcher:typeof fetch)=>{let response:Response;try{response=await fetcher(url,{headers:{accept:"application/json"},signal:AbortSignal.timeout(15000)})}catch(error){throw new EspnError("ESPN is tijdelijk niet bereikbaar.",502,{cause:error})}if(!response.ok)throw new EspnError(`ESPN antwoordde met HTTP ${response.status}.`,502);try{return obj(await response.json())}catch(error){throw new EspnError("ESPN antwoordde geen geldige JSON.",502,{cause:error})}};
const team=(value:any)=>obj(value?.team);
const name=(value:any)=>String(value?.displayName??value?.shortDisplayName??"").trim()||null;
const side=(competition:any,homeAway:"home"|"away")=>obj(arr(competition?.competitors).find(x=>x?.homeAway===homeAway));

export const importEspnMatch=async(fixture:Pick<SocialMatchdayFixture,"home_team"|"away_team"|"kickoff_at">&Partial<Pick<SocialMatchdayFixture,"competition">>,options:{fetcher?:typeof fetch;now?:()=>Date}={}):Promise<EspnSnapshot>=>{
  const date=new Date(fixture.kickoff_at).toISOString().slice(0,10).replaceAll("-","");
  const fetcher=options.fetcher??fetch;
  const competitionName=String(fixture.competition??"").toLowerCase();
  const league = [
    ["conference league", "uefa.europa.conf"],
    ["europa league", "uefa.europa"],
    ["champions league", "uefa.champions"],
    ["eredivisie", "ned.1"],
    ["knvb", "ned.cup"],
    ["beker", "ned.cup"]
  ].find(([label]) => competitionName.includes(label))?.[1];
  if(!league)throw new EspnError("ESPN heeft geen gekoppelde competitie voor deze wedstrijd.",404);
  const scoreboard=`${ORIGIN}/${league}/scoreboard?dates=${date}`;
  const listing=await request(scoreboard,fetcher);
  const matchesFixture = (competition: Obj) =>
    teamNamesMatch(name(team(side(competition,"home"))) ?? "", fixture.home_team) &&
    teamNamesMatch(name(team(side(competition,"away"))) ?? "", fixture.away_team);
  const candidates = arr(listing.events).filter(event => matchesFixture(obj(event.competitions?.[0])));
  const event = candidates.length === 1 ? candidates[0] : null;
  if(!event?.id)throw new EspnError("ESPN-wedstrijd niet gevonden.",404);
  const endpoint=`${ORIGIN}/${league}/summary?event=${encodeURIComponent(event.id)}`;
  const summary=await request(endpoint,fetcher),competition=obj(summary.header?.competitions?.[0]),home=side(competition,"home"),away=side(competition,"away");
  if (!matchesFixture(competition)) throw new EspnError("ESPN-data hoort niet bij deze wedstrijd.", 404);
  const stats=(teamRow:any)=>{const rows=arr(teamRow?.statistics);const passes=stat(rows,"totalPasses"),accurate=stat(rows,"accuratePasses");return {possession:stat(rows,"possessionPct"),xg:null,xgot:null,shots:stat(rows,"totalShots"),shotsOnTarget:stat(rows,"shotsOnTarget"),corners:stat(rows,"wonCorners"),passes,accuratePasses:accurate,passAccuracy:passes&&accurate!==null?Math.round(accurate/passes*1000)/10:null,bigChances:null,fouls:stat(rows,"foulsCommitted"),yellowCards:stat(rows,"yellowCards"),redCards:stat(rows,"redCards")}};
  const homeStats=stats(arr(summary.boxscore?.teams).find((x:any)=>x.homeAway==='home')),awayStats=stats(arr(summary.boxscore?.teams).find((x:any)=>x.homeAway==='away'));
  const ajaxHome=teamNamesMatch(fixture.home_team,"Ajax"), ajax=ajaxHome?homeStats:awayStats, opponent=ajaxHome?awayStats:homeStats;
  const players=arr(summary.rosters).flatMap((roster:any)=>{const isAjax=teamNamesMatch(name(roster.team) ?? "", "Ajax");return isAjax?arr(roster.roster).map((player:any)=>{const rows=arr(player.statistics);return {fotmobId:null,optaId:null,name:player.athlete?.displayName??null,minutes:num(player.minutesPlayed),goals:stat(rows,"goals"),assists:stat(rows,"assists"),xg:null,xa:null,xgot:null,shots:stat(rows,"shots"),shotsOnTarget:stat(rows,"shotsOnTarget"),chancesCreated:stat(rows,"chancesCreated"),passes:stat(rows,"totalPasses"),accuratePasses:stat(rows,"accuratePasses"),passAccuracy:null,tackles:stat(rows,"tackles"),interceptions:stat(rows,"interceptions"),recoveries:stat(rows,"recoveries"),groundDuelsWon:null,aerialDuelsWon:null,duelsWon:null,rating:null}}):[]});
  const events:FotMobMatchEvent[]=arr(summary.keyEvents).map((x:any)=>({eventId:num(x.id),type:x.scoringPlay?"Goal":x.redCard?"Card":"Substitution",minute:num(String(x.clock?.displayValue??"").replace(/[^0-9].*/,"")),minuteAdded:null,playerId:num(x.athlete?.id),playerName:x.athlete?.displayName??null,assistPlayerId:null,assistPlayerName:null,teamId:num(x.team?.id),teamName:name(x.team),isHome:name(x.team)===name(team(home)),card:x.redCard?"Red":null,playerInId:null,playerInName:null,playerOutId:null,playerOutName:null}));
  const payload:any={match:{fotmobId:null,homeTeam:name(team(home)),awayTeam:name(team(away)),homeScore:num(home.score),awayScore:num(away.score),date:competition.date??fixture.kickoff_at,finished:competition.status?.type?.completed===true},teamStats:ajax,opponentTeamStats:opponent,players,fotmobApi:{source:"espn",matchId:Number(event.id),fetchedAt:(options.now??(()=>new Date()))().toISOString(),events,shots:[],lineups:{homeTeam:{players:arr(summary.rosters).find((x:any)=>x.homeAway==='home')?.roster??[]},awayTeam:{players:arr(summary.rosters).find((x:any)=>x.homeAway==='away')?.roster??[]}},formations:{home:null,away:null},teamStatsByPeriod:{},raw:summary}};
  return {source:"espn",eventId:String(event.id),fetchedAt:(options.now??(()=>new Date()))().toISOString(),sourceEndpoints:[scoreboard,endpoint],raw:summary,payload};
};
