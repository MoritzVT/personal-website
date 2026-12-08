const projectFilter = (() => {
  const control = document.getElementById('project-filter');
  const knob = document.getElementById('filter-knob');
  const status = document.getElementById('filter-status');
  const header = document.querySelector('.site-header');
  const list = document.getElementById('project-list');
  const maxTravel = () => Math.min(180, Math.max(24, window.innerWidth / 2 - 18));
  const deadZone = 24;
  let selection = 'none';
  let gesture = null;
  let suppressClick = false;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let pointerPosition = null;
  let ringWidth = 2;
  let ringTarget = 2;
  let ringFrame = null;
  let lastRingTime = null;
  const holdDuration = 360;
  let holdFrame = null;

  function animateHold(time) {
    holdFrame = null;
    if (!gesture) return;
    if (gesture.holdStart === null) gesture.holdStart = time;
    const progress = Math.min(1, (time - gesture.holdStart) / holdDuration);
    const angle = reducedMotion.matches && progress < 1 ? 0 : progress * 360;
    control.style.setProperty('--hold-angle', `${angle}deg`);
    if (progress < 1) {
      holdFrame = window.requestAnimationFrame(animateHold);
    } else {
      gesture.ready = true;
      // Ignore movement during charging; dragging starts where the hold completes.
      gesture.x = gesture.lastX;
      gesture.y = gesture.lastY;
      control.classList.add('is-ready');
    }
  }

  function updateRingTarget() {
    ringTarget = 2;
    if (!pointerPosition || control.hidden || gesture || selection !== 'none') return;
    const rect = control.getBoundingClientRect();
    const distance = Math.hypot(pointerPosition.x - (rect.left + rect.width / 2), pointerPosition.y - (rect.top + rect.height / 2));
    const proximity = Math.max(0, 1 - distance / 150);
    ringTarget += 5 * proximity * proximity * (3 - 2 * proximity);
  }

  function animateRing(time) {
    ringFrame = null;
    updateRingTarget();
    // Time-based easing feels the same on 60Hz and high-refresh displays.
    const elapsed = lastRingTime === null ? 1000 / 60 : Math.max(0, Math.min(64, time - lastRingTime));
    lastRingTime = time;
    ringWidth += (ringTarget - ringWidth) * (1 - Math.exp(-elapsed / 75));
    if (Math.abs(ringTarget - ringWidth) < .005) ringWidth = ringTarget;
    control.style.setProperty('--ring-stroke', `${ringWidth}px`);
    if (ringWidth !== ringTarget) ringFrame = window.requestAnimationFrame(animateRing);
    else lastRingTime = null;
  }

  function queueRing() {
    if (reducedMotion.matches) {
      if (ringFrame !== null) window.cancelAnimationFrame(ringFrame);
      ringFrame = null;
      lastRingTime = null;
      updateRingTarget();
      ringWidth = ringTarget;
      control.style.setProperty('--ring-stroke', `${ringWidth}px`);
    } else if (ringFrame === null) {
      ringFrame = window.requestAnimationFrame(animateRing);
    }
  }

  const categoryAt = position => Math.abs(position) <= deadZone ? 'none' : position < 0 ? 'film' : 'swe';

  function paint(position, preview) {
    control.style.setProperty('--knob-offset', `${position}px`);
    control.style.setProperty('--dot-scale', String(1 - .55 * Math.min(1, Math.abs(position) / maxTravel())));
    control.dataset.preview = preview;
    control.classList.toggle('is-offset', Math.abs(position) > deadZone);
  }

  function applyToCards() {
    for (const card of list.children) {
      card.classList.toggle('is-dimmed', !control.hidden && selection !== 'none' && card.dataset.tag !== selection);
    }
  }

  function commit(category, announce = true) {
    selection = category;
    control.dataset.selection = category;
    control.dataset.preview = category;
    control.classList.remove('is-offset');
    knob.setAttribute('aria-valuenow', category === 'film' ? '-1' : category === 'swe' ? '1' : '0');
    const text = category === 'none' ? 'All projects' : `${category.toUpperCase()} projects highlighted`;
    knob.setAttribute('aria-valuetext', text);
    if (announce) status.textContent = text;
    applyToCards();
    queueRing();
  }

  function finishGesture(cancel = false) {
    if (!gesture) return;
    const active = gesture;
    gesture = null;
    if (holdFrame !== null) window.cancelAnimationFrame(holdFrame);
    holdFrame = null;
    if (!active.ready) control.style.setProperty('--hold-angle', '0deg');
    suppressClick = !cancel && active.moved;
    control.classList.remove('is-pressed', 'is-dragging', 'is-ready');
    if (control.hasPointerCapture(active.id)) control.releasePointerCapture(active.id);
    commit(cancel ? selection : active.moved ? categoryAt(active.position) : 'none', !cancel);
  }

  control.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || gesture) return;
    control.classList.add('is-pointer-input');
    suppressClick = false;
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY, position: 0, moved: false, ready: false, holdStart: null };
    control.style.setProperty('--hold-angle', '0deg');
    paint(0, 'none');
    control.setPointerCapture(event.pointerId);
    knob.focus({ preventScroll: true });
    control.classList.add('is-pressed');
    holdFrame = window.requestAnimationFrame(animateHold);
  });

  control.addEventListener('pointermove', event => {
    if (!gesture || event.pointerId !== gesture.id) return;
    gesture.lastX = event.clientX;
    gesture.lastY = event.clientY;
    if (!gesture.ready) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!gesture.moved && (Math.abs(dx) < 5 || Math.abs(dx) < Math.abs(dy))) return;
    gesture.moved = true;
    if (event.cancelable) event.preventDefault();
    control.classList.add('is-dragging');
    gesture.position = Math.max(-maxTravel(), Math.min(maxTravel(), dx));
    paint(gesture.position, categoryAt(gesture.position));
  });

  control.addEventListener('pointerup', event => {
    if (event.pointerId === gesture?.id) finishGesture();
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    control.addEventListener(type, event => {
      if (event.pointerId === gesture?.id) finishGesture(true);
    });
  }

  // Pointer releases commit directly; their following click must not clear a drag.
  control.addEventListener('click', () => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    commit('none');
  });
  knob.addEventListener('keydown', event => {
    control.classList.remove('is-pointer-input');
    const categories = { ArrowLeft: 'film', ArrowRight: 'swe', Enter: 'none', ' ': 'none', Home: 'none', Escape: 'none' };
    if (!Object.hasOwn(categories, event.key)) return;
    event.preventDefault();
    finishGesture(true);
    commit(categories[event.key]);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab') control.classList.remove('is-pointer-input');
  });

  document.addEventListener('pointermove', event => {
    if (control.hidden || gesture || event.pointerType !== 'mouse') return;
    pointerPosition = { x: event.clientX, y: event.clientY };
    queueRing();
  }, { passive: true });
  document.addEventListener('pointerout', event => {
    if (!event.relatedTarget) {
      pointerPosition = null;
      queueRing();
    }
  });
  window.addEventListener('blur', () => {
    finishGesture(true);
    pointerPosition = null;
    queueRing();
  });
  window.addEventListener('scroll', queueRing, { passive: true });
  window.addEventListener('resize', queueRing, { passive: true });

  return {
    sync(visible) {
      finishGesture(true);
      control.hidden = !visible;
      header.classList.toggle('has-project-filter', visible);
      if (!visible) pointerPosition = null;
      commit(selection, false);
    },
  };
})();
