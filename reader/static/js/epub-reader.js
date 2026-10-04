import '/reader/static/vendor/foliate/view.js';

const status = document.querySelector('#status');
const root = document.querySelector('#epub-reader');

const comicUuid = root.dataset.comicUuid;
const filename = root.dataset.filename;

const bookUrl = `/reader/api/comic/${comicUuid}/file`;
const bookmarkKey = `issued:epub:v1:${comicUuid}`;

async function openBook() {
  try {
    const response = await fetch(bookUrl);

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
        localStorage.setItem(bookmarkKey, cfi);
      }
    });

    const savedLocation = localStorage.getItem(bookmarkKey);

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
