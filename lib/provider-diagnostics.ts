import { db } from "./motm-db";

export type ProviderName = "fotmob" | "sofascore";
export type ProviderOutcome = "success" | "timeout" | "blocked" | "http_error" | "parser_error" | "not_found" | "error";
export type ProviderDiagnostic = {
  provider: ProviderName; endpoint: string; httpStatus: number | null; durationMs: number;
  outcome: ProviderOutcome; errorMessage: string | null; responseSummary: Record<string, unknown>;
};

export const safeEndpoint = (value: string) => {
  try {
    const url = new URL(value);
    for (const key of [...url.searchParams.keys()]) if (/token|key|secret|authorization|signature|api_key/i.test(key)) url.searchParams.set(key, "[REDACTED]");
    return url.toString();
  } catch { return "[invalid endpoint]"; }
};

export const safeErrorMessage = (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/([?&](?:token|key|secret|authorization|signature|api_key)=)[^&\s]+/gi, "$1[REDACTED]").slice(0, 500);
};

export const saveProviderDiagnostics = async (fixtureKey: string, diagnostics: readonly ProviderDiagnostic[]) => {
  if (!diagnostics.length) return;
  await db().begin(async tx => {
    for (const diagnostic of diagnostics) {
      await tx`INSERT INTO socials_provider_diagnostics
        (fixture_key,provider,endpoint,http_status,duration_ms,outcome,error_message,response_summary)
        VALUES(${fixtureKey},${diagnostic.provider},${safeEndpoint(diagnostic.endpoint)},${diagnostic.httpStatus},${diagnostic.durationMs},${diagnostic.outcome},${diagnostic.errorMessage},${tx.json(diagnostic.responseSummary as any)})`;
    }
  });
};

export const loadProviderDiagnostics = async (fixtureKey: string) =>
  await db()`SELECT provider,endpoint,http_status,duration_ms,outcome,error_message,response_summary,created_at
    FROM socials_provider_diagnostics WHERE fixture_key=${fixtureKey} ORDER BY created_at DESC LIMIT 100`;
