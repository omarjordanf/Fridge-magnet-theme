(() => {
  const heading = document.querySelector('#site-heading');
  const field = document.querySelector('#letter-field');
  const world = document.querySelector('#magnet-world');
  if (!heading || !field || !world) return;

  document.body.classList.add('home');
  const syncHomeView = () => document.body.classList.toggle('is-feed', window.location.hash === '#lifefeed');
  syncHomeView();
  window.addEventListener('hashchange', syncHomeView);

  document.body.classList.add('letters-active');
  const sourceWords = heading.textContent.trim().split(/\s+/u);
  const displayRows = sourceWords;
  const words = displayRows.map((word) => Array.from(word));
  const letterCount = words.reduce((count, word) => count + word.filter((character) => !/\s/u.test(character)).length, 0);
  const colors = [
    ['#ff1748', '#d70d39', '#ff946f', '#d70d39'], ['#ff7900', '#dc4100', '#ffc447', '#dc4100'],
    ['#ffd000', '#df9a00', '#fff36a', '#df9a00'], ['#16df36', '#079b24', '#a0ff61', '#079b24'],
    ['#00cfb5', '#008c8a', '#82ffdc', '#008c8a'], ['#0788ff', '#0752dc', '#72f3ff', '#0752dc'],
    ['#713bff', '#4d20cf', '#d45fff', '#4d20cf'], ['#ff00a8', '#c90080', '#ff8ae4', '#c90080']
  ];
  const rowLayouts = [
    [-0.1, 0.03, 0.11], [0.1, -0.08, 0.02], [-0.04, 0.12, -0.09], [0.06, -0.12, 0.08], [0, 0.1, -0.05]
  ];
  const chosenRowLayout = rowLayouts[Math.floor(Math.random() * rowLayouts.length)];
  const typeStyles = ['round', 'round', 'round', 'round', 'serif', 'tall'];
  const bodies = [];
  const activeContacts = new Set();
  let previousColor = -1;

  function setPosition(node, x, y) {
    node.dataset.x = String(x);
    node.dataset.y = String(y);
    node.style.setProperty('--x', `${x}px`);
    node.style.setProperty('--y', `${y}px`);
  }

  function visualPosition(node) {
    const style = window.getComputedStyle(node);
    const matrix = new DOMMatrixReadOnly(style.transform);
    return {
      x: matrix.m41 - (Number.parseFloat(style.getPropertyValue('--rest-x')) || 0),
      y: matrix.m42 - (Number.parseFloat(style.getPropertyValue('--rest-y')) || 0)
    };
  }

  function reset(node) {
    node.dataset.bumpVersion = String(Number(node.dataset.bumpVersion || 0) + 1);
    setPosition(node, Number(node.dataset.homeX || 0), Number(node.dataset.homeY || 0));
    node.style.setProperty('--kick', '0deg');
  }

  function fitField() {
    const longestRowUnits = Math.max(...words.map((word) => word.reduce((total, character) => total + (character === ' ' ? 0.28 : 1), 0)));
    const header = document.querySelector('.site-header');
    const footer = document.querySelector('.site-footer');
    const stageTop = Math.max(88, header ? header.getBoundingClientRect().bottom : 88);
    const stageBottom = Math.max(64, footer ? window.innerHeight - footer.getBoundingClientRect().top : 64);
    document.documentElement.style.setProperty('--stage-top', `${stageTop}px`);
    document.documentElement.style.setProperty('--stage-bottom', `${stageBottom}px`);
    const bounds = world.getBoundingClientRect();
    const safe = window.innerWidth <= 600 ? 12 : 28;
    const width = Math.max(12, Math.min(220, (bounds.width - safe * 2) / longestRowUnits, (bounds.height - safe * 2) / (words.length * 1.55)));
    field.style.setProperty('--mark-size', `${width}px`);
    bodies.forEach((body) => {
      body.style.setProperty('--rest-x', `${(Number(body.dataset.restX) * width).toFixed(1)}px`);
      body.style.setProperty('--rest-y', `${(Number(body.dataset.restY) * width).toFixed(1)}px`);
    });
    [...field.children].forEach((row) => row.style.setProperty('--row-rest-x', `${(Number(row.dataset.shiftUnits || 0) * width).toFixed(1)}px`));
  }

  function shape(node) {
    const glyph = node.querySelector('.magnet-glyph');
    const rect = glyph.getBoundingClientRect();
    const cushion = Math.max(rect.width, rect.height) * 0.11;
    return {
      left: rect.left - cushion, right: rect.right + cushion,
      top: rect.top - cushion, bottom: rect.bottom + cushion,
      x: rect.left + rect.width / 2, y: rect.top + rect.height / 2
    };
  }

  function bump(target, dx, dy, amount) {
    const version = Number(target.dataset.bumpVersion || 0) + 1;
    target.dataset.bumpVersion = String(version);
    const x = Number(target.dataset.x || 0);
    const y = Number(target.dataset.y || 0);
    setPosition(target, x + dx * amount, y + dy * amount);
    const spin = Math.random() < 0.5 ? -1 : 1;
    target.style.setProperty('--kick', `${spin * (6 + Math.random() * 9)}deg`);
    window.setTimeout(() => {
      if (Number(target.dataset.bumpVersion) !== version) return;
      target.style.setProperty('--kick', '0deg');
    }, 300);
  }

  function collide(active) {
    const a = shape(active);
    const others = bodies.filter((other) => other !== active).map((other) => ({ node: other, bounds: shape(other) }));
    const bumps = [];
    others.forEach(({ node: other, bounds: b }) => {
      const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      const key = [active.dataset.physicsId, other.dataset.physicsId].sort().join(':');
      if (overlapX <= 0 || overlapY <= 0) {
        activeContacts.delete(key);
        return;
      }
      const horizontal = overlapX < overlapY;
      const dx = horizontal ? (b.x >= a.x ? 1 : -1) : 0;
      const dy = horizontal ? 0 : (b.y >= a.y ? 1 : -1);
      const penetration = horizontal ? overlapX : overlapY;
      if (activeContacts.has(key)) return;
      activeContacts.add(key);
      bumps.push({ other, dx, dy, amount: Math.min(penetration * 0.25 + 16, 48) });
    });
    // Read all hit boxes first, then apply the spring nudges together to avoid layout thrashing.
    bumps.forEach(({ other, dx, dy, amount }) => bump(other, dx, dy, amount));
  }

  function settleOverlaps(updateHome = false, animate = false) {
    if (!animate) world.classList.add('is-settling');
    const current = bodies.map((body) => ({ x: Number(body.dataset.x || 0), y: Number(body.dataset.y || 0) }));
    const measured = bodies.map(shape);
    const base = measured.map((box, index) => ({
      left: box.left - current[index].x, right: box.right - current[index].x,
      top: box.top - current[index].y, bottom: box.bottom - current[index].y,
      x: box.x - current[index].x, y: box.y - current[index].y
    }));
    const positions = current.map((point) => ({ ...point }));
    const boxAt = (index) => ({
      left: base[index].left + positions[index].x, right: base[index].right + positions[index].x,
      top: base[index].top + positions[index].y, bottom: base[index].bottom + positions[index].y,
      x: base[index].x + positions[index].x, y: base[index].y + positions[index].y
    });
    for (let pass = 0; pass < 80; pass += 1) {
      let foundOverlap = false;
      for (let i = 0; i < bodies.length; i += 1) {
        for (let j = i + 1; j < bodies.length; j += 1) {
          const a = boxAt(i);
          const b = boxAt(j);
          const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (overlapX <= 0 || overlapY <= 0) continue;
          foundOverlap = true;
          const horizontal = overlapX < overlapY;
          const dx = horizontal ? (b.x >= a.x ? 1 : -1) : 0;
          const dy = horizontal ? 0 : (b.y >= a.y ? 1 : -1);
          const penetration = horizontal ? overlapX : overlapY;
          const push = penetration * 0.52 + 1;
          positions[i].x -= dx * push;
          positions[i].y -= dy * push;
          positions[j].x += dx * push;
          positions[j].y += dy * push;
        }
      }
      if (!foundOverlap) break;
    }
    // Keep each line of the title comfortably inside the visible canvas after a shove.
    const safe = window.innerWidth <= 600 ? 16 : 36;
    const viewport = world.getBoundingClientRect();
    const rows = [...new Set(bodies.map((body) => body.parentElement))];
    rows.forEach((row) => {
      const rowBodies = bodies.filter((body) => body.parentElement === row);
      const rowIndexes = rowBodies.map((body) => bodies.indexOf(body));
      const bounds = rowIndexes.map(boxAt);
      const left = Math.min(...bounds.map((box) => box.left));
      const right = Math.max(...bounds.map((box) => box.right));
      const shift = left < viewport.left + safe ? viewport.left + safe - left
        : right > viewport.right - safe ? viewport.right - safe - right : 0;
      if (shift) rowIndexes.forEach((index) => { positions[index].x += shift; });
    });
    // Center the complete, settled phrase in the available canvas.
    const allBounds = bodies.map((_, index) => boxAt(index));
    const left = Math.min(...allBounds.map((box) => box.left));
    const right = Math.max(...allBounds.map((box) => box.right));
    const top = Math.min(...allBounds.map((box) => box.top));
    const bottom = Math.max(...allBounds.map((box) => box.bottom));
    const targetX = viewport.left + (viewport.width - (right - left)) / 2 - left;
    const targetY = viewport.top + (viewport.height - (bottom - top)) / 2 - top;
    const shiftX = Math.max(viewport.left + safe - left, Math.min(viewport.right - safe - right, targetX));
    const shiftY = Math.max(viewport.top + safe - top, Math.min(viewport.bottom - safe - bottom, targetY));
    positions.forEach((point) => { point.x += shiftX; point.y += shiftY; });
    bodies.forEach((body, index) => setPosition(body, positions[index].x, positions[index].y));
    if (updateHome) bodies.forEach((body) => {
      body.dataset.homeX = body.dataset.x;
      body.dataset.homeY = body.dataset.y;
    });
    if (!animate) requestAnimationFrame(() => requestAnimationFrame(() => world.classList.remove('is-settling')));
  }

  function addInteraction(node, index) {
    node.dataset.physicsId = String(index);
    node.dataset.x = '0';
    node.dataset.y = '0';
    node.addEventListener('keydown', (event) => {
      const distance = event.shiftKey ? 48 : 16;
      const directions = { ArrowLeft: [-distance, 0], ArrowRight: [distance, 0], ArrowUp: [0, -distance], ArrowDown: [0, distance] };
      if (event.key === 'Escape') {
        event.preventDefault();
        bodies.forEach(reset);
        return;
      }
      const move = directions[event.key];
      if (!move) return;
      event.preventDefault();
      setPosition(node, Number(node.dataset.x) + move[0], Number(node.dataset.y) + move[1]);
      collide(node);
      settleOverlaps(true, true);
    });

    let drag;
    let dragFrame;
    node.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      const current = visualPosition(node);
      setPosition(node, current.x, current.y);
      node.classList.add('is-dragging');
      drag = {
        x: event.clientX, y: event.clientY,
        startX: current.x, startY: current.y,
        clientX: event.clientX, clientY: event.clientY
      };
      node.setPointerCapture(event.pointerId);
    });
    node.addEventListener('pointermove', (event) => {
      if (!drag || !node.hasPointerCapture(event.pointerId)) return;
      drag.clientX = event.clientX;
      drag.clientY = event.clientY;
      if (dragFrame) return;
      dragFrame = requestAnimationFrame(() => {
        dragFrame = 0;
        if (!drag) return;
        setPosition(node, drag.startX + drag.clientX - drag.x, drag.startY + drag.clientY - drag.y);
        collide(node);
      });
    });
    const finish = (event) => {
      if (drag) {
        if (dragFrame) cancelAnimationFrame(dragFrame);
        dragFrame = 0;
        if (event.type === 'pointerup') {
          drag.clientX = event.clientX;
          drag.clientY = event.clientY;
          setPosition(node, drag.startX + drag.clientX - drag.x, drag.startY + drag.clientY - drag.y);
          collide(node);
        }
        drag = null;
        node.classList.remove('is-dragging');
        settleOverlaps(true, true);
      }
      drag = null;
      node.classList.remove('is-dragging');
      activeContacts.clear();
    };
    node.addEventListener('pointerup', finish);
    node.addEventListener('pointercancel', finish);
    bodies.push(node);
  }

  words.forEach((word, rowIndex) => {
    const row = document.createElement('div');
    row.className = 'stage-word';
    row.dataset.shiftUnits = String(chosenRowLayout[rowIndex % chosenRowLayout.length]);
    field.appendChild(row);
    word.forEach((character) => {
      if (/\s/u.test(character)) {
        const spacer = document.createElement('span');
        spacer.className = 'stage-space';
        spacer.setAttribute('aria-hidden', 'true');
        row.appendChild(spacer);
        return;
      }
      const index = bodies.length;
      const button = document.createElement('button');
      const glyph = document.createElement('span');
      button.type = 'button';
      button.className = 'stage-letter';
      button.classList.add(`stage-letter--${typeStyles[Math.floor(Math.random() * typeStyles.length)]}`);
      button.setAttribute('aria-describedby', 'letter-help');
      button.setAttribute('aria-label', `Move letter ${character}, ${index + 1} of ${letterCount}`);
      button.style.setProperty('--tilt', `${(Math.random() * 48 - 24).toFixed(1)}deg`);
      button.style.setProperty('--leave-delay', `${Math.floor(Math.random() * 110)}ms`);
      button.dataset.restX = (Math.random() * 0.28 - 0.14).toFixed(3);
      button.dataset.restY = (Math.random() * 0.48 - 0.24).toFixed(3);
      let colorIndex = Math.floor(Math.random() * (colors.length - 1));
      if (previousColor >= 0 && colorIndex >= previousColor) colorIndex += 1;
      previousColor = colorIndex;
      button.style.setProperty('--magnet-color', colors[colorIndex][0]);
      button.style.setProperty('--magnet-side', colors[colorIndex][1]);
      button.style.setProperty('--magnet-light', colors[colorIndex][2]);
      button.style.setProperty('--magnet-dark', colors[colorIndex][3]);
      glyph.className = 'magnet-glyph';
      glyph.textContent = character.toLocaleUpperCase();
      glyph.dataset.glyph = character.toLocaleUpperCase();
      button.appendChild(glyph);
      row.appendChild(button);
      addInteraction(button, index);
    });
  });

  fitField();
  settleOverlaps(true);
  let resizeFrame;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      fitField();
      settleOverlaps(true);
    });
  }, { passive: true });

  document.querySelectorAll('.site-header a[href]').forEach((link) => {
    link.addEventListener('click', (event) => {
      if (!document.body.classList.contains('home') || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target || link.hasAttribute('download')) return;
      const destination = new URL(link.href, window.location.href);
      if (destination.origin !== window.location.origin || destination.pathname === window.location.pathname) return;
      event.preventDefault();
      document.body.classList.add('is-leaving');
      window.setTimeout(() => { window.location.href = destination.href; }, 260);
    });
  });
})();
