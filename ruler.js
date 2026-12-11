// Wordt in de actieve pagina geïnjecteerd: zet de linealen aan, of uit als ze er al staan.
// De waarde van de laatste expressie (true = aan) komt terug bij chrome.scripting.executeScript.
// Via window.__webtoolsRulers.toggleMeasure() zet het zijpaneel het meten van een afstand aan of uit.
(() => {
  const KEY = '__webtoolsRulers';
  const SIZE = 24;
  // Een scrollend vak telt pas als hoofdgebied als het minstens dit deel van het venster beslaat (dus geen smalle zijbalk).
  const MIN_COVER = 0.4;
  const existing = window[KEY];

  if (existing) {
    existing.remove();

    return false;
  }

  // De schaal toont positie op de pagina in CSS-pixels: de linealen blijven op hun plek, de getallen lopen mee met het scrollen.
  const host = document.createElement('div');
  host.style.cssText = 'all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none;';

  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      canvas, div, svg { position: absolute; }
      #catcher { inset: 0; cursor: crosshair; pointer-events: none; }
      #catcher.on { pointer-events: auto; }
      #measure { inset: 0; width: 100%; height: 100%; pointer-events: none; display: none; }
      #top { left: 0; top: 0; }
      #left { left: 0; top: 0; }
      #corner { left: 0; top: 0; width: ${SIZE}px; height: ${SIZE}px; background: #4654d6; }
      #markX { top: 0; width: 1px; height: ${SIZE}px; background: #e5322d; display: none; }
      #markY { left: 0; height: 1px; width: ${SIZE}px; background: #e5322d; display: none; }
      #readout {
        left: ${SIZE + 8}px; top: ${SIZE + 8}px; padding: 2px 6px; border-radius: 4px; display: none;
        font: 12px/1.4 system-ui, sans-serif; color: #fff; background: rgba(36, 50, 140, 0.9);
      }
      #measureLabel {
        padding: 2px 6px; border-radius: 4px; display: none; white-space: nowrap;
        font: 12px/1.4 system-ui, sans-serif; color: #fff; background: rgba(229, 50, 45, 0.92);
      }
    </style>
    <div id="catcher"></div>
    <svg id="measure">
      <rect id="area" fill="#4654d6" fill-opacity="0.25" stroke="#4654d6" stroke-width="1"></rect>
      <line id="line" stroke="#e5322d" stroke-width="1.5"></line>
      <circle id="dotA" r="4" fill="#e5322d" stroke="#fff" stroke-width="1.5"></circle>
      <circle id="dotB" r="4" fill="#e5322d" stroke="#fff" stroke-width="1.5"></circle>
    </svg>
    <canvas id="top"></canvas>
    <canvas id="left"></canvas>
    <div id="corner"></div>
    <div id="markX"></div>
    <div id="markY"></div>
    <div id="readout"></div>
    <div id="measureLabel"></div>`;

  const catcher = root.getElementById('catcher');
  const measureSvg = root.getElementById('measure');
  const area = root.getElementById('area');
  const line = root.getElementById('line');
  const dotA = root.getElementById('dotA');
  const dotB = root.getElementById('dotB');
  const measureLabel = root.getElementById('measureLabel');
  const topCanvas = root.getElementById('top');
  const leftCanvas = root.getElementById('left');
  const markX = root.getElementById('markX');
  const markY = root.getElementById('markY');
  const readout = root.getElementById('readout');

  // Laatste muispositie in het venster; nodig om het label bij te werken als de pagina scrolt zonder dat de muis beweegt.
  let pointer = null;
  let frame = 0;

  // Webapps en dashboards scrollen vaak in een eigen vak en laten window.scrollY op 0 staan; dan volgt de schaal dat vak.
  let scroller = null;

  // De meting: twee punten in paginacoördinaten, zodat de lijn bij scrollen op dezelfde plek op de pagina blijft staan.
  let measuring = false;
  let dragging = false;
  let start = null;
  let end = null;

  const isMainArea = (element) => {
    const rect = element.getBoundingClientRect();
    const viewport = document.documentElement.clientWidth * document.documentElement.clientHeight;

    return rect.width * rect.height >= viewport * MIN_COVER;
  };

  const findScroller = () => {
    let best = null;
    let bestArea = 0;

    for (const element of document.querySelectorAll('body *')) {
      if (element.scrollHeight <= element.clientHeight + 1 && element.scrollWidth <= element.clientWidth + 1) {
        continue;
      }

      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      const size = rect.width * rect.height;

      if (/auto|scroll|overlay/.test(style.overflowX + style.overflowY) && size > bestArea && isMainArea(element)) {
        best = element;
        bestArea = size;
      }
    }

    return best;
  };

  // Het getal bij een rand van de lineaal is de positie in het gevolgde vak, of op de pagina als het document zelf scrolt.
  const offsets = () => {
    if (scroller && scroller.isConnected) {
      const rect = scroller.getBoundingClientRect();

      return { x: scroller.scrollLeft - rect.left, y: scroller.scrollTop - rect.top };
    }

    return { x: window.scrollX, y: window.scrollY };
  };

  // `offset` is de scrollpositie: het getal bij de rand van de lineaal is dus de positie op de pagina, niet in het venster.
  const drawRuler = (canvas, length, offset, horizontal) => {
    const ratio = window.devicePixelRatio || 1;
    const width = horizontal ? length : SIZE;
    const height = horizontal ? SIZE : length;

    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    ctx.fillStyle = '#f4f5fb';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#4654d6';
    ctx.fillStyle = '#24328c';
    ctx.font = '10px system-ui, sans-serif';
    ctx.textBaseline = 'top';
    ctx.lineWidth = 1;
    ctx.beginPath();

    for (let value = Math.floor(offset / 10) * 10; value <= offset + length; value += 10) {
      const position = Math.round(value - offset) + 0.5;
      const tick = value % 100 === 0 ? SIZE : value % 50 === 0 ? 14 : 8;

      if (horizontal) {
        ctx.moveTo(position, SIZE);
        ctx.lineTo(position, SIZE - tick);
      } else {
        ctx.moveTo(SIZE, position);
        ctx.lineTo(SIZE - tick, position);
      }

      if (value % 100 === 0 && value > 0) {
        if (horizontal) {
          ctx.fillText(String(value), position + 2.5, 2);
        } else {
          // Het getal loopt langs de lineaal naar beneden, zodat het niet over de volgende streep valt.
          ctx.save();
          ctx.translate(SIZE - 12, position + 2.5);
          ctx.rotate(Math.PI / 2);
          ctx.fillText(String(value), 0, 0);
          ctx.restore();
        }
      }
    }

    ctx.stroke();
    ctx.strokeRect(0.5, 0.5, width - 1, height - 1);
  };

  // Zet een punt in het venster om naar paginacoördinaten en terug.
  const toPage = (x, y) => {
    const offset = offsets();

    return { x: x + offset.x, y: y + offset.y };
  };

  const toView = (point) => {
    const offset = offsets();

    return { x: point.x - offset.x, y: point.y - offset.y };
  };

  // De afmetingen van de meting: breedte, hoogte en de afstand in een rechte lijn, in CSS-pixels.
  const measurement = () => {
    const width = Math.abs(end.x - start.x);
    const height = Math.abs(end.y - start.y);

    return { width: Math.round(width), height: Math.round(height), distance: Math.round(Math.hypot(width, height) * 10) / 10 };
  };

  const drawMeasure = () => {
    if (!start || !end) {
      measureSvg.style.display = 'none';
      measureLabel.style.display = 'none';

      return;
    }

    const a = toView(start);
    const b = toView(end);

    // Het blauwe vlak is het gebied tussen A en B, ongeacht in welke richting je sleept.
    area.setAttribute('x', Math.min(a.x, b.x));
    area.setAttribute('y', Math.min(a.y, b.y));
    area.setAttribute('width', Math.abs(b.x - a.x));
    area.setAttribute('height', Math.abs(b.y - a.y));
    line.setAttribute('x1', a.x);
    line.setAttribute('y1', a.y);
    line.setAttribute('x2', b.x);
    line.setAttribute('y2', b.y);
    dotA.setAttribute('cx', a.x);
    dotA.setAttribute('cy', a.y);
    dotB.setAttribute('cx', b.x);
    dotB.setAttribute('cy', b.y);
    measureSvg.style.display = 'block';
    measureLabel.textContent = `${measurement().distance} px`;
    measureLabel.style.left = `${(a.x + b.x) / 2 + 8}px`;
    measureLabel.style.top = `${(a.y + b.y) / 2 + 8}px`;
    measureLabel.style.display = 'block';
  };

  const draw = () => {
    const offset = offsets();

    drawRuler(topCanvas, document.documentElement.clientWidth, offset.x, true);
    drawRuler(leftCanvas, document.documentElement.clientHeight, offset.y, false);
    drawMeasure();
  };

  // Stuurt een bericht naar het zijpaneel. Is het paneel dicht, of is de extensie herladen terwijl de pagina openstond,
  // dan is er niemand om het te ontvangen en negeren we de fout.
  const send = (message) => {
    try {
      chrome.runtime.sendMessage(message).catch(() => {});
    } catch (error) {
      // Geen ontvanger: niets te doen.
    }
  };

  const setMeasure = (value) => {
    measuring = value;
    dragging = false;
    catcher.classList.toggle('on', value);

    if (!value) {
      start = null;
      end = null;
    }

    drawMeasure();
    send({ type: 'webtools-measure-state', active: value });
  };

  // De markeringen staan op de muispositie in het venster; het label toont de bijbehorende positie op de pagina.
  const showPointer = () => {
    if (!pointer) {
      return;
    }

    const offset = offsets();

    markX.style.display = 'block';
    markY.style.display = 'block';
    readout.style.display = 'block';
    markX.style.left = `${pointer.x}px`;
    markY.style.top = `${pointer.y}px`;
    readout.textContent = `X ${Math.round(pointer.x + offset.x)} · Y ${Math.round(pointer.y + offset.y)}`;
  };

  const onMove = (event) => {
    pointer = { x: event.clientX, y: event.clientY };
    showPointer();

    if (dragging) {
      end = toPage(event.clientX, event.clientY);
      drawMeasure();
      send({ type: 'webtools-measure', ...measurement() });
    }
  };

  const onLeave = () => {
    pointer = null;
    markX.style.display = 'none';
    markY.style.display = 'none';
    readout.style.display = 'none';
  };

  const onDown = (event) => {
    if (event.button !== 0) {
      return;
    }

    event.preventDefault();
    start = toPage(event.clientX, event.clientY);
    end = { ...start };
    dragging = true;
    drawMeasure();
    send({ type: 'webtools-measure', ...measurement() });
  };

  const onUp = () => {
    dragging = false;
  };

  const onKey = (event) => {
    if (measuring && event.key === 'Escape') {
      setMeasure(false);
    }
  };

  // De meetlaag vangt alle muisacties op; het scrollwiel geven we door aan het vak eronder, anders kun je niet meer scrollen.
  const onWheel = (event) => {
    event.preventDefault();

    const factor = event.deltaMode === 1 ? 16 : 1;

    catcher.style.pointerEvents = 'none';

    let element = document.elementFromPoint(event.clientX, event.clientY);

    catcher.style.pointerEvents = '';

    while (element && element !== document.documentElement) {
      const style = getComputedStyle(element);
      const scrollsY = /auto|scroll|overlay/.test(style.overflowY) && element.scrollHeight > element.clientHeight;
      const scrollsX = /auto|scroll|overlay/.test(style.overflowX) && element.scrollWidth > element.clientWidth;

      if (scrollsY || scrollsX) {
        element.scrollBy(event.deltaX * factor, event.deltaY * factor);

        return;
      }

      element = element.parentElement;
    }

    window.scrollBy(event.deltaX * factor, event.deltaY * factor);
  };

  // Scroll-events bubbelen niet, dus luisteren we in de capture-fase op het document: zo horen we ook scrollende vakken.
  // Het laatst gescrollde grote vak (of het document zelf) is het gebied dat de schaal volgt.
  const onScroll = (event) => {
    const target = event.target;

    if (target === document || target === document.documentElement || target === document.body) {
      scroller = null;
    } else if (target instanceof Element && isMainArea(target)) {
      scroller = target;
    }

    if (frame) {
      return;
    }

    // Hertekenen hoogstens één keer per beeld, ook als de browser meer scroll-events stuurt.
    frame = requestAnimationFrame(() => {
      frame = 0;
      draw();
      showPointer();
    });
  };

  const remove = () => {
    if (measuring) {
      send({ type: 'webtools-measure-state', active: false });
    }

    cancelAnimationFrame(frame);
    window.removeEventListener('resize', draw);
    document.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('mousemove', onMove, true);
    window.removeEventListener('mouseup', onUp, true);
    window.removeEventListener('keydown', onKey, true);
    document.documentElement.removeEventListener('mouseleave', onLeave);
    host.remove();
    delete window[KEY];
  };

  // Zet het meten aan of uit en geeft terug of het nu aan staat.
  const toggleMeasure = () => {
    setMeasure(!measuring);

    return measuring;
  };

  scroller = findScroller();
  catcher.addEventListener('mousedown', onDown);
  catcher.addEventListener('wheel', onWheel, { passive: false });
  document.documentElement.appendChild(host);
  draw();
  window.addEventListener('resize', draw);
  document.addEventListener('scroll', onScroll, true);
  window.addEventListener('mousemove', onMove, true);
  window.addEventListener('mouseup', onUp, true);
  window.addEventListener('keydown', onKey, true);
  document.documentElement.addEventListener('mouseleave', onLeave);
  window[KEY] = { remove, toggleMeasure };

  return true;
})();
