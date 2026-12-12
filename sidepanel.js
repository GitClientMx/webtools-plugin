const rulersButton = document.getElementById('toggle');
const measureButton = document.getElementById('measure');
const status = document.getElementById('status');
const widthValue = document.getElementById('width');
const heightValue = document.getElementById('height');
const fromValue = document.getElementById('from');
const toValue = document.getElementById('to');
const versionLabel = document.getElementById('version');
const followBox = document.getElementById('follow');
const guideList = document.getElementById('guideList');
const horizontalValue = document.getElementById('horizontal');
const verticalValue = document.getElementById('vertical');

// De keuze voor meescrollen blijft bewaard in het paneel zelf; daar is geen extra toestemming voor nodig.
const FOLLOW_KEY = 'followScroll';

// De versie van deze extensie. Het script in de pagina onthoudt de versie waarmee het is geïnjecteerd, zo zien we of de pagina verouderd is.
const VERSION = chrome.runtime.getManifest().version;

const MEASURING = 'Meten staat aan: sleep over de pagina om een gebied te meten. Esc zet het uit.';
const NOT_MEASURING = 'Meten staat uit.';
const NO_RULERS = 'Zet eerst de linealen aan.';
const STALE = 'De pagina draait nog een oudere versie van de linealen. Klik op Linealen aan/uit om bij te werken.';
const NO_POINTER = 'Beweeg de muis over de pagina en probeer het opnieuw.';

versionLabel.textContent = `Versie ${VERSION}`;
followBox.checked = localStorage.getItem(FOLLOW_KEY) !== 'false';

// De functies hieronder draaien in de pagina (chrome.scripting.executeScript met func), dus ze mogen niets uit dit bestand gebruiken.

// Haalt linealen weg die door een oudere versie van de extensie zijn geplaatst; geeft terug of dat zo was.
function removeStaleRulers(version) {

  const rulers = window.__webtoolsRulers;

  if (rulers && rulers.version !== version) {
    rulers.remove();

    return true;
  }

  return false;
}

// Zet het meten aan of uit. Geeft 'none' (geen linealen), 'stale' (oude versie), 'on' of 'off' terug.
function pageToggleMeasure(version) {

  const rulers = window.__webtoolsRulers;

  if (!rulers) {
    return 'none';
  }

  if (rulers.version !== version) {
    return 'stale';
  }

  return rulers.toggleMeasure() ? 'on' : 'off';
}

// Voert een toets voor de hulplijnen uit. Geeft 'none', 'stale', 'done' of 'nopointer' (de muis stond niet op de pagina) terug.
function pageGuideKey(key, version) {

  const rulers = window.__webtoolsRulers;

  if (!rulers) {
    return 'none';
  }

  if (rulers.version !== version) {
    return 'stale';
  }

  return rulers.guideKey(key) ? 'done' : 'nopointer';
}

// Geeft de keuze voor meescrollen door. Geeft 'none', 'stale' of 'done' terug.
function pageSetFollow(follow, version) {

  const rulers = window.__webtoolsRulers;

  if (!rulers) {
    return 'none';
  }

  if (rulers.version !== version) {
    return 'stale';
  }

  rulers.setFollow(follow);

  return 'done';
}

// Leest de stand van de linealen op de pagina; null zonder linealen of bij een oudere versie.
function pageGetState(version) {

  const rulers = window.__webtoolsRulers;

  return rulers && rulers.version === version ? { measuring: rulers.isMeasuring(), guides: rulers.getGuides() } : null;
}

// Geeft het actieve tabblad van het venster waarin dit zijpaneel openstaat.
async function activeTab() {

  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });

  return tab;
}

// Toont per hulplijn een label met de positie.
function showGuides(element, values) {

  const chips = values.map((value) => {
    const chip = document.createElement('span');

    chip.className = 'chip';
    chip.textContent = `${value} px`;

    return chip;
  });

  element.replaceChildren(...(chips.length > 0 ? chips : ['–']));
}

// Toont of linealen en meten aan staan, en de hulplijnen van het actieve tabblad. We lezen de stand steeds uit de pagina zelf, zodat
// die ook klopt na het wisselen van tabblad, het herladen van de pagina of het opnieuw openen van het paneel.
async function refreshState() {

  let state = null;

  try {
    const tab = await activeTab();
    const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageGetState, args: [VERSION] });

    state = injection.result;
  } catch (error) {
    // Op een pagina waar extensies niet mogen komen zijn er geen linealen.
    console.debug('Stand van de linealen niet gelezen:', error);
  }

  const guides = state?.guides ?? { horizontal: [], vertical: [] };

  rulersButton.setAttribute('aria-pressed', String(state !== null));
  measureButton.setAttribute('aria-pressed', String(state?.measuring ?? false));
  guideList.hidden = guides.horizontal.length === 0 && guides.vertical.length === 0;
  showGuides(horizontalValue, guides.horizontal);
  showGuides(verticalValue, guides.vertical);
}

// Dit gebeurt op pagina's waar extensies niet mogen komen (zoals edge://) of als er geen toegang is tot dit tabblad.
// De echte melding staat erbij, zodat duidelijk is wat er misgaat.
function showFailure(error) {

  status.textContent = `Hier kunnen geen linealen getekend worden. Open een gewone webpagina en probeer het opnieuw. (${error.message})`;
  console.error('Actie op de pagina mislukt:', error);
}

// Zet de linealen aan of uit. Draait de pagina nog een oudere versie (de extensie is herladen zonder de pagina te herladen),
// dan halen we die eerst weg, zodat er daarna de nieuwste versie staat.
async function toggleRulers() {

  try {
    const tab = await activeTab();
    const [cleanup] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: removeStaleRulers, args: [VERSION] });
    const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['ruler.js'] });

    if (injection.result) {
      // Een nieuw geplaatste lineaal scrollt standaard mee; hier geven we de bewaarde keuze door.
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageSetFollow, args: [followBox.checked, VERSION] });
    }

    if (!injection.result) {
      status.textContent = 'De linealen staan uit.';
    } else {
      status.textContent = cleanup.result ? `De linealen zijn bijgewerkt naar versie ${VERSION} en staan aan.` : 'De linealen staan aan.';
    }
  } catch (error) {
    showFailure(error);
  }

  await refreshState();
}

// Bewaart de keuze en past die toe op de linealen die er al staan. Staan ze uit, dan geldt de keuze zodra je ze aanzet.
async function changeFollow() {

  const follow = followBox.checked;

  localStorage.setItem(FOLLOW_KEY, String(follow));

  try {
    const tab = await activeTab();
    const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageSetFollow, args: [follow, VERSION] });

    if (injection.result === 'stale') {
      status.textContent = STALE;
    } else {
      status.textContent = follow ? 'De linealen scrollen mee.' : 'Alles blijft op zijn plek op het scherm, ook als je scrolt.';
    }
  } catch (error) {
    showFailure(error);
  }
}

// Vraagt het script in de pagina om het meten aan of uit te zetten; dat bestaat alleen als de linealen aan staan.
async function toggleMeasure() {

  try {
    const tab = await activeTab();
    const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageToggleMeasure, args: [VERSION] });
    const outcome = injection.result;

    if (outcome === 'none') {
      status.textContent = NO_RULERS;
    } else if (outcome === 'stale') {
      status.textContent = STALE;
    } else {
      status.textContent = outcome === 'on' ? MEASURING : NOT_MEASURING;
    }
  } catch (error) {
    showFailure(error);
  }
}

// Na een klik op een knop staat de toetsenbordfocus in het paneel. H, V en C (hulplijnen) geven we daarom door aan de pagina,
// die zelf onthoudt waar de muis stond. Lukt het niet, dan zeggen we dat, zodat er niet stil niets gebeurt.
async function forwardGuideKey(key) {

  try {
    const tab = await activeTab();
    const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageGuideKey, args: [key, VERSION] });
    const outcome = injection.result;

    if (outcome === 'none') {
      status.textContent = NO_RULERS;
    } else if (outcome === 'stale') {
      status.textContent = STALE;
    } else if (outcome === 'nopointer' && key !== 'c') {
      status.textContent = NO_POINTER;
    }
  } catch (error) {
    status.textContent = `Hulplijn zetten mislukt. (${error.message})`;
    console.error('Hulplijn-toets doorgeven mislukt:', error);
  }
}

// De pagina meldt de meting terwijl je sleept, en of het meten aan of uit staat (bijvoorbeeld na Esc of als de linealen uitgaan).
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'webtools-measure') {
    fromValue.textContent = `X ${message.from.x} · Y ${message.from.y}`;
    toValue.textContent = `X ${message.to.x} · Y ${message.to.y}`;
    widthValue.textContent = message.width;
    heightValue.textContent = message.height;
  } else if (message.type === 'webtools-guides') {
    refreshState();
  } else if (message.type === 'webtools-measure-state') {
    status.textContent = message.active ? MEASURING : NOT_MEASURING;
    refreshState();
  }
});

document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();

  if (event.ctrlKey || event.altKey || event.metaKey || event.repeat || !['h', 'v', 'c'].includes(key)) {
    return;
  }

  forwardGuideKey(key);
});

rulersButton.addEventListener('click', toggleRulers);
measureButton.addEventListener('click', toggleMeasure);
followBox.addEventListener('change', changeFollow);
chrome.tabs.onActivated.addListener(refreshState);
chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === 'complete') {
    refreshState();
  }
});
refreshState();
