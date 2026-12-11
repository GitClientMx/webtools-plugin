const button = document.getElementById('toggle');
const status = document.getElementById('status');

// Injecteert ruler.js in de actieve pagina; het script zet de linealen aan of uit en geeft terug wat het werd.
async function toggleRulers() {

  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['ruler.js'] });

    status.textContent = injection.result ? 'De linealen staan aan.' : 'De linealen staan uit.';
  } catch (error) {
    // Dit gebeurt op pagina's waar extensies niet mogen komen (zoals edge://) of als er geen toegang is tot dit tabblad.
    // De echte melding staat erbij, zodat duidelijk is wat er misgaat.
    status.textContent = `Hier kunnen geen linealen getekend worden. Open een gewone webpagina en probeer het opnieuw. (${error.message})`;
    console.error('Linealen aan- of uitzetten mislukt:', error);
  }
}

button.addEventListener('click', toggleRulers);
