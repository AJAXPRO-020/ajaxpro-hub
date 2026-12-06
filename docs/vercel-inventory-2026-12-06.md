# Vercel-inventarisatie — 6 december 2026

## Besluitvoorstel, nog niets verwijderd

De actieve productieapp is `ajaxpro-hub` (`ajaxpro.fans`, `www.ajaxpro.fans`). Een standaard `*.vercel.app`-domein in Vercel bewijst op zichzelf geen actieve deployment: bij `ajaxpro-club-v3` en `ajaxpro-motm-phase-1` staat expliciet **No Production Deployment** en **No Preview Deployments**. De huidige Hub-code bevat Club, MOTM en Socials zelf. De externe Opstelling Maker, Tactiekbord en Screenshot Editor blijven daarentegen afzonderlijke tools.

| Project | Oorspronkelijke functie | Huidige functie en afhankelijkheid | Advies |
|---|---|---|---|
| `ajaxpro-hub` | Geïntegreerde Hub | Actieve productieapp met hoofd­domeinen, API's en Socials. `main` is productiebranch. | **Behouden** |
| `opstelling-maker` | Opstelling Maker | `opstelling.ajaxpro.fans` is als productie­domein gekoppeld. De Hub linkt ernaar en staat deze origin toe voor de openbare selectie-API. Niet volledig geïntegreerd. | **Behouden** |
| `ajaxpro-tactics-board` | Tactiekbord | Actieve externe bestemming in `lib/portal-tools.config.ts`. Niet in de Hub geïntegreerd. | **Behouden** |
| `screenshot-bewerker` | Screenshot Editor | Actieve externe bestemming in `lib/portal-tools.config.ts`. Niet in de Hub geïntegreerd. | **Behouden** |
| `ajax-pro-tools` | Eerdere algemene AjaxPro-tools-host | De relevante Club-, MOTM- en Socials-routes staan inmiddels in de Hub. Geen actuele Hub-verwijzing naar `ajax-pro-tools.vercel.app`; alleen oude README-vermelding. Vercel-overzicht meldde geen productie­deployment. | **Verwijderen voorstellen**, na laatste controle op externe bookmarks/webhooks en rollbackbehoefte |
| `ajaxpro-worktree` | Tijdelijke Hub-worktree | Alleen standaarddomein; geen Hub-verwijzing gevonden. Geen bekende productieafhankelijkheid. | **Verwijderen voorstellen**, na controle van deploymenthistorie en externe consumers |
| `socials-v2-worktree` | Socials-ontwikkelproject | Socials draait in Hub. Git-koppeling is al verwijderd; geen productiedomein of bekende runtime-afhankelijkheid. | **Verwijderen voorstellen** na archiefcontrole |
| `ajaxpro-ilvy-work` | Tijdelijk werkproject | Geen bekende Hub-afhankelijkheid; Git-koppeling is verwijderd. | **Verwijderen voorstellen** na archiefcontrole |
| `ajaxpro-og-image` | Tijdelijk image-werkproject | Geen bekende Hub-afhankelijkheid; Git-koppeling is verwijderd. | **Verwijderen voorstellen** na controle van eventuele extern gebruikte image-URL's |
| `ajaxpro-production-read-check` | Tijdelijk productiecontroleproject | Alleen standaarddomein, geen Hub-codeverwijzing. | **Verwijderen voorstellen** na archiefcontrole |
| `ajaxpro-club-v3` | Club-prototype | Club is in Hub geïntegreerd; Vercel toont geen productie- of previewdeployment. | **Verwijderen voorstellen** |
| `ajaxpro-motm-phase-1` | MOTM-prototype | MOTM is in Hub geïntegreerd; Vercel toont geen productie- of previewdeployment. | **Verwijderen voorstellen** |
| `crap`, `integration`, `sanders60` | Onduidelijke test- of persoonlijke projecten | Geen verwijzing in de huidige Hub-code. Eigenaarschap, externe URL-gebruik en rollbackfunctie zijn niet bewezen. | **Onzeker: behouden tot eigenaar/gebruik is vastgesteld** |

## Deployment-opruiming en opslag

Het Vercel-dashboard meldde **10,48 GB deployment storage bij een limiet van 10 GB**. Oude previews van gesloten PR's en tijdelijke worktree-branches op `ajaxpro-hub` en de af te bouwen werkprojecten zijn kandidaten voor verwijdering, mits ze geen actuele demo-, audit- of rollbackfunctie hebben. Behoud telkens de actieve productie­deployment en een bruikbare recente rollback. `ajaxpro-club-v3` en `ajaxpro-motm-phase-1` hebben volgens hun projectoverzicht geen deployments om op te ruimen.

Vercel toont in de geraadpleegde schermen geen exacte opslag per deployment of per project. Daardoor is de totale besparing **niet betrouwbaar in GB te berekenen**. Het minimum om onder de limiet te komen is 0,48 GB; voor voldoende toekomstige ruimte moet de daadwerkelijke opslag na elke batch worden gemeten. Geen besparingsclaim wordt aan een individueel project toegeschreven.

## Reeds uitgevoerde omkeerbare optimalisaties

- GitHub-koppeling verwijderd bij `socials-v2-worktree`, `ajaxpro-ilvy-work` en `ajaxpro-og-image`. Daarmee vallen drie onnodige preview-builds per PR weg; bestaande deployments/configuratie zijn behouden.
- `ajaxpro-hub` blijft Git-gekoppeld. E-mail voor succesvolle Vercel-deployments en Git-integraties en de Vercel-PR-comments voor de Hub staan uit; fout-, beveiligings- en domeinmeldingen blijven aan.
- Geen project, deployment, database, domein, secret of omgevingsvariabele is verwijderd.

## Borging en controlegrens

Koppel tijdelijke werkprojecten niet opnieuw aan de gedeelde Hub-repository zonder aantoonbare productie- of previewbehoefte. Controleer bij projecten die wel gekoppeld moeten blijven of een projectspecifieke Ignored Build Step past. De codecontrole van de actuele Hub bevestigt de expliciete externe links naar Opstelling Maker, Tactiekbord en Screenshot Editor; afwezigheid van andere links in de Hub bewijst niet dat derden geen oud domein aanroepen. Daarom moet die laatste afhankelijkheidscontrole vóór definitieve verwijdering plaatsvinden.

## Lokaal Git-probleem

De bestaande `socials-v2-worktree` was verouderd en bevatte een ongetrackt inventarisatiebestand. De Git-preflight is vanuit die werkelijke worktree uitgevoerd en heeft een nieuwe, schone worktree vanaf `origin/main` op `codex/preflight-vercel-cleanup-review` onder `/private/tmp/vercel-cleanup-review` gemaakt. De oude worktree en het ongetrackte document zijn niet aangepast, gereset of gestasht.
