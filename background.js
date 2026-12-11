// Laat de werkbalkknop zelf het zijpaneel openen: zo hoeft er geen eigen click-handler
// te zijn en blijft het openen een gebruikersactie, wat de sidePanel-API vereist.
chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((error) => console.error('Zijpaneel-gedrag instellen mislukt:', error));
});
