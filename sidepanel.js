const rulersButton = document.getElementById('toggle');
const measureButton = document.getElementById('measure');
const status = document.getElementById('status');
const result = document.getElementById('result');
const widthValue = document.getElementById('width');
const heightValue = document.getElementById('height');

const MEASURING = 'Meten staat aan: sleep over de pagina om een gebied te meten. Esc zet het uit.';
const NOT_MEASURING = 'Meten staat uit.';

// Geeft het actieve tabblad van het venster waarin dit zijpaneel openstaat.
async function activeTab() {

  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });

  return tab;
}

// Dit gebeurt op pagina's waar extensies niet mogen komen (zoals edge://) of als er geen toegang is tot dit tabblad.
// De echte melding staat erbij, zodat duidelijk is wat er misgaat.
function showFailure(error) {

  status.textContent = `Hier kunnen geen linealen getekend worden. Open een gewone webpagina en probeer het opnieuw. (${error.message})`;
  console.error('Actie op de pagina mislukt:', error);
}

// Injecteert ruler.js in de actieve pagina; het script zet de linealen aan of uit en geeft terug wat het werd.
async function toggleRulers() {

  try {
    const tab = await activeTab();
    const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['ruler.js'] });

    status.textContent = injection.result ? 'De linealen staan aan.' : 'De linealen staan uit.';
  } catch (error) {
    showFailure(error);
  }
}

// Vraagt het script in de pagina om het meten aan of uit te zetten; dat bestaat alleen als de linealen aan staan.
async function toggleMeasure() {

  try {
    const tab = await activeTab();
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => window.__webtoolsRulers?.toggleMeasure() ?? null,
    });

    if (injection.result === null) {
      status.textContent = 'Zet eerst de linealen aan om te kunnen meten.';

      return;
    }

    status.textContent = injection.result ? MEASURING : NOT_MEASURING;
  } catch (error) {
    showFailure(error);
  }
}

// De pagina meldt de meting terwijl je sleept, en of het meten aan of uit staat (bijvoorbeeld na Esc of als de linealen uitgaan).
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'webtools-measure') {
    widthValue.textContent = `${message.width} px`;
    heightValue.textContent = `${message.height} px`;
    result.hidden = false;
  } else if (message.type === 'webtools-measure-state') {
    status.textContent = message.active ? MEASURING : NOT_MEASURING;
  }
});

// Na een klik op een knop staat de toetsenbordfocus in het paneel. H, V en C (hulplijnen) geven we daarom door aan de pagina,
// die zelf onthoudt waar de muis stond.
async function forwardGuideKey(key) {

  try {
    const tab = await activeTab();

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (guideKey) => window.__webtoolsRulers?.guideKey(guideKey),
      args: [key],
    });
  } catch (error) {
    console.error('Hulplijn-toets doorgeven mislukt:', error);
  }
}

document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();

  if (event.ctrlKey || event.altKey || event.metaKey || event.repeat || !['h', 'v', 'c'].includes(key)) {
    return;
  }

  forwardGuideKey(key);
});

rulersButton.addEventListener('click', toggleRulers);
measureButton.addEventListener('click', toggleMeasure);
