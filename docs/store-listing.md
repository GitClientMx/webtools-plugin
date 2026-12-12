# Tekst voor de winkelvermelding

Kant-en-klare teksten voor Microsoft Edge Add-ons (Partner Center). De naam en korte omschrijving komen uit `_locales/`; de rest vul je in de winkel in.

## Naam en omschrijvingen

**Naam:** Ruler Measurements (nl: Liniaalmetingen)

**Lange omschrijving (en):**

> Ruler Measurements puts pixel rulers on the web page you are viewing and shows your measurements in the browser's side panel.
>
> What you can do
> - Turn on a horizontal and a vertical ruler that follow scrolling, or keep them fixed on screen.
> - Drag an area to see its width, height, start and end point. Hold Shift for a straight line or a square.
> - Point at an element to see its size, margin and padding.
> - Drag guides out of the rulers, move them and see the distance between them. Guides are remembered per page.
> - Copy a measurement with one click.
>
> Privacy
> No accounts, no analytics, no tracking, nothing is sent anywhere. The extension asks for access to websites the first time you turn the rulers on.
>
> The interface is in English and Dutch and follows your browser language.

**Lange omschrijving (nl):**

> Liniaalmetingen zet linialen met pixelschaal op de webpagina die je bekijkt en toont je metingen in het zijpaneel van de browser.
>
> Wat je kunt doen
> - Een horizontale en een verticale liniaal aanzetten die meescrollen, of ze vast op het scherm houden.
> - Een gebied slepen en de breedte, hoogte, het begin- en eindpunt zien. Met Shift krijg je een rechte lijn of een vierkant.
> - Een element aanwijzen en de afmeting, marge en padding zien.
> - Hulplijnen vanaf de linialen slepen, verplaatsen en de afstand ertussen zien. Hulplijnen worden per pagina onthouden.
> - Een maat met één klik kopiëren.
>
> Privacy
> Geen accounts, geen analyse, geen tracking, er wordt niets verstuurd. De extensie vraagt toegang tot websites als je de linialen voor het eerst aanzet.
>
> De interface is in het Engels en Nederlands en volgt de taal van je browser.

## Overige velden

- **Categorie:** Developer tools (of Productiviteit).
- **Zoektermen (en):** ruler, pixel ruler, measure, guides, side panel, web design, layout.
- **Zoektermen (nl):** liniaal, pixels meten, hulplijnen, zijpaneel, webdesign, layout.
- **Ondersteuning / website:** <https://github.com/GitClientMx/webtools-plugin>
- **Privacybeleid (URL):** <https://github.com/GitClientMx/webtools-plugin/blob/main/PRIVACY.md> (controleer dat de pagina opent zonder inloggen).
- **Logo:** `store/logo-300.png`.
- **Schermafbeeldingen:** `store/screenshots/` (1280 × 800). Engels: `01-measure-en`, `02-element-en`, `03-guides-en`; Nederlands: `01-meten-nl`,
  `02-element-nl`, `03-hulplijnen-nl`. De pagina's erop zijn verzonnen.

## Partner Center: single purpose en permission justification (zo te plakken)

**Single purpose description:**

> Ruler Measurements lets the user measure the web page they are viewing: pixel rulers, guides, area and element measurements, with the values shown in the
> browser's side panel.

**sidePanel justification:**

> The controls and the measured values are shown in the browser's side panel, next to the page being measured.

**scripting justification:**

> When the user turns the rulers on, the extension injects its own bundled script into the active tab to draw the rulers, guides and measurement overlays.

**storage justification:**

> chrome.storage.local keeps the positions of the user's guides per page address, so they can be restored. This stays on the device; nothing is sent anywhere.

**Host permission justification** (optional `http://*/*` and `https://*/*`):

> The user can measure any web page, so the site cannot be listed in advance. Access is optional: it is requested with chrome.permissions.request when the user
> first turns the rulers on, and is only used to draw the overlay and read the size of elements the user points at. No page data is collected or transmitted.

**Vragen over gegevens:** de extensie verzamelt of verstuurt geen gebruikersgegevens en gebruikt geen externe code.

## Notities voor de testers (certificering)

> No account or setup is needed.
> 1. Open any normal web page and click the toolbar button to open the side panel.
> 2. Click "Rulers on/off" and allow access to websites when asked.
> 3. Click "Measure on/off" and drag on the page: the panel shows width, height, start and end.
> 4. Click "Measure element" and point at something on the page. Press Esc to stop.
> 5. Drag from a ruler onto the page to create a guide; drag it back to remove it. H, V and C also work.
