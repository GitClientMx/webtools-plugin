// Wordt in de actieve pagina geïnjecteerd: zet de linealen aan, of uit als ze er al staan.
// De waarde van de laatste expressie (true = aan) komt terug bij chrome.scripting.executeScript.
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
      canvas, div { position: absolute; }
      #top { left: 0; top: 0; }
      #left { left: 0; top: 0; }
      #corner { left: 0; top: 0; width: ${SIZE}px; height: ${SIZE}px; background: #4654d6; }
      #markX { top: 0; width: 1px; height: ${SIZE}px; background: #e5322d; display: none; }
      #markY { left: 0; height: 1px; width: ${SIZE}px; background: #e5322d; display: none; }
      #readout {
        left: ${SIZE + 8}px; top: ${SIZE + 8}px; padding: 2px 6px; border-radius: 4px; display: none;
        font: 12px/1.4 system-ui, sans-serif; color: #fff; background: rgba(36, 50, 140, 0.9);
      }
    </style>
    <canvas id="top"></canvas>
    <canvas id="left"></canvas>
    <div id="corner"></div>
    <div id="markX"></div>
    <div id="markY"></div>
    <div id="readout"></div>`;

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
      const area = rect.width * rect.height;

      if (/auto|scroll|overlay/.test(style.overflowX + style.overflowY) && area > bestArea && isMainArea(element)) {
        best = element;
        bestArea = area;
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

  const draw = () => {
    const offset = offsets();

    drawRuler(topCanvas, document.documentElement.clientWidth, offset.x, true);
    drawRuler(leftCanvas, document.documentElement.clientHeight, offset.y, false);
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
  };

  const onLeave = () => {
    pointer = null;
    markX.style.display = 'none';
    markY.style.display = 'none';
    readout.style.display = 'none';
  };

  // Hertekenen hoogstens één keer per beeld, ook als de browser meer scroll-events stuurt.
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

    frame = requestAnimationFrame(() => {
      frame = 0;
      draw();
      showPointer();
    });
  };

  const remove = () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', draw);
    document.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('mousemove', onMove, true);
    document.documentElement.removeEventListener('mouseleave', onLeave);
    host.remove();
    delete window[KEY];
  };

  scroller = findScroller();
  document.documentElement.appendChild(host);
  draw();
  window.addEventListener('resize', draw);
  document.addEventListener('scroll', onScroll, true);
  window.addEventListener('mousemove', onMove, true);
  document.documentElement.addEventListener('mouseleave', onLeave);
  window[KEY] = { remove };

  return true;
})();
