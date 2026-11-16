import { getProgress, listProgress, saveProgress as saveLocalProgress } from './reading-progress.js';

/**
 * Issued web browser - htmx events, toasts, and view controls
 */
(() => {
  // --- View toggle (grid / table) ---

  const comicsSection =
    document.getElementById('comics-section') ||
    document.getElementById('library-section');
  const gridBtn = document.getElementById('view-grid-btn');
  const tableBtn = document.getElementById('view-table-btn');

  if (comicsSection && gridBtn && tableBtn) {
    const isSearch = comicsSection.dataset.isSearch === 'true';
    const STORAGE_KEY = 'comics-view';

    const applyView = (view) => {
      const gridLists = comicsSection.querySelectorAll('.comics-grid-list');
      const tableLists = comicsSection.querySelectorAll('.comics-table-list');
      if (view === 'table') {
        gridLists.forEach(el => el.classList.add('hidden'));
        tableLists.forEach(el => el.classList.remove('hidden'));
        tableBtn.classList.add('bg-violet-100', 'text-violet-700');
        gridBtn.classList.remove('bg-violet-100', 'text-violet-700');
      } else {
        tableLists.forEach(el => el.classList.add('hidden'));
        gridLists.forEach(el => el.classList.remove('hidden'));
        gridBtn.classList.add('bg-violet-100', 'text-violet-700');
        tableBtn.classList.remove('bg-violet-100', 'text-violet-700');
      }
    };

    const savedView = localStorage.getItem(STORAGE_KEY);
    applyView(savedView || 'grid');

    gridBtn.addEventListener('click', () => {
      localStorage.setItem(STORAGE_KEY, 'grid');
      applyView('grid');
    });
    tableBtn.addEventListener('click', () => {
      localStorage.setItem(STORAGE_KEY, 'table');
      applyView('table');
    });
  }



  // --- Manual library scan ---

  const scanBtn = document.getElementById('scan-library-btn');
  const scanToast = (icon, title, text, timer = 3000) =>
    Swal.fire({ icon, title, text, toast: true, position: 'top-end', showConfirmButton: false, timer, timerProgressBar: true });

  if (scanBtn) {
    scanBtn.addEventListener('click', async () => {
      if (scanBtn.dataset.loading === 'true') return;

      scanBtn.dataset.loading = 'true';
      scanBtn.disabled = true;
      scanBtn.classList.add('animate-pulse');

      try {
        const res = await fetch('/reader/api/library/scan', { method: 'POST' });
        if (!res.ok) {
          let detail = 'Please try again.';
          try {
            const payload = await res.json();
            if (payload?.detail && typeof payload.detail === 'string') {
              detail = payload.detail;
            }
          } catch { /* ignore JSON parse errors */ }
          throw new Error(detail);
        }

        const payload = await res.json();
        const stats = payload?.stats || {};
        scanToast(
          'success',
          'Scan completed',
          `Added ${stats.added || 0}, updated ${stats.updated || 0}, deleted ${stats.deleted || 0}.`,
          2200,
        );

        setTimeout(() => {
          window.location.reload();
        }, 500);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Please try again.';
        scanToast('error', 'Scan failed', message, 4500);
      } finally {
        scanBtn.dataset.loading = 'false';
        scanBtn.disabled = false;
        scanBtn.classList.remove('animate-pulse');
      }
    });
  }



  // --- Browser-local Continue Reading ---
  const shelf = document.getElementById('local-continue-reading');
  const shelfItems = document.getElementById('local-continue-reading-items');
  const shelfCount = document.getElementById('continue-reading-count');

  const renderReadingShelf = async () => {
    if (!shelf || !shelfItems || !shelfCount) return;

    const candidates = listProgress()
      .filter(record =>
        !record.completed &&
        !record.hiddenFromContinue &&
        Number(record.lastReadAt) > 0
      )
      .slice(0, 50);

    if (!candidates.length) {
      shelf.classList.add('hidden');
      shelfItems.replaceChildren();
      return;
    }

    try {
      const params = new URLSearchParams({
        uuids: candidates.map(record => record.uuid).join(',')
      });
      const response = await fetch(
        `/reader/api/reading-shelf?${params}`,
        { credentials: 'same-origin' }
      );
      if (!response.ok) throw new Error('Shelf lookup failed');

      const catalog = new Map(
        (await response.json()).map(comic => [comic.uuid, comic])
      );
      const visible = candidates
        .filter(record => catalog.has(record.uuid))
        .slice(0, 12);

      const fragment = document.createDocumentFragment();

      visible.forEach(record => {
        const comic = catalog.get(record.uuid);
        const li = document.createElement('li');
        li.className = 'continue-reading-item group relative shrink-0 snap-start';

        const wrapper = document.createElement('div');
        wrapper.className = 'block w-[110px] sm:w-[130px] relative';

        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'absolute right-1 top-1 z-30 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white hover:bg-red-600';
        remove.textContent = '×';
        remove.title = 'Remove from Continue Reading';
        remove.setAttribute('aria-label', remove.title);
        remove.addEventListener('click', () => {
          try {
            saveLocalProgress(
              record.uuid,
              comic.page_count || Number.MAX_SAFE_INTEGER,
              { hiddenFromContinue: true },
              { touchReading: false }
            );
            renderReadingShelf();
          } catch (_) {
            scanToast('error', 'Could not remove comic', 'Check browser storage.');
          }
        });

        const link = document.createElement('a');
        link.href = comic.target_url;
        link.className = 'block w-full overflow-hidden rounded-2xl bg-white shadow-lg transition hover:-translate-y-1';

        const cover = document.createElement('div');
        cover.className = 'relative';

        const image = document.createElement('img');
        image.src = comic.cover_url;
        image.alt = '';
        image.loading = 'lazy';
        image.className = 'aspect-[2/3] w-full object-cover';

        const page = document.createElement('div');
        page.className = 'absolute bottom-2 left-2 right-2 rounded-full bg-violet-600 px-2 py-1 text-center text-xs font-semibold text-white';
        page.textContent = `Page ${record.currentPage}`;

        cover.append(image, page);

        const caption = document.createElement('div');
        caption.className = 'bg-white p-2 text-center';

        const title = document.createElement('span');
        title.className = 'line-clamp-2 block text-xs font-medium text-gray-800';
        title.textContent = comic.title +
          (comic.issue_number != null ? ` #${comic.issue_number}` : '');

        caption.append(title);
        link.append(cover, caption);
        wrapper.append(remove, link);
        li.append(wrapper);
        fragment.append(li);
      });

      shelfItems.replaceChildren(fragment);
      shelfCount.textContent = String(visible.length);
      shelf.classList.toggle('hidden', visible.length === 0);
      if (window.lucide) window.lucide.createIcons();
    } catch (_) {
      shelf.classList.add('hidden');
      scanToast('error', 'Continue Reading unavailable', 'Could not load the shelf.');
    }
  };

  renderReadingShelf();
  // --- Browser-local Continue Series ---
  const seriesData = document.getElementById('series-comics-data');
  const seriesControl = document.getElementById('local-series-continue');

  const renderSeriesContinue = () => {
    if (!seriesData || !seriesControl) return;

    let comics;
    try {
      comics = JSON.parse(seriesData.textContent);
    } catch (_) {
      console.warn('Unable to read series catalog.');
      return;
    }

    if (!Array.isArray(comics) || !comics.length) {
      seriesControl.replaceChildren();
      return;
    }

    const pending = comics.map(comic => ({
      comic,
      progress: getProgress(comic.uuid, comic.page_count)
    })).filter(entry => !entry.progress.completed);

    seriesControl.replaceChildren();

    if (!pending.length) {
      const allRead = document.createElement('span');
      allRead.className = 'inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700';
      allRead.textContent = '✓ All read';
      allRead.setAttribute('aria-label', 'All comics in this series are completed');
      seriesControl.append(allRead);
      return;
    }

    const started = pending.filter(entry =>
      Number(entry.progress.lastReadAt) > 0 &&
      Number(entry.progress.currentPage) > 1
    );

    const selected = started.length
      ? started.reduce((latest, entry) =>
          entry.progress.lastReadAt > latest.progress.lastReadAt
            ? entry : latest
        )
      : pending[0];

    const link = document.createElement('a');
    link.className = 'inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 active:scale-[0.98] touch-manipulation';
    link.href = selected.comic.target_url;
    link.textContent = '▶ Continue series';
    link.title = (started.length ? 'Resume ' : 'Start ') +
      selected.comic.filename;
    seriesControl.append(link);
  };

  renderSeriesContinue();
  // --- Browser-local completion ---
  const applyCompletedState = (btn, completed) => {
    btn.dataset.isCompleted = String(completed);
    btn.title = completed ? 'Mark as not completed' : 'Mark as completed';
    btn.setAttribute('aria-label', btn.title);

    const grid = btn.classList.contains('comic-completed-toggle-grid');
    const base = grid
      ? 'comic-completed-toggle comic-completed-toggle-grid absolute left-2 top-2 z-20 flex h-7 w-7 items-center justify-center rounded-full shadow-md transition '
      : 'comic-completed-toggle comic-completed-toggle-table mx-auto inline-flex h-7 w-7 items-center justify-center rounded-full transition ';

    btn.className = base + (grid
      ? completed
        ? 'bg-violet-600 text-white opacity-100'
        : 'bg-gray-100 text-gray-400 opacity-0 group-hover:opacity-100 hover:bg-violet-100 hover:text-violet-700'
      : completed
        ? 'bg-violet-600 text-white'
        : 'bg-gray-100 text-gray-400 hover:bg-violet-100 hover:text-violet-700');
  };

  const refreshCompletion = () => {
    document.querySelectorAll('.comic-completed-toggle').forEach((btn) => {
      const uuid = btn.dataset.comicUuid;
      if (!uuid) return;

      const pageCount = Number(btn.dataset.pageCount) || Number.MAX_SAFE_INTEGER;
      applyCompletedState(btn, getProgress(uuid, pageCount).completed);
    });

    if (window.lucide) window.lucide.createIcons();
    renderSeriesContinue();
    renderReadingShelf();
  };

  document.addEventListener('click', (evt) => {
    const btn = evt.target.closest('.comic-completed-toggle');
    if (!btn) return;

    evt.preventDefault();
    evt.stopPropagation();

    const uuid = btn.dataset.comicUuid;
    if (!uuid) return;

    const pageCount = Number(btn.dataset.pageCount) || Number.MAX_SAFE_INTEGER;

    try {
      const previous = getProgress(uuid, pageCount);
      saveLocalProgress(uuid, pageCount, {
        completed: !previous.completed,
      }, { touchReading: false });
      refreshCompletion();
    } catch (_) {
      scanToast('error', 'Could not save completion', 'Check browser storage.');
    }
  });

  document.addEventListener('click', (evt) => {
    const button = evt.target.closest('.complete-all-btn');
    if (!button) return;

    evt.preventDefault();

    const section = button.closest('#comics-section');
    if (!section) return;

    const comics = new Map();
    section.querySelectorAll('.comic-completed-toggle').forEach((toggle) => {
      const uuid = toggle.dataset.comicUuid;
      if (!uuid) return;
      comics.set(uuid, Number(toggle.dataset.pageCount) || Number.MAX_SAFE_INTEGER);
    });

    try {
      comics.forEach((pageCount, uuid) => {
        saveLocalProgress(uuid, pageCount, {
          completed: true,
        }, { touchReading: false });
      });

      refreshCompletion();
      scanToast('success', 'Comics marked completed in this browser');
    } catch (_) {
      refreshCompletion();
      scanToast('error', 'Some changes could not be saved', 'Check browser storage.');
    }
  });
  refreshCompletion();

  document.addEventListener('htmx:afterSwap', refreshCompletion);
})();
