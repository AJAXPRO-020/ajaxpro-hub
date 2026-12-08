# Vercel-inventarisatie — 6 december 2026

## Definitieve opschoning — 6 december 2026

De actieve productieapp is `ajaxpro-hub` (`ajaxpro.fans`, `www.ajaxpro.fans`). Een standaard `*.vercel.app`-domein in Vercel bewijst op zichzelf geen actieve deployment: bij `ajaxpro-club-v3` en `ajaxpro-motm-phase-1` staat expliciet **No Production Deployment** en **No Preview Deployments**. De huidige Hub-code bevat Club, MOTM en Socials zelf. De externe Opstelling Maker, Tactiekbord en Screenshot Editor blijven daarentegen afzonderlijke tools.

| Project | Oorspronkelijke functie | Huidige functie en afhankelijkheid | Advies |
|---|---|---|---|
| `ajaxpro-hub` | Geïntegreerde Hub | Actieve productieapp met hoofd­domeinen, API's en Socials. `main` is productiebranch. | **Behouden** |
| `opstelling-maker` | Opstelling Maker | `opstelling.ajaxpro.fans` is als productie­domein gekoppeld. De Hub linkt ernaar en staat deze origin toe voor de openbare selectie-API. Niet volledig geïntegreerd. | **Behouden** |
| `ajaxpro-tactics-board` | Tactiekbord | Actieve externe bestemming in `lib/portal-tools.config.ts`. Niet in de Hub geïntegreerd. | **Behouden** |
| `screenshot-bewerker` | Screenshot Editor | Actieve externe bestemming in `lib/portal-tools.config.ts`. Niet in de Hub geïntegreerd. | **Behouden** |
| `ajax-pro-tools` | Eerdere algemene AjaxPro-tools-host | De relevante Club-, MOTM- en Socials-routes staan inmiddels in de Hub. Er bestaat nog een productiedeployment en één dagelijkse cron; in de laatste 6 uur waren er 0 requests. | **Behouden** totdat oude publieke links zijn afgevangen; niet onderdeel van deze verwijderbatch |
| `ajaxpro-worktree` | Tijdelijke Hub-worktree | Geen Hub-verwijzing, geen cron en geen aantoonbaar verkeer in het beschikbare logvenster. | **Verwijderd** na controle; herstelbaar uit Git maar oude deployment-URL niet gegarandeerd |
| `socials-v2-worktree` | Socials-ontwikkelproject | Socials draait in Hub. Geen code-, Neon- of externe repositoryverwijzing; drie dubbele cronjobs stonden nog op het project. | **Verwijderd** |
| `ajaxpro-ilvy-work` | Tijdelijk werkproject | Geen code-, Neon- of externe repositoryverwijzing; drie dubbele cronjobs stonden nog op het project. | **Verwijderd** |
| `ajaxpro-og-image` | Tijdelijk image-werkproject | Bevestigd niet meer gebruikt door de eigenaar. Geen Hub-, GitHub-, Neon-, Discord- of Cloudflare-verwijzing; de Hub gebruikt eigen OG-assets. | **Verwijderd** |
| `ajaxpro-production-read-check` | Tijdelijk productiecontroleproject | Geen Hub-, GitHub-, Neon- of Cloudflare-verwijzing; geen actieve cron. | **Verwijderd** |
| `ajaxpro-club-v3` | Club-prototype | Club is in Hub geïntegreerd; Vercel toonde 0 B en geen deployments. | **Verwijderd** |
| `ajaxpro-motm-phase-1` | MOTM-prototype | MOTM is in Hub geïntegreerd; Vercel toonde 0 B en geen deployments. | **Verwijderd** |
| `crap`, `integration`, `sanders60` | Onduidelijke test- of persoonlijke projecten | Geen verwijzing in de huidige Hub-code. Eigenaarschap, externe URL-gebruik en rollbackfunctie zijn niet bewezen. | **Onzeker: behouden tot eigenaar/gebruik is vastgesteld** |

## Deployment-opruiming en opslag

Voor de opschoning meldde Vercel **10,48 GB deployment storage bij een limiet van 10 GB**. De projectverdeling was: `ajaxpro-hub` 3,38 GB, `socials-v2-worktree` 2,25 GB, `ajaxpro-ilvy-work` 2,25 GB, `ajaxpro-og-image` 1,77 GB, `ajax-pro-tools` 245,72 MB en `ajaxpro-worktree` 59,92 MB. De drie grote tijdelijke projecten waren samen dus de belangrijkste opslagposten.

Vercel toont geen exacte opslag per deployment, maar wel per project. Oude previews zijn daarom afzonderlijk verwijderd waar ze geen productie-, rollback- of demofunctie hadden. Productiedeployments en de expliciet behouden projecten zijn niet verwijderd. Direct na de opschoning rapporteerde de Vercel-meter nog **10,48 GB**; de CLI toont de verwijderde deployments niet meer. De opslagmeter loopt dus achter op de verwijdering; een latere meting is nodig om de uiteindelijke vrijgave te bevestigen.

## Reeds uitgevoerde omkeerbare optimalisaties

- GitHub-koppeling verwijderd bij `socials-v2-worktree`, `ajaxpro-ilvy-work` en `ajaxpro-og-image`. Daarmee vallen drie onnodige preview-builds per PR weg; bestaande deployments/configuratie zijn behouden.
- `ajaxpro-hub` blijft Git-gekoppeld. E-mail voor succesvolle Vercel-deployments en Git-integraties en de Vercel-PR-comments voor de Hub staan uit; fout-, beveiligings- en domeinmeldingen blijven aan.
- De expliciet goedgekeurde projecten `ajaxpro-og-image`, `socials-v2-worktree`, `ajaxpro-ilvy-work`, `ajaxpro-worktree`, `ajaxpro-production-read-check`, `ajaxpro-club-v3` en `ajaxpro-motm-phase-1` zijn verwijderd.
- Oude preview-deployments zonder productie-, rollback- of demofunctie zijn verwijderd. `ajaxpro-hub` en `ajax-pro-tools` zijn behouden.
- Geen database, domein, secret of omgevingsvariabele is verwijderd.
- Na verwijdering bleven in de Vercel-opslaggrafiek alleen tijdelijke hernoemde opslaglabels zichtbaar; ze waren niet meer aanwezig in `vercel ls --all`. Dit is als vertraagde Vercel-opslagadministratie geregistreerd, niet als achtergebleven actief project.

## Borging en controlegrens

Nieuwe functionaliteit wordt standaard binnen de bestaande `ajaxpro-hub`-infrastructuur gebouwd. Een nieuw Vercel-project is alleen toegestaan bij aantoonbare technische noodzaak én voorafgaand akkoord van de eigenaar. Tijdelijke previews worden na review opgeruimd. Oude `ajax-pro-tools`-links kunnen pas veilig worden afgevangen nadat een gecontroleerde redirect of equivalent binnen de Hub is voorbereid; dat is bewust niet stilzwijgend toegevoegd.

## Lokaal Git-probleem

De bestaande `socials-v2-worktree` was verouderd en bevatte lokale wijzigingen. De Git-preflight is vanuit die werkelijke worktree uitgevoerd en heeft een nieuwe, schone worktree vanaf `origin/main` op `codex/preflight-vercel-cleanup-final` onder `/private/tmp/vercel-cleanup-final` gemaakt. De oude worktree en lokale wijzigingen zijn niet aangepast, gereset of gestasht.
