# Liniaalmetingen

Een Chrome-extensie (Manifest V3) voor Microsoft Edge met een knop die een zijpaneel (sidepanel) opent.

> Status: in ontwikkeling.

## Functionaliteit

- Een knop in de werkbalk van de browser.
- Een klik op de knop opent een sidepanel.
- In het sidepanel zet je met **Linialen aan/uit** een horizontale en een verticale liniaal op de actieve pagina. De schaal staat in CSS-pixels en loopt mee met het scrollen: de getallen zijn posities op de pagina, vanaf de linkerbovenhoek van het document. Een label toont de positie van de muis. Scrolt een webapp in een eigen vak (een element met een eigen scrollbalk dat minstens 40% van het venster beslaat), dan volgt de schaal dat vak en tellen de getallen vanaf de linkerbovenhoek van het vak. Kleinere scrollende delen, zoals een zijbalk, worden niet gevolgd.
- Met **Meten aan/uit** (alleen als de linialen aan staan) meet je een gebied: sleep op de pagina van punt A naar punt B. Het gebied tussen de twee punten wordt blauw gemarkeerd. Het vlak blijft op dezelfde plek op de pagina staan als je scrolt, en het zijpaneel toont tijdens het slepen het begin- en eindpunt, de breedte en de hoogte in CSS-pixels. Esc zet het meten uit. Het scrollwiel blijft werken tijdens het meten.
- Met het vinkje **Linialen scrollen mee** (standaard aan) kies je of de schaal het scrollen volgt. Staat het uit, dan tellen de linialen vanaf de linkerbovenhoek van het venster en blijven hulplijnen en meting op hun plek op het scherm. De keuze wordt onthouden.
- Met **Element meten** wijs je een element aan: de pagina markeert de inhoud (blauw), de padding en rand (groen) en de marge (oranje), en het paneel toont naam, afmeting, marge en padding. Een klik zet het element vast, Esc zet het uit.
- Hulplijnen zet je met H en V, of door vanaf een liniaal de pagina in te slepen. Je kunt ze verslepen; terug op de liniaal haalt de lijn weg. Op de pagina en in het paneel staat de afstand tussen de lijnen.
- Hulplijnen worden per pagina (adres zonder query) lokaal bewaard en komen terug als je de linialen weer aanzet, ook na herladen. C wist ze definitief.
- Houd Shift ingedrukt tijdens het meten voor een rechte lijn of een vierkant.
- Met **Kopiëren**, of een klik op een hulplijnwaarde, zet je de maat op het klembord.
- Toegang tot websites vraagt de extensie pas bij de eerste keer **Linialen aan/uit**.
- De knoppen in het zijpaneel zijn gekleurd als de linialen of het meten aan staan.
- Het zijpaneel toont de posities van de horizontale en verticale hulplijnen van het actieve tabblad.
- **Hulplijnen** om je te begeleiden: beweeg de muis over de pagina en druk op **H** voor een horizontale of **V** voor een verticale lijn op de plek van de muis. Bij elke lijn staat de positie in pixels, en de lijnen schuiven mee met de pagina. Druk je op dezelfde plek (binnen 4 px) nog eens op de toets, dan verdwijnt die lijn; **C** wist alle hulplijnen. De toetsen werken niet tijdens het typen in een invoerveld. Ze werken ook als het zijpaneel de toetsenbordfocus heeft (bijvoorbeeld direct na een klik op een knop daar): het paneel geeft ze dan door aan de pagina, die onthoudt waar de muis stond.

## Installatie

1. Open `edge://extensions` in Microsoft Edge.
2. Zet **Ontwikkelaarsmodus** aan.
3. Kies **Uitgepakte extensie laden** en selecteer de map van dit project.
4. Klik op het extensie-icoon in de werkbalk (eventueel via het puzzelstuk-menu) om het zijpaneel te openen.

## Gebruik

Volgt zodra er een eerste versie is.

## Ontwikkeling

De interface is Engels en Nederlands (`_locales/`) en volgt de taal van de browser. `node scripts/package.mjs` maakt het pakket voor de winkel; zie
[docs/publishing.md](docs/publishing.md) en het [privacybeleid](PRIVACY.nl.md).

Testen doe je met `node scripts/test-e2e.mjs` (Node 22 of nieuwer). Het script laadt een kopie van de extensie in een aparte headless Edge; een ander pad naar Edge geef je met `EDGE_PATH`. De vraag om toegang zelf is zo niet te testen.

Een pagina houdt het script van de linialen vast tot je hem herlaadt, ook als je de extensie herlaadt. Het zijpaneel vergelijkt daarom zijn versie (onderaan het paneel, uit `manifest.json`) met die van het script in de pagina. Is die ouder, dan meldt het paneel dat, en **Linialen aan/uit** werkt de pagina bij. Verhoog dus bij elke wijziging in `ruler.js` of het paneel het versienummer in `manifest.json`, anders merkt het paneel een oud script niet op.

Het icoon (dezelfde kat als in de andere extensies, hier in het blauw, met een venster met zijpaneel) wordt getekend door een script zonder afhankelijkheden. Na een wijziging aan het ontwerp maak je de PNG's in `icons/` opnieuw met:

```
node scripts/make-icons.mjs
```

## Licentie

Dit project valt onder de [MIT-licentie](LICENSE).
