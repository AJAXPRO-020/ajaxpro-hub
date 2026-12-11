import { loadSocialMatchdayFixtures, type SocialMatchdayFixture } from "./socials-match-context";
import { loadSocialsMatchStats } from "./socials-match-stats";
import { loadProviderSnapshots, loadSocialsMatchStatsSnapshot, saveSocialsMatchStatsSnapshot, saveSofaScoreSnapshot, saveEspnSnapshot } from "./socials-stats-snapshots";
import { importSofaScoreMatch } from "./sofascore-football";
import { fotmobNeedsEspnSupplement } from "./espn-football";
import { saveEspnFallback } from "./socials-espn-fallback";
import { saveProviderDiagnostics, type ProviderDiagnostic } from "./provider-diagnostics";
import { db } from "./motm-db";

export const socialsRetryWindow = (fixture: Pick<SocialMatchdayFixture, "kickoff_at" | "finished_at">) => {
  const kickoff = new Date(fixture.kickoff_at).getTime();
  const startsAt = fixture.finished_at ? new Date(fixture.finished_at).getTime() : kickoff + 105 * 60_000;
  return { startsAt, stopsAt: startsAt + 3 * 60 * 60_000 };
};

export const runSocialsRetry = async () => {
  const now = Date.now();
  const fixtures = (await loadSocialMatchdayFixtures()).filter(fixture => {
    const { startsAt, stopsAt } = socialsRetryWindow(fixture);
    return now >= startsAt && now < stopsAt;
  });
  const results: unknown[] = [];
  for (const fixture of fixtures) {
    const key = fixture.fixture_key;
    let snapshot = await loadSocialsMatchStatsSnapshot(key);
    if (snapshot && !fotmobNeedsEspnSupplement(snapshot)) continue;
    const diagnostics = await db()`SELECT provider,outcome,http_status,endpoint FROM socials_provider_diagnostics
      WHERE fixture_key=${key} AND created_at>now()-interval '6 hours'`;
    if (diagnostics.filter(row => row.provider === "fotmob" && String(row.endpoint).endsWith("/overview")).length >= 12) continue;
    const blocked = (provider: string) => diagnostics.some(row => row.provider === provider &&
      (row.outcome === "blocked" || row.http_status === 401 || row.http_status === 403));
    const collected: ProviderDiagnostic[] = [];
    const onDiagnostic = (diagnostic: ProviderDiagnostic) => collected.push(diagnostic);
    let needsEspnRefresh = false;
    if (!blocked("fotmob")) {
      try {
        const imported = await loadSocialsMatchStats(key, { fixtureLoader: async () => [fixture], onDiagnostic });
        if (imported.match.finished !== true) throw new Error("Wedstrijd is nog niet afgelopen.");
        needsEspnRefresh = snapshot?.match.fotmobId == null;
        await saveSocialsMatchStatsSnapshot(imported);
        snapshot = await loadSocialsMatchStatsSnapshot(key);
        results.push({ fixture: key, source: "fotmob", status: "saved" });
      } catch {
        results.push({ fixture: key, source: "fotmob", status: "unavailable" });
      }
    }
    const espn = (await loadProviderSnapshots(key)).espn as { status?: string; error?: string } | undefined;
    const espnBlocked = espn?.status === "failed" && /HTTP (401|403)/.test(espn.error ?? "");
    if ((!snapshot || fotmobNeedsEspnSupplement(snapshot)) && !espnBlocked && (espn?.status !== "success" || needsEspnRefresh)) {
      try {
        const usedFields = await saveEspnFallback(fixture, snapshot);
        snapshot = await loadSocialsMatchStatsSnapshot(key);
        results.push({ fixture: key, source: "espn", status: usedFields.length ? "saved" : "no_additions" });
      } catch (error) {
        await saveEspnSnapshot(key, { status: "failed", error: error instanceof Error ? error.message : "ESPN-import mislukt." });
        results.push({ fixture: key, source: "espn", status: "unavailable" });
      }
    }
    if (snapshot && !blocked("sofascore")) {
      try {
        await saveSofaScoreSnapshot(key, await importSofaScoreMatch(fixture, { onDiagnostic }));
      } catch {
        results.push({ fixture: key, source: "sofascore", status: "unavailable" });
      }
    }
    await saveProviderDiagnostics(key, collected);
  }
  return { checked: fixtures.length, results };
};
