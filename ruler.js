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

  // De schaal loopt vanaf de linkerbovenhoek van het zichtbare venster, in CSS-pixels.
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

  const drawRuler = (canvas, length, horizontal) => {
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

    for (let p = 0; p < length; p += 10) {
      const tick = p % 100 === 0 ? SIZE : p % 50 === 0 ? 14 : 8;

      if (horizontal) {
        ctx.moveTo(p + 0.5, SIZE);
        ctx.lineTo(p + 0.5, SIZE - tick);
      } else {
        ctx.moveTo(SIZE, p + 0.5);
        ctx.lineTo(SIZE - tick, p + 0.5);
      }

      if (p % 100 === 0 && p > 0) {
        if (horizontal) {
          ctx.fillText(String(p), p + 3, 2);
        } else {
          // Het getal loopt langs de lineaal naar beneden, zodat het niet over de volgende streep valt.
          ctx.save();
          ctx.translate(SIZE - 12, p + 3);
          ctx.rotate(Math.PI / 2);
          ctx.fillText(String(p), 0, 0);
          ctx.restore();
        }
      }
    }

    ctx.stroke();
    ctx.strokeRect(0.5, 0.5, width - 1, height - 1);
  };

  const draw = () => {
    drawRuler(topCanvas, document.documentElement.clientWidth, true);
    drawRuler(leftCanvas, document.documentElement.clientHeight, false);
  };

  // De markeringen volgen de muis op de linealen; de pagina zelf blijft bruikbaar.
  const onMove = (event) => {
    markX.style.display = 'block';
    markY.style.display = 'block';
    readout.style.display = 'block';
    markX.style.left = `${event.clientX}px`;
    markY.style.top = `${event.clientY}px`;
    readout.textContent = `X ${event.clientX} · Y ${event.clientY}`;
  };

  const onLeave = () => {
    markX.style.display = 'none';
    markY.style.display = 'none';
    readout.style.display = 'none';
  };

  const remove = () => {
    window.removeEventListener('resize', draw);
    window.removeEventListener('mousemove', onMove, true);
    document.documentElement.removeEventListener('mouseleave', onLeave);
    host.remove();
    delete window[KEY];
  };

  document.documentElement.appendChild(host);
  draw();
  window.addEventListener('resize', draw);
  window.addEventListener('mousemove', onMove, true);
  document.documentElement.addEventListener('mouseleave', onLeave);
  window[KEY] = { remove };

  return true;
})();
