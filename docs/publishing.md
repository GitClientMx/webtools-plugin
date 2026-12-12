# Publiceren in Microsoft Edge Add-ons

## Voorbereiding in de repo (klaar)

- Tweetalig (`_locales/en`, `_locales/nl`), versie in `manifest.json`.
- Toegang tot websites is optioneel en wordt bij het eerste gebruik gevraagd.
- Privacybeleid: `PRIVACY.md` en `PRIVACY.nl.md`. Winkelteksten: `docs/store-listing.md`.
- `node scripts/test-e2e.mjs` (en met `LANGUAGE_UNDER_TEST=en`), `node scripts/make-icons.mjs`, `node scripts/make-screenshots.mjs`.
- `node scripts/package.mjs` controleert het pakket en maakt `release/liniaalmetingen-<versie>.zip`.

## Zelf te doen

1. **Testen met een schone installatie.** Verwijder de extensie, pak de zip uit, laad die map via `edge://extensions` en klik op **Linialen aan/uit**. Controleer
   dat Edge om toegang vraagt en dat de linialen daarna verschijnen. Dit kan de automatische test niet.
2. **Privacybeleid online.** Controleer dat <https://github.com/GitClientMx/webtools-plugin/blob/main/PRIVACY.md> zonder inloggen opent.
3. **Indienen** in [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/overview): nieuwe extensie, zip uploaden, talen Engels en Nederlands,
   teksten uit `store-listing.md`, logo en schermafbeeldingen, privacyvragen en permissie-uitleg, testnotities, **Publish**.
4. **Wachten op de review.** Bij afkeuring: aanpassen, versie verhogen, opnieuw indienen.

## Updates

Verhoog de versie in `manifest.json`, draai de tests en `node scripts/package.mjs`, en upload de nieuwe zip.
