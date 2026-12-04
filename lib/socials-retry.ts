import { loadSocialMatchdayFixtures } from "./socials-match-context";
import { loadSocialsMatchStats } from "./socials-match-stats";
import { loadSocialsMatchStatsSnapshot, saveSocialsMatchStatsSnapshot, saveSofaScoreSnapshot } from "./socials-stats-snapshots";
import { importSofaScoreMatch } from "./sofascore-football";
import { importEspnMatch } from "./espn-football";
import { db } from "./motm-db";

export const runSocialsRetry = async () => {
  const fixtures=(await loadSocialMatchdayFixtures()).filter(fixture=>{const kickoff=new Date(fixture.kickoff_at).getTime();return kickoff<=Date.now()&&Date.now()-kickoff<=48*60*60*1000});
  const results:unknown[]=[];
  for(const fixture of fixtures){const snapshot=await loadSocialsMatchStatsSnapshot(fixture.fixture_key);if(snapshot?.fotmobApi)continue;const [attempts]=await db()`SELECT count(*)::int AS count FROM socials_provider_diagnostics WHERE fixture_key=${fixture.fixture_key} AND created_at>now()-interval '48 hours'`;if(Number(attempts?.count??0)>=6)continue;try{const imported=await loadSocialsMatchStats(fixture.fixture_key);await saveSocialsMatchStatsSnapshot(imported);results.push({fixture:fixture.fixture_key,source:"fotmob",status:"complete"})}catch{if(snapshot)try{const fallback=await importEspnMatch(fixture),payload={...fallback.payload,fixtureKey:fixture.fixture_key,match:{...fallback.payload.match,fotmobId:snapshot.match.fotmobId,homeTeam:snapshot.match.homeTeam,awayTeam:snapshot.match.awayTeam}};await saveSocialsMatchStatsSnapshot(payload);results.push({fixture:fixture.fixture_key,source:"espn",status:"partial"})}catch{results.push({fixture:fixture.fixture_key,status:"unavailable"})}}try{await saveSofaScoreSnapshot(fixture.fixture_key,await importSofaScoreMatch(fixture))}catch{}}
  return {checked:fixtures.length,results};
};
