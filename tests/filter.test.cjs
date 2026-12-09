const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

// Only the DOM surface used by the app; pointer capture loss is synchronous here
// to exercise cleanup ordering as well as the browser's normal event sequence.
class Element {
  constructor(tag = '') {
    this.tag = tag;
    this.children = [];
    this.dataset = {};
    this.attributes = {};
    this.listeners = new Map();
    this.captures = new Set();
    this.classes = new Set();
    this.style = { setProperty(name, value) { this[name] = value; } };
    this.classList = {
      add: (...names) => names.forEach(name => this.classes.add(name)),
      remove: (...names) => names.forEach(name => this.classes.delete(name)),
      toggle: (name, enabled) => {
        const next = enabled ?? !this.classes.has(name);
        if (next) this.classes.add(name);
        else this.classes.delete(name);
        return next;
      },
    };
  }
  append(...items) { this.children.push(...items); }
  replaceChildren() { this.children = []; }
  setAttribute(name, value) { this.attributes[name] = value; }
  getAttribute(name) { return this.attributes[name]; }
  removeAttribute(name) { delete this.attributes[name]; }
  addEventListener(name, handler) {
    if (!this.listeners.has(name)) this.listeners.set(name, []);
    this.listeners.get(name).push(handler);
  }
  emit(name, values = {}) {
    const event = { isPrimary: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 150, clientY: 28, cancelable: true,
      preventDefault() { this.defaultPrevented = true; }, ...values };
    this.dispatch(name, event);
    return event;
  }
  dispatch(name, event) {
    for (const handler of this.listeners.get(name) || []) handler(event);
    if (this.parentElement) this.parentElement.dispatch(name, event);
  }
  focus() {}
  setPointerCapture(id) { this.captures.add(id); }
  hasPointerCapture(id) { return this.captures.has(id); }
  releasePointerCapture(id) {
    this.captures.delete(id);
    this.emit('lostpointercapture', { pointerId: id });
  }
  getBoundingClientRect() {
    this.rectReads = (this.rectReads || 0) + 1;
    return { left: 0, top: 0, width: 300, height: 56 };
  }
}

function setup({ reducedMotion = false } = {}) {
  const nodes = new Map();
  const get = key => {
    if (!nodes.has(key)) nodes.set(key, new Element());
    return nodes.get(key);
  };
  const links = ['projects', 'extra', 'cv', 'about'].map(page => Object.assign(new Element('a'), { hash: '#' + page }));
  get('navigation').querySelectorAll = () => links;
  const document = Object.assign(new Element(), { getElementById: get, querySelector: get, createElement: tag => new Element(tag), body: new Element() });
  get('filter-knob').parentElement = get('project-filter');
  let clock = 0;
  let frameId = 0;
  const frames = new Map();
  const mobileLayout = Object.assign(new Element(), { matches: false });
  const window = Object.assign(new Element(), {
    innerWidth: 1200, scrollTo() {},
    matchMedia: query => query === '(max-width: 767px)' ? mobileLayout : Object.assign(new Element(), { matches: reducedMotion }),
    requestAnimationFrame(callback) { frames.set(++frameId, callback); return frameId; },
    cancelAnimationFrame(id) { frames.delete(id); },
  });
  function frame(elapsed = 1000 / 60) {
    clock += elapsed;
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach(callback => callback(clock));
  }
  function hold() {
    frame(0);
    frame(360);
  }
  const location = { hash: '' };
  const context = vm.createContext({ document, window, location });
  for (const file of ['filter.js', 'script.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
  }
  const knob = get('filter-knob');
  return {
    get, knob, links, document, window,
    control: get('project-filter'),
    frame, hold,
    pendingFrames: () => frames.size,
    settle() {
      let count = 0;
      while (frames.size && count++ < 200) frame();
      assert.equal(frames.size, 0, 'Animation should stop when settled');
    },
    cards: () => get('project-list').children,
    setMobile(matches) {
      mobileLayout.matches = matches;
      mobileLayout.emit('change');
    },
    dimmed: () => get('project-list').children.filter(card => card.classes.has('is-dimmed')),
    route(hash) { location.hash = hash; window.emit('hashchange'); },
    key(key) { return knob.emit('keydown', { key }); },
    drag(from, to, type = 'mouse') {
      knob.emit('pointerdown', { clientX: from, pointerType: type });
      hold();
      knob.emit('pointermove', { clientX: to, pointerType: type });
      knob.emit('pointerup', { clientX: to, pointerType: type });
      knob.emit('click', { detail: 1, pointerType: type });
    },
  };
}

test('initial state shows all eight main cards and an unselected control', () => {
  const app = setup();
  assert.equal(app.control.hidden, false);
  assert.equal(app.control.dataset.selection, 'none');
  assert.equal(app.cards().length, 8);
  assert.equal(app.dimmed().length, 0);
  assert.equal(app.knob.getAttribute('aria-valuenow'), '0');
});

test('radial wipe must finish before labels and dragging activate', () => {
  const app = setup();
  app.knob.emit('pointerdown');
  assert.equal(app.control.classes.has('is-ready'), false);
  assert.equal(app.control.style['--hold-angle'], '0deg');
  app.frame(0);
  app.frame(180);
  assert.equal(app.control.style['--hold-angle'], '180deg');
  assert.equal(app.control.classes.has('is-ready'), false);
  app.knob.emit('pointermove', { clientX: 230 });
  assert.equal(app.control.style['--knob-offset'], '0px');
  assert.equal(app.control.classes.has('is-dragging'), false);
  app.frame(180);
  assert.equal(app.control.style['--hold-angle'], '360deg');
  assert.equal(app.control.classes.has('is-ready'), true);
  assert.equal(app.control.style['--knob-offset'], '0px');
  app.knob.emit('pointermove', { clientX: 280 });
  assert.equal(app.control.style['--knob-offset'], '50px');
  app.knob.emit('pointerup');
  assert.equal(app.control.dataset.selection, 'swe');
});

test('releasing before completion resets the wipe and cannot select a category', () => {
  const app = setup();
  app.knob.emit('pointerdown');
  app.frame(0);
  app.frame(200);
  app.knob.emit('pointermove', { clientX: 300 });
  app.knob.emit('pointerup');
  app.knob.emit('click', { detail: 1 });
  assert.equal(app.control.style['--hold-angle'], '0deg');
  assert.equal(app.control.dataset.selection, 'none');
  app.settle();
  assert.equal(app.control.classes.has('is-ready'), false);
  app.knob.emit('pointerdown');
  app.frame(0);
  app.frame(100);
  assert.ok(parseFloat(app.control.style['--hold-angle']) < 180);
  app.knob.emit('pointercancel');
});

test('canceling an incomplete wipe preserves the existing category', () => {
  for (const action of ['pointercancel', 'lostpointercapture', 'blur', 'route']) {
    const app = setup();
    app.key('ArrowRight');
    app.knob.emit('pointerdown');
    app.frame(0);
    app.frame(150);
    if (action === 'blur') app.window.emit('blur');
    else if (action === 'route') app.route('#extra');
    else app.control.emit(action);
    app.settle();
    assert.equal(app.control.style['--hold-angle'], '0deg', action);
    assert.equal(app.control.classes.has('is-ready'), false, action);
    assert.equal(app.control.dataset.selection, 'swe', action);
  }
});

test('reduced motion retains the activation delay without sweeping the fill', () => {
  const app = setup({ reducedMotion: true });
  app.knob.emit('pointerdown');
  app.frame(0);
  app.frame(180);
  assert.equal(app.control.style['--hold-angle'], '0deg');
  assert.equal(app.control.classes.has('is-ready'), false);
  app.frame(180);
  assert.equal(app.control.style['--hold-angle'], '360deg');
  assert.equal(app.control.classes.has('is-ready'), true);
});

test('drag previews labels, commits on release, and ignores the subsequent click', () => {
  const app = setup();
  app.knob.emit('pointerdown');
  assert.ok(app.control.classes.has('is-pressed'));
  app.hold();
  app.knob.emit('pointermove', { clientX: 40 });
  assert.equal(app.control.dataset.preview, 'film');
  assert.equal(app.control.dataset.selection, 'none');
  assert.equal(app.dimmed().length, 0);
  app.knob.emit('pointerup', { clientX: 40 });
  app.knob.emit('click', { detail: 1 });
  assert.equal(app.control.dataset.selection, 'film');
  assert.deepEqual(app.dimmed().map(card => card.href), ['#project/bag', '#project/docubase', '#project/lifesplit']);
  assert.equal(app.control.style['--knob-offset'], '-110px');
  assert.equal(app.control.classes.has('is-pressed'), false);
});

test('SWE selection survives navigation, including Extra', () => {
  const app = setup();
  app.drag(150, 270);
  assert.equal(app.dimmed().length, 5);
  const href = app.cards()[0].href;
  app.route(href);
  assert.equal(app.control.hidden, true);
  assert.equal(app.get('project-detail').hidden, false);
  app.route('#extra');
  assert.equal(app.control.hidden, false);
  assert.equal(app.control.dataset.selection, 'swe');
  assert.deepEqual(app.cards().map(card => card.href), ['#project/a-couple-of-circles', '#project/for-annet', '#project/fall-line']);
  assert.equal(app.dimmed().length, 2);
  assert.equal(app.cards()[2].children[0].style['--project-image'], 'url("assets/fall-line.webp")');
  assert.ok(app.cards().every(card => card.tag === 'a' && card.href.startsWith('#project/')));
  const annet = app.cards().find(card => card.href === '#project/for-annet');
  assert.ok(annet);
  assert.equal(annet.children[0].style['--project-image'], 'url("assets/for-annet.webp")');
  app.route(annet.href);
  assert.equal(app.get('project-title').textContent, 'For Annet');
  assert.equal(app.get('project-subtitle').textContent, 'Letter to my Sister');
  assert.equal(app.get('project-back').href, '#extra');
});

test('mobile hides the filter and restores the desktop selection on resize', () => {
  const app = setup();
  app.key('ArrowRight');
  assert.equal(app.dimmed().length, 5);
  app.setMobile(true);
  assert.equal(app.control.hidden, true);
  assert.equal(app.dimmed().length, 0);
  app.route('#extra');
  assert.equal(app.control.hidden, true);
  assert.equal(app.dimmed().length, 0);
  app.setMobile(false);
  assert.equal(app.control.hidden, false);
  assert.equal(app.control.dataset.selection, 'swe');
  assert.equal(app.dimmed().length, 2);
});

test('mobile cards preview on the first tap and follow the link on the second', () => {
  const app = setup();
  const [first, second] = app.cards();
  assert.equal(first.emit('click', { detail: 1 }).defaultPrevented, undefined);
  app.setMobile(true);
  assert.equal(first.emit('click', { detail: 0 }).defaultPrevented, undefined);
  assert.equal(first.emit('click', { detail: 1 }).defaultPrevented, true);
  assert.ok(first.classes.has('is-previewed'));
  assert.equal(first.emit('click', { detail: 2 }).defaultPrevented, undefined);
  assert.equal(second.emit('click', { detail: 1 }).defaultPrevented, true);
  assert.ok(!first.classes.has('is-previewed') && second.classes.has('is-previewed'));
  app.setMobile(false);
  assert.ok(!second.classes.has('is-previewed'));
  app.setMobile(true);
  second.emit('click', { detail: 1 });
  app.route(second.href);
  assert.ok(!second.classes.has('is-previewed'));
});

test('tap anywhere and dragging back to the center both clear', () => {
  const app = setup();
  app.key('ArrowRight');
  app.knob.emit('pointerdown', { clientX: 286 });
  app.knob.emit('pointerup', { clientX: 286 });
  assert.equal(app.control.dataset.selection, 'none');
  app.key('ArrowLeft');
  app.knob.emit('pointerdown');
  app.hold();
  app.knob.emit('pointermove', { clientX: 260 });
  app.knob.emit('pointermove', { clientX: 150 });
  app.knob.emit('pointerup');
  app.knob.emit('click', { detail: 1 });
  assert.equal(app.control.dataset.selection, 'none');
  assert.equal(app.dimmed().length, 0);
  for (const x of [50, 150, 250]) {
    app.key('ArrowRight');
    app.control.emit('pointerdown', { clientX: x });
    app.control.emit('pointerup', { clientX: x });
    app.control.emit('click', { clientX: x, detail: 1 });
    assert.equal(app.control.dataset.selection, 'none');
  }
});

test('dragging starts from the center after either selection and the dot vanishes on release', () => {
  const app = setup();
  app.key('ArrowLeft');
  app.drag(150, 290);
  assert.equal(app.control.dataset.selection, 'swe');
  assert.equal(app.control.classes.has('is-pressed'), false);
  app.drag(150, 10);
  assert.equal(app.control.dataset.selection, 'film');
  assert.equal(app.control.classes.has('is-pressed'), false);
});

test('drag range extends to 180px and dot shrinks progressively outward', () => {
  const app = setup();
  app.knob.emit('pointerdown');
  app.hold();
  assert.equal(Number(app.control.style['--dot-scale']), 1);
  app.knob.emit('pointermove', { clientX: 240 });
  const midpointScale = Number(app.control.style['--dot-scale']);
  app.knob.emit('pointermove', { clientX: 350 });
  assert.equal(app.control.style['--knob-offset'], '180px');
  const edgeScale = Number(app.control.style['--dot-scale']);
  assert.ok(midpointScale < 1 && midpointScale > edgeScale);
  assert.ok(Math.abs(edgeScale - .45) < .001);
  app.knob.emit('pointerup', { clientX: 350 });
  assert.equal(app.control.classes.has('is-pressed'), false);
  assert.equal(app.control.style['--knob-offset'], '180px');
});

test('drag bounds stay within narrow mobile viewports', () => {
  const app = setup();
  app.window.innerWidth = 320;
  app.drag(150, 450, 'touch');
  assert.equal(app.control.style['--knob-offset'], '142px');
  assert.equal(app.control.dataset.selection, 'swe');
});

test('keyboard selection, clearing, and semantic value announcements', () => {
  const app = setup();
  assert.equal(app.key('ArrowLeft').defaultPrevented, true);
  assert.equal(app.knob.getAttribute('aria-valuenow'), '-1');
  assert.equal(app.get('filter-status').textContent, 'FILM projects highlighted');
  app.key('ArrowRight');
  assert.equal(app.knob.getAttribute('aria-valuenow'), '1');
  for (const key of ['Enter', ' ']) {
    app.key('ArrowLeft');
    app.key(key);
    assert.equal(app.control.dataset.selection, 'none');
  }
});

test('cancel, capture loss, window blur, and route changes restore the last committed category', () => {
  for (const action of ['pointercancel', 'lostpointercapture', 'blur', 'route']) {
    const app = setup();
    app.key('ArrowRight');
    app.knob.emit('pointerdown', { clientX: 286 });
    app.hold();
    app.knob.emit('pointermove', { clientX: 20 });
    if (action === 'blur') app.window.emit('blur');
    else if (action === 'route') app.route('#extra');
    else app.knob.emit(action);
    assert.equal(app.control.dataset.selection, 'swe', action);
    assert.equal(app.control.dataset.preview, 'swe', action);
    assert.equal(app.control.classes.has('is-pressed'), false, action);
  }
});

test('touch drag selects, secondary pointers are ignored, and vertical pans can cancel', () => {
  const app = setup();
  app.knob.emit('pointerdown', { isPrimary: false });
  assert.equal(app.control.classes.has('is-pressed'), false);
  app.drag(150, 270, 'touch');
  assert.equal(app.control.dataset.selection, 'swe');
  app.knob.emit('pointerdown', { clientX: 286, pointerType: 'touch' });
  app.knob.emit('pointermove', { clientX: 280, clientY: 100, pointerType: 'touch' });
  assert.equal(app.control.classes.has('is-dragging'), false);
  app.knob.emit('pointercancel');
  assert.equal(app.control.dataset.selection, 'swe');
});

test('proximity thickens the ring and leaving the document resets it', () => {
  const app = setup();
  app.document.emit('pointermove');
  app.frame();
  const first = parseFloat(app.control.style['--ring-stroke']);
  assert.ok(first > 2 && first < 7, 'Ease toward the target instead of jumping');
  app.frame();
  assert.ok(parseFloat(app.control.style['--ring-stroke']) > first);
  app.settle();
  assert.equal(app.control.style['--ring-stroke'], '7px');
  app.document.emit('pointermove', { clientX: 600 });
  app.settle();
  assert.equal(app.control.style['--ring-stroke'], '2px');
  app.document.emit('pointermove');
  app.settle();
  app.document.emit('pointerout', { relatedTarget: null });
  app.settle();
  assert.equal(app.control.style['--ring-stroke'], '2px');
});

test('pointer bursts are coalesced into one measurement per frame', () => {
  const app = setup();
  for (let x = 0; x <= 150; x++) app.document.emit('pointermove', { clientX: x });
  assert.equal(app.pendingFrames(), 1);
  assert.equal(app.control.rectReads || 0, 0);
  app.frame();
  assert.equal(app.control.rectReads, 1);
  app.settle();
  assert.equal(app.control.style['--ring-stroke'], '7px');
});

test('ring easing is time based across refresh rates', () => {
  const standard = setup();
  const fast = setup();
  for (const app of [standard, fast]) {
    app.document.emit('pointermove');
    app.frame(0);
  }
  for (let i = 0; i < 6; i++) standard.frame(1000 / 60);
  for (let i = 0; i < 12; i++) fast.frame(1000 / 120);
  assert.ok(Math.abs(parseFloat(standard.control.style['--ring-stroke']) - parseFloat(fast.control.style['--ring-stroke'])) < .001);
});

test('reduced motion updates the stroke without scheduling animation', () => {
  const app = setup({ reducedMotion: true });
  app.document.emit('pointermove');
  assert.equal(app.control.style['--ring-stroke'], '7px');
  assert.equal(app.pendingFrames(), 0);
  app.document.emit('pointerout', { relatedTarget: null });
  assert.equal(app.control.style['--ring-stroke'], '2px');
});

test('filter is absent on CV, About and details, and invalid routes recover', () => {
  const app = setup();
  for (const route of ['#cv', '#about', '#project/bag']) {
    app.route(route);
    assert.equal(app.control.hidden, true);
  }
  app.route('#project/missing');
  assert.equal(app.control.hidden, false);
  assert.equal(app.cards().length, 8);
});

test('each film detail shows only its own gallery and writeup', () => {
  const app = setup();
  const visual = app.get('project-detail-visual');
  const films = [['the-grandest-tour', 'The Grandest Tour', 'A Feature Film'], ['day-271', 'Day 271', 'A Short Film']];
  const checkContent = active => {
    for (const [id] of films) {
      assert.equal(app.get(`${id}-stills`).hidden, id !== active);
      assert.equal(app.get(`${id}-writeup`).hidden, id !== active);
    }
  };
  checkContent();
  for (const [id, title, subtitle] of films) {
    app.route(`#project/${id}`);
    assert.equal(app.get('project-title').textContent, title);
    assert.equal(app.get('project-subtitle').textContent, subtitle);
    assert.equal(app.get('project-back').href, '#projects');
    assert.equal(visual.hidden, true);
    checkContent(id);
  }
  app.route('#project/docubase');
  checkContent();
});

test('only unfinished project details show the construction sign', () => {
  const app = setup();
  const status = app.get('project-status');
  assert.equal(status.hidden, true);
  for (const id of ['bag', 'docubase', 'lifesplit']) {
    app.route(`#project/${id}`);
    assert.equal(status.hidden, false);
  }
  app.route('#project/day-271');
  assert.equal(status.hidden, true);
});

test('Bag shows its writeup instead of the placeholder', () => {
  const app = setup();
  const writeup = app.get('bag-writeup');
  const visual = app.get('project-detail-visual');
  assert.equal(writeup.hidden, true);
  app.route('#project/bag');
  assert.equal(writeup.hidden, false);
  assert.equal(visual.hidden, true);
  app.route('#project/docubase');
  assert.equal(writeup.hidden, true);
});

test('project videos load only on their routes and unload when leaving', () => {
  const app = setup();
  const video = app.get('project-video');
  const visual = app.get('project-detail-visual');
  assert.equal(video.hidden, true);
  for (const id of ['a-couple-of-circles', 'for-annet', 'limbo', 'last-cast', 'the-grandest-tour', 'lifesplit', 'day-271']) {
    app.route(`#project/${id}`);
    assert.equal(video.hidden, false);
    assert.equal(visual.hidden, true);
    assert.equal(video.children.length, 1);
    const [frame] = video.children;
    assert.equal(frame.tag, 'iframe');
    assert.match(frame.src, /^https:\/\/drive\.google\.com\/file\/d\/[\w-]+\/preview$/);
  }
  app.route('#project/coma');
  assert.equal(video.children[0].src, 'https://www.youtube-nocookie.com/embed/videoseries?list=PLgDj-EG5wYmFxryv7Q5VcClLobuHq0nTI');
  assert.equal(video.children[1].href, 'https://www.youtube.com/playlist?list=PLgDj-EG5wYmFxryv7Q5VcClLobuHq0nTI');
  app.route('#project/fall-line');
  assert.equal(app.get('project-back').href, '#extra');
  assert.equal(video.children.length, 1);
  assert.equal(video.children[0].src, 'https://www.youtube-nocookie.com/embed/lzihK3c_Pro');
  app.route('#extra');
  assert.equal(video.hidden, true);
  assert.equal(video.children.length, 0);
});

test('mobile Drive videos open directly, while desktop and YouTube stay embedded', () => {
  const app = setup();
  const video = app.get('project-video');
  app.setMobile(true);
  app.route('#project/the-grandest-tour');
  assert.equal(video.children.length, 1);
  assert.equal(video.children[0].tag, 'a');
  assert.equal(video.children[0].href, 'https://drive.google.com/file/d/1puw7uMQ7t89dCl2i-EWqKXgHd6M1BTrc/view');
  app.setMobile(false);
  assert.equal(video.children[0].tag, 'iframe');
  app.setMobile(true);
  assert.equal(video.children[0].tag, 'a');
  app.route('#project/fall-line');
  assert.equal(video.children[0].tag, 'iframe');
});

test('Limbo and Frames swap positions, and the Projects sign stays on Projects', () => {
  const app = setup();
  const status = app.get('projects-status');
  assert.deepEqual(app.cards().slice(5).map(card => card.href), ['#project/limbo', '#project/last-cast', '#project/coma']);
  assert.equal(status.hidden, false);
  for (const route of ['#extra', '#about', '#project/bag']) {
    app.route(route);
    assert.equal(status.hidden, true);
  }
});

test('software details display only their own writeups and demos', () => {
  const app = setup();
  const lifesplit = app.get('lifesplit-writeup');
  const screenshots = app.get('lifesplit-screenshots');
  const docubase = app.get('docubase-writeup');
  const demos = app.get('docubase-demos');
  assert.ok(lifesplit.hidden && screenshots.hidden && docubase.hidden && demos.hidden);
  app.route('#project/lifesplit');
  assert.equal(lifesplit.hidden, false);
  assert.equal(screenshots.hidden, false);
  assert.equal(app.get('project-detail-visual').hidden, true);
  app.route('#project/docubase');
  assert.equal(lifesplit.hidden, true);
  assert.equal(screenshots.hidden, true);
  assert.equal(docubase.hidden, false);
  assert.equal(demos.hidden, false);
  assert.equal(app.get('project-detail-visual').hidden, true);
  app.route('#project/day-271');
  assert.ok(docubase.hidden && demos.hidden);
});

test('changing category preserves card instances and native destinations', () => {
  const app = setup();
  const cards = app.cards().slice();
  app.key('ArrowLeft');
  app.key('ArrowRight');
  app.key('Enter');
  assert.deepEqual(app.cards(), cards);
  for (const card of cards) assert.match(card.href, /^#project\/[a-z0-9-]+$/);
});

test('pointer reset leaves no pressed or keyboard-focus state to keep the filter opaque', () => {
  const app = setup();
  app.drag(150, 270);
  app.control.emit('pointerdown');
  app.control.emit('pointerup');
  app.control.emit('click', { detail: 1 });
  assert.equal(app.control.dataset.selection, 'none');
  assert.equal(app.control.classes.has('is-pressed'), false);
  assert.equal(app.control.classes.has('is-pointer-input'), true);
  app.document.emit('keydown', { key: 'Tab' });
  assert.equal(app.control.classes.has('is-pointer-input'), false);
  app.drag(150, 270);
  app.key('Enter');
  assert.equal(app.control.classes.has('is-pointer-input'), false);
  assert.equal(app.control.dataset.selection, 'none');
});
