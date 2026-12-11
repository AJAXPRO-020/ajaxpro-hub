import { EspnError, importEspnMatch, mergeEspnSupplement } from "./espn-football";
import type { SocialMatchdayFixture } from "./socials-match-context";
import { hasUsableMatchStats } from "./socials-match-stats";
import { saveEspnSnapshot, saveSocialsMatchStatsSnapshot, type SocialsMatchStatsSnapshot } from "./socials-stats-snapshots";

export const saveEspnFallback = async (fixture: SocialMatchdayFixture, stored: SocialsMatchStatsSnapshot | null) => {
  const fallback = await importEspnMatch(fixture);
  if (!fallback.payload.match.finished || !hasUsableMatchStats(fallback.payload)) {
    throw new EspnError("ESPN heeft nog geen bruikbare eindstatistieken.", 409);
  }
  const { payload, usedFields } = stored?.match.fotmobId != null
    ? mergeEspnSupplement(stored, fallback.payload)
    : { payload: fallback.payload, usedFields: ["teamstats"] };
  if (usedFields.length) await saveSocialsMatchStatsSnapshot({ ...payload, fixtureKey: fixture.fixture_key });
  await saveEspnSnapshot(fixture.fixture_key, {
    status: "success", fetchedAt: fallback.fetchedAt, eventId: fallback.eventId,
    sourceEndpoints: fallback.sourceEndpoints, usedFields
  });
  return usedFields;
};
