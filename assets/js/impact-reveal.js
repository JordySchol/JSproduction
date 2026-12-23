/* One-time, viewport-triggered reveals for the research impact dashboard. */
(function (root) {
  'use strict';
  const motion = root.matchMedia?.('(prefers-reduced-motion: reduce)');
  if (!root.IntersectionObserver || !root.requestAnimationFrame || !motion) return;

  const NS = 'http://www.w3.org/2000/svg';
  const seen = new Set(), states = new Map(), byElement = new Map();
  let serial = 0;
  const ease = t => 1 - (1 - t) ** 3;
  const clamp = t => Math.max(0, Math.min(1, t));
  const num = (node, attr) => Number(node.getAttribute(attr));
  const svg = (doc, tag, attributes) => {
    const node = doc.createElementNS(NS, tag);
    Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, String(value)));
    return node;
  };
  const restoreAttr = (node, attr, value) => value === null ? node.removeAttribute(attr) : node.setAttribute(attr, value);
  function mark(node, attrs = []) {
    const originals = Object.fromEntries(attrs.map(attr => [attr, node.getAttribute(attr)]));
    const opacity = node.style.opacity;
    node.style.opacity = '0';
    return {
      node, originals,
      show(amount) { node.style.opacity = String(amount); },
      restore() {
        node.style.opacity = opacity;
        Object.entries(originals).forEach(([attr, value]) => restoreAttr(node, attr, value));
      }
    };
  }
  function groupsBy(nodes, attribute) {
    const grouped = new Map();
    nodes.forEach(node => {
      // Identical dates/categories across series reveal together, not one series at a time.
      const position = num(node, attribute);
      if (!Number.isFinite(position)) return;
      const key = Math.round(position * 1000) / 1000;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(node);
    });
    return [...grouped.entries()].sort((a, b) => a[0] - b[0]);
  }
  function lineReveal(element) {
    const groups = groupsBy([...element.querySelectorAll('circle[cx][cy]')], 'cx');
    if (!groups.length) return null;
    const links = [...element.querySelectorAll('path.impact-line, path[stroke], line[data-impact-segment]')];
    // Clip strokes rather than animating dash offsets, preserving dashed historical lines and gaps.
    const doc = element.ownerDocument, view = element.viewBox.baseVal, pad = 12;
    const id = 'impact-reveal-clip-' + (++serial);
    const defs = svg(doc, 'defs', {}), clip = svg(doc, 'clipPath', {id, clipPathUnits: 'userSpaceOnUse'});
    const left = view.x - pad;
    const rect = svg(doc, 'rect', {x: left, y: view.y - pad, width: 0, height: view.height + 2 * pad});
    clip.append(rect); defs.append(clip); element.prepend(defs);
    const previousClips = links.map(node => [node, node.getAttribute('clip-path')]);
    links.forEach(node => node.setAttribute('clip-path', 'url(#' + id + ')'));
    const marks = groups.map(([position, nodes]) => ({position, marks: nodes.map(node => mark(node))}));
    return {
      count: marks.length,
      update(index, amount) { marks[index].marks.forEach(item => item.show(amount)); },
      advance(position) {
        const index = Math.min(marks.length - 1, Math.floor(position));
        const next = Math.min(marks.length - 1, index + 1);
        const x = marks[index].position + (marks[next].position - marks[index].position) * (position - index);
        rect.setAttribute('width', String(Math.max(0, x - left + 2)));
      },
      restore() {
        marks.forEach(group => group.marks.forEach(item => item.restore()));
        previousClips.forEach(([node, value]) => restoreAttr(node, 'clip-path', value));
        defs.remove();
      }
    };
  }
  function barReveal(element) {
    const groups = groupsBy([...element.querySelectorAll('rect[x][height]')], 'x');
    if (!groups.length) return null;
    const marks = groups.map(([, nodes]) => {
      const baseline = Math.max(...nodes.map(node => num(node, 'y') + num(node, 'height')));
      return {baseline, marks: nodes.map(node => mark(node, ['y', 'height']))};
    });
    return {
      count: marks.length,
      update(index, amount) {
        const group = marks[index];
        group.marks.forEach(item => {
          // Every segment in a stacked bar grows from the same baseline.
          const y = Number(item.originals.y), height = Number(item.originals.height);
          item.node.setAttribute('y', String(group.baseline - (group.baseline - y) * amount));
          item.node.setAttribute('height', String(height * amount));
          item.show(amount);
        });
      },
      restore() { marks.forEach(group => group.marks.forEach(item => item.restore())); }
    };
  }
  function mapReveal(element) {
    const marks = [...element.querySelectorAll('.ia-map-bubble')].map(node => mark(node, ['r']));
    if (!marks.length) return null;
    return {
      count: marks.length,
      update(index, amount) {
        const item = marks[index];
        item.node.setAttribute('r', String(Number(item.originals.r) * amount));
        item.show(amount);
      },
      restore() { marks.forEach(item => item.restore()); }
    };
  }
  function heatmapReveal(element) {
    const grouped = new Map();
    element.querySelectorAll('tbody tr').forEach(row => {
      [...row.children].forEach((cell, index) => {
        if (cell.tagName !== 'TD' || cell.classList.contains('ia-heatmap-missing')) return;
        if (!grouped.has(index)) grouped.set(index, []);
        grouped.get(index).push(mark(cell));
      });
    });
    const groups = [...grouped.entries()].sort((a, b) => a[0] - b[0]).map(([, cells]) => cells);
    if (!groups.length) return null;
    return {
      count: groups.length,
      update(index, amount) { groups[index].forEach(item => item.show(amount)); },
      restore() { groups.forEach(cells => cells.forEach(item => item.restore())); }
    };
  }
  function donutReveal(element) {
    const background = element.style.background;
    if (!background.includes('conic-gradient')) return null;
    const sweep = amount => {
      const end = (100 * amount).toFixed(3) + '%';
      element.style.background = 'conic-gradient(transparent 0 ' + end + ', #0c2130 ' + end + ' 100%), ' + background;
    };
    sweep(0);
    return {count: 1, duration: 850, update(_, amount) { sweep(amount); }, restore() { element.style.background = background; }};
  }

  function finish(state, complete = true) {
    if (!state || states.get(state.key) !== state) return;
    if (complete) seen.add(state.key);
    if (state.frame !== null) root.cancelAnimationFrame(state.frame);
    observer.unobserve(state.element);
    state.element.removeEventListener('focusin', state.focus);
    state.effect.restore();
    byElement.delete(state.element);
    states.delete(state.key);
  }
  function start(state) {
    if (!state || state.frame !== null) return;
    seen.add(state.key);
    observer.unobserve(state.element);
    if (motion.matches || !state.element.isConnected) { finish(state); return; }
    const effect = state.effect, count = effect.count;
    // Keep very long histories responsive: at most about two seconds, even with hundreds of points.
    const step = Math.min(160, 1700 / Math.max(1, count - 1));
    const fade = effect.duration || 210;
    const duration = (count - 1) * step + fade;
    let began, completed = 0;
    function frame(now) {
      if (!state.element.isConnected || motion.matches) { finish(state); return; }
      if (began === undefined) began = now;
      const elapsed = now - began;
      const latest = Math.min(count - 1, Math.floor(elapsed / step));
      for (let i = completed; i <= latest; i++) {
        const progress = clamp((elapsed - i * step) / fade);
        effect.update(i, ease(progress));
        if (progress === 1) completed = i + 1;
      }
      if (effect.advance) effect.advance(Math.min(count - 1, elapsed / step));
      if (elapsed >= duration) { finish(state); return; }
      state.frame = root.requestAnimationFrame(frame);
    }
    state.frame = root.requestAnimationFrame(frame);
  }
  const observer = new root.IntersectionObserver(entries => {
    entries.forEach(entry => {
      const state = byElement.get(entry.target);
      if (!state) return;
      if (!entry.target.isConnected) { finish(state, false); return; }
      if (entry.isIntersecting && entry.intersectionRatio >= .12) start(state);
    });
  }, {threshold: [.12]});

  function register(element, key, type) {
    // A filter or changing the selected paper may replace a chart before or during its reveal.
    finish(states.get(key), false);
    if (!element || seen.has(key) || motion.matches) return;
    const create = {line: lineReveal, bars: barReveal, map: mapReveal, heatmap: heatmapReveal, donut: donutReveal}[type];
    if (!create) return;
    const effect = create(element);
    if (!effect) return;
    const state = {element, key, effect, frame: null, focus: null};
    state.focus = () => finish(state); // Keyboard navigation exposes the full chart immediately.
    states.set(key, state);
    byElement.set(element, state);
    element.addEventListener('focusin', state.focus);
    observer.observe(element);
  }
  // Turning reduced motion on while a chart is waiting or animating immediately restores all data.
  motion.addEventListener?.('change', event => {
    if (event.matches) [...states.values()].forEach(state => finish(state));
  });
  root.ImpactReveal = {register, cancel: key => finish(states.get(key), false)};
})(typeof window !== 'undefined' ? window : globalThis);
