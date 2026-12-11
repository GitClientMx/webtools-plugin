// Wordt in de actieve pagina geïnjecteerd: zet de linealen aan, of uit als ze er al staan.
// De waarde van de laatste expressie (true = aan) komt terug bij chrome.scripting.executeScript.
(() => {
  const KEY = '__webtoolsRulers';
  const SIZE = 24;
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
    drawRuler(topCanvas, document.documentElement.clientWidth, window.scrollX, true);
    drawRuler(leftCanvas, document.documentElement.clientHeight, window.scrollY, false);
  };

  // De markeringen staan op de muispositie in het venster; het label toont de bijbehorende positie op de pagina.
  const showPointer = () => {
    if (!pointer) {
      return;
    }

    markX.style.display = 'block';
    markY.style.display = 'block';
    readout.style.display = 'block';
    markX.style.left = `${pointer.x}px`;
    markY.style.top = `${pointer.y}px`;
    readout.textContent = `X ${Math.round(pointer.x + window.scrollX)} · Y ${Math.round(pointer.y + window.scrollY)}`;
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
  const onScroll = () => {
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
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('mousemove', onMove, true);
    document.documentElement.removeEventListener('mouseleave', onLeave);
    host.remove();
    delete window[KEY];
  };

  document.documentElement.appendChild(host);
  draw();
  window.addEventListener('resize', draw);
  window.addEventListener('scroll', onScroll);
  window.addEventListener('mousemove', onMove, true);
  document.documentElement.addEventListener('mouseleave', onLeave);
  window[KEY] = { remove };

  return true;
})();
