// Wordt in de actieve pagina geïnjecteerd: zet de linialen aan, of uit als ze er al staan.
// De waarde van de laatste expressie (true = aan) komt terug bij chrome.scripting.executeScript.
// Via window.__webtoolsRulers zet het zijpaneel het meten van een gebied of een element aan of uit.
(() => {
  const KEY = '__webtoolsRulers';
  // De versie van de extensie die dit script injecteerde. Een pagina houdt het script vast na het herladen van de extensie; het zijpaneel
  // vergelijkt deze versie met die van zichzelf om te zien of de pagina nog een oudere versie draait.
  const VERSION = globalThis.chrome?.runtime?.getManifest?.().version ?? 'onbekend';
  const SIZE = 24;
  // Een scrollend vak telt pas als hoofdgebied als het minstens dit deel van het venster beslaat (dus geen smalle zijbalk).
  const MIN_COVER = 0.4;
  // Hulplijnen: kleur, en hoe dicht bij een bestaande lijn (in pixels) een toetsdruk die lijn weghaalt in plaats van een nieuwe te maken.
  const GUIDE_COLOR = '#d81b9a';
  const GUIDE_GRAB = 4;
  const SVG_NS = 'http://www.w3.org/2000/svg';
  // Onder deze sleutel bewaren we de hulplijnen van deze pagina. De query laten we weg, zodat filters en zoekopdrachten ze niet kwijtraken.
  const STORAGE_KEY = `guides:${location.origin}${location.pathname}`;
  const existing = window[KEY];

  if (existing) {
    existing.remove();

    return false;
  }

  // De schaal toont positie op de pagina in CSS-pixels: de linialen blijven op hun plek, de getallen lopen mee met het scrollen.
  const host = document.createElement('div');
  host.style.cssText = 'all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none;';

  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      canvas, div, svg { position: absolute; }
      #catcher { inset: 0; cursor: crosshair; pointer-events: none; user-select: none; }
      #catcher.on { pointer-events: auto; }
      #measure, #guides { inset: 0; width: 100%; height: 100%; pointer-events: none; }
      #measure { display: none; }
      #top { left: 0; top: 0; pointer-events: auto; cursor: ns-resize; }
      #left { left: 0; top: 0; pointer-events: auto; cursor: ew-resize; }
      #element { inset: 0; width: 100%; height: 100%; pointer-events: none; display: none; }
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
    <svg id="element">
      <rect id="boxMargin" fill="#f59e0b" fill-opacity="0.25"></rect>
      <rect id="boxBorder" fill="#22a06b" fill-opacity="0.3"></rect>
      <rect id="boxContent" fill="#4654d6" fill-opacity="0.35" stroke="#4654d6" stroke-width="1"></rect>
    </svg>
    <svg id="measure">
      <rect id="area" fill="#4654d6" fill-opacity="0.25" stroke="#4654d6" stroke-width="1"></rect>
      <line id="line" stroke="#e5322d" stroke-width="1.5"></line>
      <circle id="dotA" r="4" fill="#e5322d" stroke="#fff" stroke-width="1.5"></circle>
      <circle id="dotB" r="4" fill="#e5322d" stroke="#fff" stroke-width="1.5"></circle>
    </svg>
    <canvas id="top"></canvas>
    <canvas id="left"></canvas>
    <div id="corner"></div>
    <svg id="guides"></svg>
    <div id="markX"></div>
    <div id="markY"></div>
    <div id="readout"></div>
    <div id="measureLabel"></div>`;

  const catcher = root.getElementById('catcher');
  const measureSvg = root.getElementById('measure');
  const guidesSvg = root.getElementById('guides');
  const area = root.getElementById('area');
  const line = root.getElementById('line');
  const dotA = root.getElementById('dotA');
  const dotB = root.getElementById('dotB');
  const measureLabel = root.getElementById('measureLabel');
  const elementSvg = root.getElementById('element');
  const boxMargin = root.getElementById('boxMargin');
  const boxBorder = root.getElementById('boxBorder');
  const boxContent = root.getElementById('boxContent');
  const topCanvas = root.getElementById('top');
  const leftCanvas = root.getElementById('left');
  const markX = root.getElementById('markX');
  const markY = root.getElementById('markY');
  const readout = root.getElementById('readout');

  // Laatste muispositie in het venster; nodig om het label bij te werken als de pagina scrolt zonder dat de muis beweegt.
  let pointer = null;
  let frame = 0;

  // Volgt de schaal het scrollen? Zo niet, dan blijft alles (linialen, hulplijnen en meting) op zijn plek op het scherm.
  let follow = true;

  // Webapps en dashboards scrollen vaak in een eigen vak en laten window.scrollY op 0 staan; dan volgt de schaal dat vak.
  let scroller = null;

  // De meting: twee punten in paginacoördinaten, zodat de lijn bij scrollen op dezelfde plek op de pagina blijft staan.
  // `mode` is 'none', 'area' (een gebied slepen) of 'element' (een element aanwijzen).
  let mode = 'none';
  let dragging = false;
  let start = null;
  let end = null;

  // De hulplijnen: `axis` is 'y' voor een horizontale lijn en 'x' voor een verticale; `value` is de positie op de pagina.
  let guides = [];
  // De hulplijn die nu versleept wordt.
  let draggedGuide = null;

  // Bij element meten: het element dat nu getoond wordt, en of het met een klik is vastgezet.
  let target = null;
  let pinned = false;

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

  // Het getal bij een rand van de liniaal is de positie in het gevolgde vak, of op de pagina als het document zelf scrolt.
  const scrollOffsets = () => {
    if (scroller && scroller.isConnected) {
      const rect = scroller.getBoundingClientRect();

      return { x: scroller.scrollLeft - rect.left, y: scroller.scrollTop - rect.top };
    }

    return { x: window.scrollX, y: window.scrollY };
  };

  const offsets = () => (follow ? scrollOffsets() : { x: 0, y: 0 });

  // `offset` is de scrollpositie: het getal bij de rand van de liniaal is dus de positie op de pagina, niet in het venster.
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
          // Het getal loopt langs de liniaal naar beneden, zodat het niet over de volgende streep valt.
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

  // De meting in hele CSS-pixels: begin- en eindpunt, en de breedte en hoogte daartussen. Die rekenen we uit de afgeronde punten,
  // zodat de getallen in het zijpaneel altijd op elkaar aansluiten.
  const measurement = () => {
    const from = { x: Math.round(start.x), y: Math.round(start.y) };
    const to = { x: Math.round(end.x), y: Math.round(end.y) };

    return { from, to, width: Math.abs(to.x - from.x), height: Math.abs(to.y - from.y) };
  };

  const drawMeasure = () => {
    if (!start || !end) {
      measureSvg.style.display = 'none';

      if (mode !== 'element') {
        measureLabel.style.display = 'none';
      }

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
    const size = measurement();

    measureLabel.textContent = `${size.width} × ${size.height} px`;
    measureLabel.style.left = `${(a.x + b.x) / 2 + 8}px`;
    measureLabel.style.top = `${(a.y + b.y) / 2 + 8}px`;
    measureLabel.style.display = 'block';
  };

  const svgElement = (name, attributes) => {
    const node = document.createElementNS(SVG_NS, name);

    for (const [key, value] of Object.entries(attributes)) {
      node.setAttribute(key, value);
    }

    return node;
  };

  // Een getal met een witte rand, zodat het op elke achtergrond leesbaar is.
  const guideText = (text, x, y) => {
    const label = svgElement('text', {
      x, y, fill: GUIDE_COLOR, stroke: '#fff', 'stroke-width': 3, 'paint-order': 'stroke', 'font-family': 'system-ui, sans-serif', 'font-size': 11,
    });

    label.textContent = text;

    return label;
  };

  // Tekent de hulplijnen opnieuw: een lijn over het hele venster, de positie bij de liniaal en de afstand tot de volgende lijn.
  // Lijnen buiten beeld slaan we over.
  const drawGuides = () => {
    const offset = offsets();
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;

    guidesSvg.replaceChildren();

    for (const axis of ['y', 'x']) {
      const horizontal = axis === 'y';
      const sorted = guides.filter((guide) => guide.axis === axis).sort((a, b) => a.value - b.value);
      const limit = horizontal ? height : width;
      let previous = null;

      for (const guide of sorted) {
        const position = guide.value - (horizontal ? offset.y : offset.x);

        if (previous !== null) {
          const middle = (position + previous.position) / 2;
          const distance = `↔ ${guide.value - previous.value} px`;

          if (horizontal) {
            guidesSvg.append(guideText(`↕ ${guide.value - previous.value} px`, SIZE + 60, middle + 4));
          } else {
            guidesSvg.append(guideText(distance, middle - 20, SIZE + 30));
          }
        }

        previous = { value: guide.value, position };

        if (position < 0 || position > limit) {
          continue;
        }

        const ends = { x1: horizontal ? 0 : position, y1: horizontal ? position : 0, x2: horizontal ? width : position, y2: horizontal ? position : height };
        const guideLine = svgElement('line', { ...ends, stroke: GUIDE_COLOR, 'stroke-width': 1 });

        guidesSvg.append(guideLine, guideText(String(guide.value), horizontal ? SIZE + 4 : position + 4, horizontal ? position - 3 : SIZE + 14));

        // Een brede onzichtbare lijn om de hulplijn vast te pakken. Tijdens het meten niet, anders kun je daar niet beginnen met slepen.
        if (mode === 'none') {
          const grip = svgElement('line', { ...ends, stroke: 'transparent', 'stroke-width': 7 });

          grip.style.pointerEvents = 'stroke';
          grip.style.cursor = horizontal ? 'ns-resize' : 'ew-resize';
          grip.addEventListener('mousedown', (event) => startGuideDrag(guide, event));
          guidesSvg.append(grip);
        }
      }
    }
  };

  // De zijden van een CSS-eigenschap zoals margin of padding, in pixels.
  const sides = (style, property, suffix = '') => ['Top', 'Right', 'Bottom', 'Left'].map((side) => parseFloat(style[`${property}${side}${suffix}`]) || 0);

  const setRect = (rect, left, top, width, height) => {
    rect.setAttribute('x', left);
    rect.setAttribute('y', top);
    rect.setAttribute('width', Math.max(0, width));
    rect.setAttribute('height', Math.max(0, height));
  };

  // Korte naam van een element, zoals `button#opslaan.primary`.
  const elementName = (element) => {
    const id = element.id ? `#${element.id}` : '';
    const classes = [...element.classList].slice(0, 3).map((name) => `.${name}`).join('');

    return `${element.tagName.toLowerCase()}${id}${classes}`;
  };

  // Markeert het element: oranje is de marge, groen de rand en padding, blauw de inhoud.
  const drawElement = () => {
    if (mode !== 'element' || !target || !target.isConnected) {
      elementSvg.style.display = 'none';

      if (mode === 'element') {
        measureLabel.style.display = 'none';
      }

      return;
    }

    const rect = target.getBoundingClientRect();
    const style = getComputedStyle(target);
    const margin = sides(style, 'margin');
    const padding = sides(style, 'padding');
    const border = sides(style, 'border', 'Width');

    setRect(boxMargin, rect.left - margin[3], rect.top - margin[0], rect.width + margin[1] + margin[3], rect.height + margin[0] + margin[2]);
    setRect(boxBorder, rect.left, rect.top, rect.width, rect.height);
    setRect(
      boxContent,
      rect.left + border[3] + padding[3],
      rect.top + border[0] + padding[0],
      rect.width - border[1] - border[3] - padding[1] - padding[3],
      rect.height - border[0] - border[2] - padding[0] - padding[2],
    );
    elementSvg.style.display = 'block';
    measureLabel.textContent = `${Math.round(rect.width)} × ${Math.round(rect.height)} px`;
    measureLabel.style.left = `${Math.max(SIZE, rect.left)}px`;
    measureLabel.style.top = `${rect.bottom + 6 < document.documentElement.clientHeight - 24 ? rect.bottom + 6 : Math.max(SIZE, rect.top - 26)}px`;
    measureLabel.style.display = 'block';
  };

  const draw = () => {
    const offset = offsets();

    drawRuler(topCanvas, document.documentElement.clientWidth, offset.x, true);
    drawRuler(leftCanvas, document.documentElement.clientHeight, offset.y, false);
    drawGuides();
    drawMeasure();
    drawElement();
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

  // De posities van de hulplijnen, oplopend; het zijpaneel toont ze als lijst.
  const getGuides = () => {
    const values = (axis) => guides.filter((guide) => guide.axis === axis).map((guide) => guide.value).sort((a, b) => a - b);

    return { horizontal: values('y'), vertical: values('x') };
  };

  const setMode = (value) => {
    mode = value;
    dragging = false;
    target = null;
    pinned = false;
    start = null;
    end = null;
    catcher.classList.toggle('on', value !== 'none');
    drawMeasure();
    drawElement();
    drawGuides();

    if (value === 'none') {
      measureLabel.style.display = 'none';
    }

    send({ type: 'webtools-mode', mode: value });
  };

  // Bewaart de hulplijnen als positie op de pagina, ook als de linialen niet meescrollen.
  const save = () => {
    const shift = follow ? { x: 0, y: 0 } : scrollOffsets();
    const stored = guides.map((guide) => ({ axis: guide.axis, value: Math.round(guide.value + shift[guide.axis]) }));
    const local = globalThis.chrome?.storage?.local;

    if (stored.length === 0) {
      local?.remove(STORAGE_KEY).catch(() => {});
    } else {
      local?.set({ [STORAGE_KEY]: stored }).catch(() => {});
    }
  };

  const guidesChanged = () => {
    drawGuides();
    save();
    send({ type: 'webtools-guides' });
  };

  // Zet de eerder bewaarde hulplijnen van deze pagina terug.
  const restore = async () => {
    const stored = (await globalThis.chrome?.storage?.local.get(STORAGE_KEY))?.[STORAGE_KEY];

    if (!Array.isArray(stored) || window[KEY]?.remove !== remove) {
      return;
    }

    const shift = follow ? { x: 0, y: 0 } : scrollOffsets();

    guides = guides.concat(stored.map((guide) => ({ axis: guide.axis, value: Math.round(guide.value - shift[guide.axis]) })));
    drawGuides();
    send({ type: 'webtools-guides' });
  };

  const startGuideDrag = (guide, event) => {
    if (event.button !== 0) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    draggedGuide = guide;
  };

  // Vanaf een liniaal de pagina in slepen maakt een nieuwe hulplijn: van boven een horizontale, van links een verticale.
  const dragFromRuler = (axis, event) => {
    if (event.button !== 0) {
      return;
    }

    const offset = offsets();
    const guide = { axis, value: Math.round(axis === 'y' ? event.clientY + offset.y : event.clientX + offset.x) };

    guides.push(guide);
    startGuideDrag(guide, event);
    drawGuides();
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

  // Zet het meescrollen aan of uit. Hulplijnen en meting verschuiven mee naar het andere stelsel, zodat ze bij het omzetten niet verspringen.
  const setFollow = (value) => {
    if (value === follow) {
      return;
    }

    const before = offsets();

    follow = value;

    const after = offsets();
    const shift = { x: after.x - before.x, y: after.y - before.y };

    guides = guides.map((guide) => ({ axis: guide.axis, value: Math.round(guide.value + shift[guide.axis]) }));
    start = start && { x: start.x + shift.x, y: start.y + shift.y };
    end = end && { x: end.x + shift.x, y: end.y + shift.y };
    draw();
    showPointer();
    send({ type: 'webtools-guides' });

    if (start && end) {
      send({ type: 'webtools-measure', ...measurement() });
    }
  };

  // Met Shift klikt het eindpunt vast op een rechte lijn (alleen breedte of hoogte) of op een vierkant, welke het dichtst bij is.
  const snap = (point, square) => {
    if (!square) {
      return point;
    }

    const x = point.x - start.x;
    const y = point.y - start.y;
    const angle = Math.atan2(Math.abs(y), Math.abs(x));

    if (angle < Math.PI / 8) {
      return { x: point.x, y: start.y };
    }

    if (angle > (3 * Math.PI) / 8) {
      return { x: start.x, y: point.y };
    }

    const size = Math.max(Math.abs(x), Math.abs(y));

    return { x: start.x + Math.sign(x) * size, y: start.y + Math.sign(y) * size };
  };

  // Het element onder de muis, los van onze eigen lagen.
  const elementAt = (x, y) => {
    catcher.style.pointerEvents = 'none';

    const element = document.elementFromPoint(x, y);

    catcher.style.pointerEvents = '';

    return element === host ? null : element;
  };

  // Toont het element op de pagina en meldt de maten aan het zijpaneel.
  const showElement = (element) => {
    target = element;
    drawElement();

    if (!element) {
      return;
    }

    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);

    send({
      type: 'webtools-element',
      name: elementName(element),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      margin: sides(style, 'margin').map(Math.round),
      padding: sides(style, 'padding').map(Math.round),
      pinned,
    });
  };

  const onMove = (event) => {
    pointer = { x: event.clientX, y: event.clientY };
    showPointer();

    if (draggedGuide) {
      const offset = offsets();

      draggedGuide.value = Math.round(draggedGuide.axis === 'y' ? pointer.y + offset.y : pointer.x + offset.x);
      drawGuides();

      return;
    }

    if (mode === 'element' && !pinned) {
      const element = elementAt(event.clientX, event.clientY);

      if (element !== target) {
        showElement(element);
      }
    }

    if (dragging) {
      end = snap(toPage(event.clientX, event.clientY), event.shiftKey);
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

    // Geen tekstselectie tijdens het slepen. De toetsen voor de hulplijnen komen ook zonder paginafocus aan, via het zijpaneel.
    event.preventDefault();

    // Een klik zet het aangewezen element vast; nog een klik op hetzelfde element laat het weer los.
    if (mode === 'element') {
      const element = elementAt(event.clientX, event.clientY);

      pinned = !(pinned && element === target);
      showElement(element);

      return;
    }

    start = toPage(event.clientX, event.clientY);
    end = { ...start };
    dragging = true;
    drawMeasure();
    send({ type: 'webtools-measure', ...measurement() });
  };

  const onUp = (event) => {
    dragging = false;

    if (!draggedGuide) {
      return;
    }

    // Terugslepen op de liniaal haalt de hulplijn weg.
    if ((draggedGuide.axis === 'y' ? event.clientY : event.clientX) < SIZE) {
      guides.splice(guides.indexOf(draggedGuide), 1);
    }

    draggedGuide = null;
    guidesChanged();
  };

  // Zet een hulplijn op de muispositie, of haalt de lijn weg als er al een binnen GUIDE_GRAB pixels staat.
  const toggleGuide = (axis) => {
    const offset = offsets();
    const value = Math.round(axis === 'y' ? pointer.y + offset.y : pointer.x + offset.x);
    const near = guides.findIndex((guide) => guide.axis === axis && Math.abs(guide.value - value) <= GUIDE_GRAB);

    if (near >= 0) {
      guides.splice(near, 1);
    } else {
      guides.push({ axis, value });
    }
  };

  // Tijdens het typen in een invoerveld zijn H, V en C gewone letters.
  const isTyping = (event) => {
    const target = event.composedPath()[0];

    return target instanceof Element && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
  };

  // Voert een toets voor de hulplijnen uit: H en V zetten een horizontale of verticale lijn op de muispositie, C wist ze allemaal.
  // Geeft terug of er iets gebeurde. Het zijpaneel roept dit ook aan, want na een klik op een knop daar staat de toetsenbordfocus
  // in het paneel en komen de toetsen niet bij de pagina aan.
  const guideKey = (key) => {
    if (key === 'c' && guides.length > 0) {
      guides = [];
    } else if ((key === 'h' || key === 'v') && pointer) {
      toggleGuide(key === 'h' ? 'y' : 'x');
    } else {
      return false;
    }

    guidesChanged();

    return true;
  };

  // Esc zet het meten uit; de andere toetsen zijn voor de hulplijnen.
  const onKey = (event) => {
    if (mode !== 'none' && event.key === 'Escape') {
      setMode('none');

      return;
    }

    if (event.ctrlKey || event.altKey || event.metaKey || event.repeat || isTyping(event)) {
      return;
    }

    // De toets is dan voor de hulplijnen; de pagina hoeft er niets mee te doen.
    if (guideKey(event.key.toLowerCase())) {
      event.preventDefault();
      event.stopPropagation();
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
    const scrolled = event.target;

    if (scrolled === document || scrolled === document.documentElement || scrolled === document.body) {
      scroller = null;
    } else if (scrolled instanceof Element && isMainArea(scrolled)) {
      scroller = scrolled;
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
    if (mode !== 'none') {
      send({ type: 'webtools-mode', mode: 'none' });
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
    send({ type: 'webtools-guides' });
  };

  // Zetten het meten van een gebied of van een element aan of uit, en geven terug of dat nu aan staat.
  const toggleMeasure = () => {
    setMode(mode === 'area' ? 'none' : 'area');

    return mode === 'area';
  };

  const toggleElement = () => {
    setMode(mode === 'element' ? 'none' : 'element');

    return mode === 'element';
  };

  scroller = findScroller();
  catcher.addEventListener('mousedown', onDown);
  catcher.addEventListener('wheel', onWheel, { passive: false });
  topCanvas.addEventListener('mousedown', (event) => dragFromRuler('y', event));
  leftCanvas.addEventListener('mousedown', (event) => dragFromRuler('x', event));
  document.documentElement.appendChild(host);
  draw();
  window.addEventListener('resize', draw);
  document.addEventListener('scroll', onScroll, true);
  window.addEventListener('mousemove', onMove, true);
  window.addEventListener('mouseup', onUp, true);
  window.addEventListener('keydown', onKey, true);
  document.documentElement.addEventListener('mouseleave', onLeave);
  window[KEY] = { remove, toggleMeasure, toggleElement, guideKey, setFollow, getGuides, getMode: () => mode, version: VERSION };
  restore();

  return true;
})();
