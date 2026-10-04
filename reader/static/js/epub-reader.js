import '/reader/static/vendor/foliate/view.js';

const status = document.querySelector('#status');
const root = document.querySelector('#epub-reader');

const comicUuid = root.dataset.comicUuid;
const filename = root.dataset.filename;

const bookUrl = `/reader/api/comic/${comicUuid}/file`;
const progressUrl = `/reader/api/comic/${comicUuid}/progress`;
const epubProgressUrl = `/reader/api/comic/${comicUuid}/epub-progress`;

async function getSavedLocation() {
  const response = await fetch(progressUrl);

  if (!response.ok) {
    throw new Error(`Progress fetch failed: ${response.status}`);
  }

  const progress = await response.json();
  return progress.epub_location || null;
}

async function saveLocation(cfi) {
  const response = await fetch(epubProgressUrl, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      epub_location: cfi,
    }),
  });

  if (!response.ok) {
    throw new Error(`Progress save failed: ${response.status}`);
  }
}

async function openBook() {
  try {
    const [response, savedLocation] = await Promise.all([
      fetch(bookUrl),
      getSavedLocation(),
    ]);

    if (!response.ok) {
      throw new Error(`EPUB fetch failed: ${response.status}`);
    }

    const blob = await response.blob();

    const file = new File(
      [blob],
      filename,
      { type: 'application/epub+zip' }
    );

    const view = document.createElement('foliate-view');
    root.append(view);

    await view.open(file);

    document.querySelector('#prev').addEventListener(
      'click',
      () => view.goLeft()
    );

    document.querySelector('#next').addEventListener(
      'click',
      () => view.goRight()
    );

    view.addEventListener('relocate', event => {
      const cfi = event.detail?.cfi;

      if (cfi) {
        saveLocation(cfi).catch(error => {
          console.error('Failed to save EPUB progress:', error);
        });
      }
    });

    await view.init({
      lastLocation: savedLocation,
      showTextStart: !savedLocation,
    });

    status.remove();
    globalThis.bookView = view;
  } catch (error) {
    console.error(error);
    status.textContent = `Reader error: ${error.message}`;
  }
}

openBook();