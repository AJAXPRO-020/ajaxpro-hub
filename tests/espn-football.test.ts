import assert from "node:assert/strict";
import test from "node:test";
import { importEspnMatch, mergeEspnSupplement } from "../lib/espn-football";

test("ESPN fallback normaliseert teamstats, spelers, events en bewaart ontbrekende shotcoords als leeg", async () => {
  const responses: Record<string, any> = {
    "/apis/site/v2/sports/soccer/ned.cup/scoreboard": { events: [{ id: "401", competitions: [{ competitors: [{ homeAway: "home", team: { displayName: "Ajax Amsterdam" } }, { homeAway: "away", team: { displayName: "FC Den Bosch" } }] }] }] },
    "/apis/site/v2/sports/soccer/ned.cup/summary": { header: { competitions: [{ date: "2026-12-03T20:00:00Z", competitors: [{ homeAway: "home", team: { displayName: "Ajax Amsterdam" }, score: "5" }, { homeAway: "away", team: { displayName: "FC Den Bosch" }, score: "2" }], status: { type: { completed: true } } }] }, boxscore: { teams: [{ homeAway: "home", statistics: [{ name: "totalShots", value: 28 }, { name: "shotsOnTarget", value: 11 }] }, { homeAway: "away", statistics: [{ name: "totalShots", value: 9 }, { name: "shotsOnTarget", value: 4 }] }] }, rosters: [{ team: { displayName: "Ajax Amsterdam" }, roster: [{ athlete: { displayName: "Testspeler" } }] }], keyEvents: [{ id: "1", scoringPlay: true, clock: { displayValue: "19'" }, team: { displayName: "Ajax Amsterdam" } }] },
  };
  const result = await importEspnMatch({ home_team: "Ajax", away_team: "FC Den Bosch", competition: "KNVB Beker", kickoff_at: "2026-12-03T20:00:00Z" }, { fetcher: async input => new Response(JSON.stringify(responses[new URL(String(input)).pathname]), { status: 200 }) });
  assert.equal(result.eventId, "401");
  assert.equal(result.payload.teamStats.shots, 28);
  assert.equal(result.payload.players.length, 1);
  assert.equal(result.payload.fotmobApi?.events.length, 1);
  assert.deepEqual(result.payload.fotmobApi?.shots, []);
});

test("ESPN gebruikt de Eredivisie-route voor competitiewedstrijden", async () => {
  const requested:string[]=[];
  await importEspnMatch({home_team:"Ajax",away_team:"FC Utrecht",competition:"Eredivisie",kickoff_at:"2026-12-06T13:30:00Z"},{fetcher:async input=>{
    const url=new URL(String(input));requested.push(url.pathname);
    return new Response(JSON.stringify(url.pathname.endsWith("scoreboard")?{events:[{id:"402",competitions:[{competitors:[{homeAway:"home",team:{displayName:"Ajax"}},{homeAway:"away",team:{displayName:"FC Utrecht"}}]}]}]}:{header:{competitions:[{competitors:[{homeAway:"home",team:{displayName:"Ajax"}},{homeAway:"away",team:{displayName:"FC Utrecht"}}]}]}}));
  }});
  assert.deepEqual(requested,["/apis/site/v2/sports/soccer/ned.1/scoreboard","/apis/site/v2/sports/soccer/ned.1/summary"]);
});

test("ESPN vult uitsluitend ontbrekende vergelijkbare velden aan",()=>{
  const base:any={teamStats:{shots:null,xg:1.2},opponentTeamStats:{shots:null,xg:.4},players:[{name:"Testspeler",shots:null,xg:.3}],fotmobApi:{source:"fotmob-api",matchId:1,fetchedAt:"",events:[{eventId:1}],shots:[],lineups:{homeTeam:{}}}};
  const supplement:any={teamStats:{shots:28,xg:null},opponentTeamStats:{shots:9,xg:null},players:[{name:"Testspeler",shots:4,xg:null}],fotmobApi:{events:[{eventId:2}],shots:[{id:4}],lineups:{homeTeam:{players:[1]}}}};
  const result=mergeEspnSupplement(base,supplement);
  assert.equal(result.payload.teamStats.shots,28);
  assert.equal(result.payload.teamStats.xg,1.2);
  assert.equal(result.payload.players[0].shots,4);
  assert.equal(result.payload.players[0].xg,.3);
  assert.deepEqual(result.usedFields,["teamstats","playerstats","shots"]);
});
