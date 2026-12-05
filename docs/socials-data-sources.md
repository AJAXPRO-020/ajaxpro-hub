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

Imports bewaren providerdiagnostiek en overschrijven geen bestaande volledige providerdata met een incomplete response. De productiecron `/api/club-tools?view=socials-match-stats-retry` gebruikt `CRON_SECRET`, controleert alleen recent gespeelde incomplete wedstrijden en begrenst pogingen op basis van recente diagnostiek. Permanente 401/403-blokkades worden daardoor niet onbeperkt herhaald.
