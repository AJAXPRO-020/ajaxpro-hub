# Socials-databronnen

## Herkomst en fallbacks

- FotMob blijft primaire bron voor wedstrijdstats, spelersstats, ratings, xG/xA en shotmaps wanneer de HTML of een toegankelijke payload die velden bevat.
- ESPN is een aanvullende fallback voor Eredivisie (`ned.1`), KNVB Beker (`ned.cup`) en UEFA-competities, voor zover ESPN de wedstrijd publiceert. ESPN levert bewezen score, teamstats, gebeurtenissen, opstellingen en een deel van de spelerstats.
- ESPN levert niet betrouwbaar shotcoördinaten, individuele xG/xA of FotMob-ratings. Deze velden blijven ontbrekend wanneer FotMob ze niet levert.
- SofaScore blijft een optionele verrijkingsbron. De interne endpoints zijn niet publiek gegarandeerd en kunnen vanuit Vercel 403 geven; blokkades worden niet omzeild.

## Kaarten

| Kaart | Vereiste data | Primaire bron | Fallback | Beperking |
| --- | --- | --- | --- | --- |
| Wedstrijd in cijfers | teamstats | FotMob | ESPN | ESPN heeft geen xG/xGOT |
| Opvallend cijfer | teamstats, spelerstats | FotMob | ESPN | xG/xA/rating kunnen ontbreken |
| Schotenkaart | Ajax-shotcoördinaten | FotMob | geen | ESPN levert hier geen coördinaten |
| Uitblinker / Top 3 | spelerstats, foto’s | FotMob | ESPN-spelerstats | ratings kunnen ontbreken |
| Kaartvideo / video | wedstrijdstats | FotMob | ESPN | kaartinhoud blijft bronafhankelijk |
| Quote / Ajax Vandaag | lokale content | eigen bron | n.v.t. | geen providerafhankelijkheid |

## Betrouwbaarheid

Imports bewaren providerdiagnostiek en overschrijven geen bestaande volledige providerdata met een incomplete response. De bestaande Cloudflare Worker controleert iedere 15 minuten de beveiligde retry-route. Wedstrijden worden vanaf het einde van de wedstrijd maximaal drie uur gevolgd; daarna stopt de cyclus automatisch. Per ronde worden alleen recente incomplete snapshots verwerkt, met maximaal twaalf diagnostische pogingen per wedstrijd. De Worker gebruikt dezelfde HMAC-scheduler-authenticatie als de bestaande persconferentiecontrole; secrets worden niet naar de browser of logs geschreven. Permanente 401/403-blokkades worden niet onbeperkt herhaald.

## Productiecontrole 6 december 2026

De cyclus is in productie waargenomen voor Ajax — FC Utrecht. De snapshot werd compleet opgeslagen, ESPN werd geraadpleegd via `ned.1`, en SofaScore werd na HTTP 403 niet opnieuw gebruikt. De laatste diagnostiek viel binnen de drie-uursperiode; na het bereiken van de deadline is geen nieuwe poging opgeslagen. De statusweergave krijgt uit dezelfde productiegegevens de volgende controle of de stopreden.

De automatische cyclus is getest met de bestaande scheduler-tests en typecontrole. De volledige suite heeft één losstaande fout in `tests/player-registry.test.ts`: die test probeert `/opstelling-maker/script.js` buiten deze repository te openen. De fout raakt de Socials-import, Cloudflare Worker of Socials-statusweergave niet.
