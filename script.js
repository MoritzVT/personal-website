// Placeholder colors sampled from the supplied reference image.
const palette = { red: '#d05547', blue: '#5b7ebc', orange: '#dda750', green: '#bbd9ad' };
const projects = [
  { id: 'the-grandest-tour', title: 'The Grandest Tour', subtitle: 'A Feature Film', image: 'assets/the-grandest-tour.webp', color: palette.orange, tag: 'film' },
  { id: 'bag', title: 'Bag', subtitle: 'Fun Summit Tracker', image: 'assets/bag-glacier.webp', imagePosition: 'center bottom', color: palette.red, tag: 'swe' },
  { id: 'docubase', title: 'Docubase', subtitle: 'Documentary Footage Organizer', image: 'assets/docubase-updated.webp', color: palette.blue, tag: 'swe' },
  { id: 'day-271', title: 'Day 271', subtitle: 'A Short Film', image: 'assets/day-271.webp', color: palette.green, tag: 'film' },
  { id: 'lifesplit', title: 'LifeSplit', subtitle: 'Real Life Speedrunning', image: 'assets/lifesplit.webp', color: palette.blue, tag: 'swe' },
  { id: 'limbo', title: 'Limbo', subtitle: '60 Second Sci-Fi', image: 'assets/limbo.webp', color: palette.green, tag: 'film' },
  { id: 'last-cast', title: 'Last Cast', subtitle: '48 Hour Film Challenge', image: 'assets/last-cast.webp', color: palette.orange, tag: 'film' },
  { id: 'coma', title: 'Frames', subtitle: 'Contemporary Media Analysis', image: 'assets/frames.webp', color: palette.red, tag: 'film' },
  { id: 'a-couple-of-circles', title: 'A Couple of Circles', image: 'assets/a-couple-of-circles.webp', color: palette.red, tag: 'film', small: true },
  { id: 'for-annet', title: 'For Annet', subtitle: 'Letter to my Sister', image: 'assets/for-annet.webp', color: palette.orange, tag: 'film', small: true },
  { id: 'fall-line', title: 'Fall Line', subtitle: 'Dubhacks 2026', image: 'assets/fall-line.webp', imageFit: 'contain', imagePosition: 'center', color: '#c8d5d3', tag: 'swe', small: true },
];

const projectVideos = {
  'a-couple-of-circles': { drive: '1AaTyctCF-ii8BYfoIaqU-HZ0_eaVu2tn' },
  'for-annet': { drive: '1HP0fHuwbuqOHi8UyqejfX7eGMIV0Bfbp' },
  limbo: { drive: '1PDd5GRVvHe239-Fty205eln1i-CBMoUt' },
  'last-cast': { drive: '1qyNoAYjLBuBls7cf9bdZqMC2XlZe0cc_' },
  coma: { playlist: 'PLgDj-EG5wYmFxryv7Q5VcClLobuHq0nTI' },
  'the-grandest-tour': { drive: '1puw7uMQ7t89dCl2i-EWqKXgHd6M1BTrc' },
  lifesplit: { drive: '17qwU3MjS98S7XmNbDnAPidzdu7-bwpUl' },
  'day-271': { drive: '1Gqge86ONdrifHXzYtZLmXGjcg4UwOG4f' },
  'fall-line': { youtube: 'lzihK3c_Pro' },
};

const list = document.getElementById('project-list');
const navigation = document.getElementById('navigation');
const menu = document.querySelector('.menu-toggle');
const mobileLayout = window.matchMedia('(max-width: 767px)');
const headings = { projects: 'Selected projects', extra: 'Extra', cv: 'CV', about: 'About' };
const bagWriteup = document.getElementById('bag-writeup');
const lifeSplitWriteup = document.getElementById('lifesplit-writeup');
const lifeSplitScreenshots = document.getElementById('lifesplit-screenshots');
const docubaseWriteup = document.getElementById('docubase-writeup');
const docubaseDemos = document.getElementById('docubase-demos');
const videoContainer = document.getElementById('project-video');
let activeProject;
let previewedCard;
const filmDetails = ['the-grandest-tour', 'day-271'].map(id => ({
  id,
  stills: document.getElementById(`${id}-stills`),
  writeup: document.getElementById(`${id}-writeup`),
}));

function closeMenu() {
  navigation.classList.remove('is-open');
  menu.setAttribute('aria-expanded', 'false');
  menu.setAttribute('aria-label', 'Open menu');
  document.body.classList.remove('menu-open');
}

function renderProjectVideo(project, video) {
  // Remove the previous iframe so its audio stops on navigation.
  videoContainer.replaceChildren();
  videoContainer.hidden = !video;
  if (!video) return;

  if (video.drive && mobileLayout.matches) {
    const playLink = document.createElement('a');
    playLink.className = 'project-video-mobile-play';
    playLink.href = `https://drive.google.com/file/d/${video.drive}/view`;
    playLink.setAttribute('aria-label', `Play ${project.title} in Google Drive`);
    if (project.image) playLink.style.setProperty('--video-poster', `url("${project.image}")`);
    playLink.textContent = 'Play video';
    videoContainer.append(playLink);
    return;
  }

  const frame = document.createElement('iframe');
  frame.title = video.playlist ? `${project.title} video playlist` : `${project.title} video`;
  frame.loading = 'lazy';
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.allow = 'fullscreen; encrypted-media; picture-in-picture';
  frame.setAttribute('allowfullscreen', '');
  if (video.drive) {
    frame.src = `https://drive.google.com/file/d/${video.drive}/preview`;
    videoContainer.append(frame);
  } else if (video.youtube) {
    frame.src = `https://www.youtube-nocookie.com/embed/${video.youtube}`;
    videoContainer.append(frame);
  } else {
    frame.src = `https://www.youtube-nocookie.com/embed/videoseries?list=${video.playlist}`;
    const link = document.createElement('a');
    link.href = `https://www.youtube.com/playlist?list=${video.playlist}`;
    link.textContent = 'Watch playlist on YouTube';
    videoContainer.append(frame, link);
  }
}

function clearCardPreview() {
  previewedCard?.classList.remove('is-previewed');
  previewedCard = undefined;
}

function renderPage() {
  clearCardPreview();
  // Keep previously shared small-projects links working after the rename.
  const hash = location.hash.slice(1) || 'projects';
  const requested = hash === 'small-projects' ? 'extra' : hash;
  const selected = requested.startsWith('project/')
    ? projects.find(project => project.id === requested.slice('project/'.length))
    : undefined;
  activeProject = selected;
  const page = selected ? 'project' : Object.hasOwn(headings, requested) ? requested : 'projects';
  const parentPage = selected ? (selected.small ? 'extra' : 'projects') : page;
  const showProjects = page === 'projects' || page === 'extra';
  list.hidden = !showProjects;
  document.getElementById('projects-status').hidden = page !== 'projects';
  document.getElementById('project-list-title').textContent = headings[page] || '';
  document.getElementById('project-list-title').hidden = !showProjects;
  document.getElementById('cv').hidden = page !== 'cv';
  document.getElementById('about').hidden = page !== 'about';
  const detail = document.getElementById('project-detail');
  const hasFilmWriteup = filmDetails.some(film => film.id === selected?.id);
  const hasBagWriteup = selected?.id === 'bag';
  const isDocubase = selected?.id === 'docubase';
  const isLifeSplit = selected?.id === 'lifesplit';
  document.getElementById('project-status').hidden = !(hasBagWriteup || isDocubase || isLifeSplit);
  const video = selected && projectVideos[selected.id];
  bagWriteup.hidden = !hasBagWriteup;
  lifeSplitWriteup.hidden = lifeSplitScreenshots.hidden = !isLifeSplit;
  docubaseWriteup.hidden = docubaseDemos.hidden = !isDocubase;
  detail.hidden = !selected;
  detail.classList.toggle('has-film-writeup', hasFilmWriteup);
  for (const film of filmDetails) {
    film.stills.hidden = film.writeup.hidden = film.id !== selected?.id;
  }
  if (selected) {
    document.getElementById('project-title').textContent = selected.title;
    const subtitle = document.getElementById('project-subtitle');
    subtitle.textContent = selected.subtitle || '';
    subtitle.hidden = !selected.subtitle;
    const visual = document.getElementById('project-detail-visual');
    visual.hidden = hasFilmWriteup || hasBagWriteup || isDocubase || Boolean(video);
    visual.style.backgroundColor = selected.color;
    const back = document.getElementById('project-back');
    back.href = `#${parentPage}`;
    back.textContent = selected.small ? 'Back to Extra' : 'Back to Projects';
  }
  renderProjectVideo(selected, video);
  if (showProjects) {
    list.replaceChildren();
    const visible = projects.filter(project => page === 'extra' ? project.small : !project.small);
    visible.forEach(project => {
      const card = document.createElement('a');
      card.className = 'project';
      if (!project.image) card.classList.add('project-text-only');
      card.href = `#project/${project.id}`;
      card.dataset.tag = project.tag;
      const visual = document.createElement('span');
      visual.className = 'project-visual';
      visual.style.backgroundColor = project.color;
      if (project.image) visual.style.setProperty('--project-image', `url("${project.image}")`);
      if (project.imagePosition) visual.style.backgroundPosition = project.imagePosition;
      if (project.imageFit) visual.style.setProperty('--project-image-fit', project.imageFit);
      visual.setAttribute('aria-hidden', 'true');
      const caption = document.createElement('div');
      caption.className = 'project-caption';
      const title = document.createElement('h2');
      title.textContent = project.title;
      caption.append(title);
      if (project.subtitle) {
        const subtitle = document.createElement('p');
        subtitle.textContent = project.subtitle;
        caption.append(subtitle);
      }
      card.append(visual, caption);
      card.addEventListener('click', event => {
        if (!mobileLayout.matches || event.detail === 0 || event.metaKey ||
            event.ctrlKey || event.shiftKey || event.altKey || previewedCard === card) return;
        event.preventDefault();
        clearCardPreview();
        card.classList.add('is-previewed');
        previewedCard = card;
      });
      list.append(card);
    });
  }
  navigation.querySelectorAll('a').forEach(link => {
    if (link.hash === `#${parentPage}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  projectFilter.sync(showProjects && !mobileLayout.matches);
  document.title = `Moritz van Tilburg | ${selected ? selected.title : page === 'projects' ? 'Projects' : headings[page]}`;
  closeMenu();
  window.scrollTo(0, 0);
}

menu.addEventListener('click', () => {
  const isOpen = menu.getAttribute('aria-expanded') !== 'true';
  menu.setAttribute('aria-expanded', String(isOpen));
  menu.setAttribute('aria-label', isOpen ? 'Close menu' : 'Open menu');
  navigation.classList.toggle('is-open', isOpen);
  document.body.classList.toggle('menu-open', isOpen);
});
navigation.addEventListener('click', event => {
  if (event.target.closest('a')) closeMenu();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menu.focus();
  }
});
mobileLayout.addEventListener('change', () => {
  closeMenu();
  clearCardPreview();
  projectFilter.sync(!list.hidden && !mobileLayout.matches);
  const video = activeProject && projectVideos[activeProject.id];
  if (video?.drive) renderProjectVideo(activeProject, video);
});
window.addEventListener('hashchange', () => {
  renderPage();
  document.getElementById('content').focus({ preventScroll: true });
});
renderPage();
