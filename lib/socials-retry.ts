import { loadSocialMatchdayFixtures } from "./socials-match-context";
import { loadSocialsMatchStats } from "./socials-match-stats";
import { loadSocialsMatchStatsSnapshot, saveSocialsMatchStatsSnapshot, saveSofaScoreSnapshot, saveEspnSnapshot } from "./socials-stats-snapshots";
import { importSofaScoreMatch } from "./sofascore-football";
import { fotmobNeedsEspnSupplement, importEspnMatch, mergeEspnSupplement } from "./espn-football";
import { db } from "./motm-db";

export const runSocialsRetry = async () => {
  const fixtures=(await loadSocialMatchdayFixtures()).filter(fixture=>{const kickoff=new Date(fixture.kickoff_at).getTime();return kickoff<=Date.now()&&Date.now()-kickoff<=48*60*60*1000});
  const results:unknown[]=[];
  for(const fixture of fixtures){let snapshot=await loadSocialsMatchStatsSnapshot(fixture.fixture_key);if(snapshot?.fotmobApi&&!fotmobNeedsEspnSupplement(snapshot))continue;const [attempts]=await db()`SELECT count(*)::int AS count FROM socials_provider_diagnostics WHERE fixture_key=${fixture.fixture_key} AND created_at>now()-interval '48 hours'`;if(Number(attempts?.count??0)>=6)continue;try{const imported=await loadSocialsMatchStats(fixture.fixture_key);await saveSocialsMatchStatsSnapshot(imported);snapshot=await loadSocialsMatchStatsSnapshot(fixture.fixture_key);results.push({fixture:fixture.fixture_key,source:"fotmob",status:"complete"})}catch{results.push({fixture:fixture.fixture_key,source:"fotmob",status:"unavailable"})}if(snapshot&&fotmobNeedsEspnSupplement(snapshot))try{const fallback=await importEspnMatch(fixture),merged=mergeEspnSupplement(snapshot,fallback.payload);await saveEspnSnapshot(fixture.fixture_key,{status:"success",fetchedAt:fallback.fetchedAt,eventId:fallback.eventId,sourceEndpoints:fallback.sourceEndpoints,usedFields:merged.usedFields});if(merged.usedFields.length)await saveSocialsMatchStatsSnapshot({...merged.payload,fixtureKey:fixture.fixture_key});results.push({fixture:fixture.fixture_key,source:"espn",status:merged.usedFields.length?"partial":"no_additions"})}catch(error){await saveEspnSnapshot(fixture.fixture_key,{status:"failed",error:error instanceof Error?error.message:"ESPN-import mislukt."});results.push({fixture:fixture.fixture_key,source:"espn",status:"unavailable"})}try{await saveSofaScoreSnapshot(fixture.fixture_key,await importSofaScoreMatch(fixture))}catch{}}
  return {checked:fixtures.length,results};
};
