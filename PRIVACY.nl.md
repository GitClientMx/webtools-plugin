# Privacybeleid – Liniaalmetingen (browserextensie)

*English version: [PRIVACY.md](PRIVACY.md). Laatst bijgewerkt: 12 december 2026.*

Liniaalmetingen zet linialen en hulplijnen op een webpagina en meet gebieden en elementen in pixels. **De extensie verzamelt niets:** er gaat niets naar de
ontwikkelaar of naar anderen, en er zijn geen accounts, geen analyse, geen tracking en geen advertenties.

## Wat de extensie op een pagina doet

Alleen als je de linialen aanzet, voegt de extensie een tekenlaag toe aan die pagina. Daarmee ze:

- volgt de positie van de muis en het scrollen, om de linialen en metingen te tekenen;
- leest bij **Element meten** van het element dat je aanwijst de afmeting, marge, padding, tagnaam, id en klassen, en toont die in het zijpaneel;
- reageert op de toetsen H, V, C en Esc; toetsaanslagen worden niet bewaard.

Dit gebeurt allemaal in je browser. De inhoud van pagina's wordt niet bewaard of verstuurd.

## Wat de extensie bewaart

| Gegeven | Waar | Waarom |
|---|---|---|
| De posities van je hulplijnen, met het adres van de pagina (zonder het deel na `?`) | `storage.local`, alleen op dit apparaat | Om de hulplijnen terug te zetten |
| Of de linialen meescrollen | opslag van het zijpaneel, alleen op dit apparaat | Om je keuze te onthouden |

Er wordt niets gesynchroniseerd. Met **C** wis je de hulplijnen van een pagina; verwijder je de extensie, dan verdwijnt alles wat ze bewaarde. Naar het klembord
schrijft de extensie alleen als jij op kopiëren klikt; ze leest het klembord niet.

## Permissies

| Permissie | Waarom |
|---|---|
| `sidePanel` | De bediening en de meetwaarden staan in het zijpaneel. |
| `scripting` | Om de tekenlaag op de actieve pagina te zetten. |
| `storage` | Voor de hulplijnen hierboven. |
| Toegang tot websites (optioneel, gevraagd bij het eerste gebruik) | Om de linialen op de pagina te kunnen tekenen die je bekijkt. |

## Wijzigingen en contact

Verandert dit beleid, dan staat de nieuwe versie op hetzelfde adres met een nieuwe datum. Vragen: open een issue op
<https://github.com/GitClientMx/webtools-plugin/issues>.
