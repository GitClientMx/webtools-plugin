# Privacy policy – Ruler Measurements (browser extension)

*Nederlandse versie: [PRIVACY.nl.md](PRIVACY.nl.md). Last updated: 12 December 2026.*

Ruler Measurements puts rulers and guides on a web page and measures areas and elements in pixels. **The extension collects nothing:** nothing is sent to the
developer or to anyone else, and there are no accounts, analytics, tracking or ads.

## What the extension does on a page

Only when you turn the rulers on, the extension adds a drawing layer to that page. With it, it:

- follows the mouse position and scrolling, to draw the rulers and measurements;
- with **Measure element**, reads the size, margin, padding, tag name, id and classes of the element you point at, and shows them in the side panel;
- responds to the H, V, C and Esc keys; key presses are not stored.

All of this happens in your browser. Page content is not stored or sent.

## What the extension stores

| Data | Where | Why |
|---|---|---|
| The positions of your guides, with the address of the page (without the part after `?`) | `storage.local`, on this device only | To restore the guides |
| Whether the rulers follow scrolling | side panel storage, on this device only | To remember your choice |

Nothing is synced. Press **C** to delete the guides of a page; removing the extension deletes everything it stored. The extension writes to the clipboard only
when you click to copy; it never reads the clipboard.

## Permissions

| Permission | Why |
|---|---|
| `sidePanel` | The controls and measurements are shown in the side panel. |
| `scripting` | To put the drawing layer on the active page. |
| `storage` | For the guides described above. |
| Access to websites (optional, requested on first use) | To draw the rulers on the page you are looking at. |

## Changes and contact

If this policy changes, the new version appears at the same address with a new date. Questions: open an issue at
<https://github.com/GitClientMx/webtools-plugin/issues>.
