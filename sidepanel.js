const rulersButton = document.getElementById('toggle');
const measureButton = document.getElementById('measure');
const elementButton = document.getElementById('element');
const copySizeButton = document.getElementById('copySize');
const copyElementButton = document.getElementById('copyElement');
const elementCard = document.getElementById('elementCard');
const elementName = document.getElementById('elementName');
const elementSize = document.getElementById('elementSize');
const elementMargin = document.getElementById('elementMargin');
const elementPadding = document.getElementById('elementPadding');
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

const t = (key, ...values) => chrome.i18n.getMessage(key, values.map(String));

// Zet alle vaste teksten in de taal van de browser. In de uitleg worden toetsen als [H] een kbd-element.
function translate() {

  document.documentElement.lang = t('lang');

  for (const element of document.querySelectorAll('[data-i18n]')) {
    const parts = t(element.dataset.i18n).split(/\[(\w+)\]/);
    const nodes = parts.map((part, index) => {
      if (index % 2 === 0) {
        return part;
      }

      const key = document.createElement('kbd');

      key.textContent = part;

      return key;
    });

    element.replaceChildren(...nodes);
  }
}

// De keuze voor meescrollen blijft bewaard in het paneel zelf; daar is geen extra toestemming voor nodig.
const FOLLOW_KEY = 'followScroll';

// De toegang tot websites vragen we pas bij het eerste gebruik (optional_host_permissions in manifest.json).
const ORIGINS = ['http://*/*', 'https://*/*'];

// De versie van deze extensie. Het script in de pagina onthoudt de versie waarmee het is geïnjecteerd, zo zien we of de pagina verouderd is.
const VERSION = chrome.runtime.getManifest().version;

const MEASURING = t('measuring');
const NOT_MEASURING = t('notMeasuring');
const ELEMENT = t('elementMode');
const NO_ACCESS = t('noAccess');
const NO_RULERS = t('noRulers');
const STALE = t('stale');
const NO_POINTER = t('noPointer');

translate();
versionLabel.textContent = t('version', VERSION);
followBox.checked = localStorage.getItem(FOLLOW_KEY) !== 'false';

// De functies hieronder draaien in de pagina (chrome.scripting.executeScript met func), dus ze mogen niets uit dit bestand gebruiken.

// Haalt linialen weg die door een oudere versie van de extensie zijn geplaatst; geeft terug of dat zo was.
function removeStaleRulers(version) {

  const rulers = window.__webtoolsRulers;

  if (rulers && rulers.version !== version) {
    rulers.remove();

    return true;
  }

  return false;
}

// Zet het meten van een gebied ('area') of een element ('element') aan of uit.
// Geeft 'none' (geen linialen), 'stale' (oude versie), 'on' of 'off' terug.
function pageToggleMode(mode, version) {

  const rulers = window.__webtoolsRulers;

  if (!rulers) {
    return 'none';
  }

  if (rulers.version !== version) {
    return 'stale';
  }

  const on = mode === 'element' ? rulers.toggleElement() : rulers.toggleMeasure();

  return on ? 'on' : 'off';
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

// Leest de stand van de linialen op de pagina; null zonder linialen of bij een oudere versie.
function pageGetState(version) {

  const rulers = window.__webtoolsRulers;

  return rulers && rulers.version === version ? { mode: rulers.getMode(), guides: rulers.getGuides() } : null;
}

// Geeft het actieve tabblad van het venster waarin dit zijpaneel openstaat.
async function activeTab() {

  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });

  return tab;
}

// Zet tekst op het klembord en meldt dat.
async function copy(text) {

  try {
    await navigator.clipboard.writeText(text);
    status.textContent = t('copied', text);
  } catch (error) {
    status.textContent = t('copyFailed', error.message);
  }
}

// Toont per hulplijn een knop met de positie (klikken kopieert die) en daarna de afstanden tussen de lijnen.
function showGuides(element, values) {

  const chips = values.map((value) => {
    const chip = document.createElement('button');

    chip.type = 'button';
    chip.className = 'chip';
    chip.textContent = `${value} px`;
    chip.addEventListener('click', () => copy(`${value} px`));

    return chip;
  });

  if (values.length > 1) {
    const gaps = document.createElement('span');

    gaps.className = 'gaps';
    gaps.textContent = t('gaps', values.slice(1).map((value, index) => `${value - values[index]} px`).join(', '));
    chips.push(gaps);
  }

  element.replaceChildren(...(chips.length > 0 ? chips : ['–']));
}

// Toont of linialen en meten aan staan, en de hulplijnen van het actieve tabblad. We lezen de stand steeds uit de pagina zelf, zodat
// die ook klopt na het wisselen van tabblad, het herladen van de pagina of het opnieuw openen van het paneel.
async function refreshState() {

  let state = null;

  try {
    const tab = await activeTab();
    const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageGetState, args: [VERSION] });

    state = injection.result;
  } catch (error) {
    // Op een pagina waar extensies niet mogen komen zijn er geen linialen.
    console.debug('Stand van de linialen niet gelezen:', error);
  }

  const guides = state?.guides ?? { horizontal: [], vertical: [] };

  rulersButton.setAttribute('aria-pressed', String(state !== null));
  measureButton.setAttribute('aria-pressed', String(state?.mode === 'area'));
  elementButton.setAttribute('aria-pressed', String(state?.mode === 'element'));
  elementCard.hidden = elementCard.hidden || state === null;
  guideList.hidden = guides.horizontal.length === 0 && guides.vertical.length === 0;
  showGuides(horizontalValue, guides.horizontal);
  showGuides(verticalValue, guides.vertical);
}

// Dit gebeurt op pagina's waar extensies niet mogen komen (zoals edge://) of als er geen toegang is tot dit tabblad.
// De echte melding staat erbij, zodat duidelijk is wat er misgaat.
function showFailure(error) {

  status.textContent = t('pageFailed', error.message);
  console.error('Actie op de pagina mislukt:', error);
}

// Zet de linialen aan of uit. Draait de pagina nog een oudere versie (de extensie is herladen zonder de pagina te herladen),
// dan halen we die eerst weg, zodat er daarna de nieuwste versie staat.
async function toggleRulers() {

  try {
    // Moet de eerste stap na de klik zijn, anders mag de browser niet om toestemming vragen. Is die er al, dan gebeurt er niets.
    if (!(await chrome.permissions.request({ origins: ORIGINS }))) {
      status.textContent = NO_ACCESS;

      return;
    }

    const tab = await activeTab();
    const [cleanup] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: removeStaleRulers, args: [VERSION] });
    const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['ruler.js'] });

    if (injection.result) {
      // Een nieuw geplaatste liniaal scrollt standaard mee; hier geven we de bewaarde keuze door.
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageSetFollow, args: [followBox.checked, VERSION] });
    }

    if (!injection.result) {
      status.textContent = t('rulersOff');
    } else {
      status.textContent = cleanup.result ? t('rulersUpdated', VERSION) : t('rulersOn');
    }
  } catch (error) {
    showFailure(error);
  }

  await refreshState();
}

// Bewaart de keuze en past die toe op de linialen die er al staan. Staan ze uit, dan geldt de keuze zodra je ze aanzet.
async function changeFollow() {

  const follow = followBox.checked;

  localStorage.setItem(FOLLOW_KEY, String(follow));

  try {
    const tab = await activeTab();
    const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageSetFollow, args: [follow, VERSION] });

    if (injection.result === 'stale') {
      status.textContent = STALE;
    } else {
      status.textContent = t(follow ? 'followOn' : 'followOff');
    }
  } catch (error) {
    showFailure(error);
  }
}

// Vraagt het script in de pagina om het meten aan of uit te zetten; dat bestaat alleen als de linialen aan staan.
async function toggleMode(mode) {

  try {
    const tab = await activeTab();
    const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageToggleMode, args: [mode, VERSION] });
    const outcome = injection.result;

    if (outcome === 'none') {
      status.textContent = NO_RULERS;
    } else if (outcome === 'stale') {
      status.textContent = STALE;
    } else if (outcome === 'on') {
      status.textContent = mode === 'element' ? ELEMENT : MEASURING;
    } else {
      status.textContent = NOT_MEASURING;
    }
  } catch (error) {
    showFailure(error);
  }

  await refreshState();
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
    status.textContent = t('guideFailed', error.message);
    console.error('Hulplijn-toets doorgeven mislukt:', error);
  }
}

// De pagina meldt de meting terwijl je sleept, en of het meten aan of uit staat (bijvoorbeeld na Esc of als de linialen uitgaan).
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'webtools-measure') {
    fromValue.textContent = `X ${message.from.x} · Y ${message.from.y}`;
    toValue.textContent = `X ${message.to.x} · Y ${message.to.y}`;
    widthValue.textContent = message.width;
    heightValue.textContent = message.height;
    copySizeButton.disabled = false;
  } else if (message.type === 'webtools-element') {
    elementName.textContent = message.name;
    elementSize.textContent = `${message.width} × ${message.height} px`;
    elementMargin.textContent = message.margin.join(' ');
    elementPadding.textContent = message.padding.join(' ');
    elementCard.hidden = false;
  } else if (message.type === 'webtools-guides') {
    refreshState();
  } else if (message.type === 'webtools-mode') {
    status.textContent = { area: MEASURING, element: ELEMENT, none: NOT_MEASURING }[message.mode];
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
measureButton.addEventListener('click', () => toggleMode('area'));
elementButton.addEventListener('click', () => toggleMode('element'));
copySizeButton.addEventListener('click', () => copy(`${widthValue.textContent} × ${heightValue.textContent}`));
copyElementButton.addEventListener('click', () => copy(elementSize.textContent));
followBox.addEventListener('change', changeFollow);
chrome.tabs.onActivated.addListener(refreshState);
chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === 'complete') {
    refreshState();
  }
});
refreshState();
