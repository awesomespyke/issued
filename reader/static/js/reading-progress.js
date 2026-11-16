/**
 * Browser-local comic reading progress.
 * Comic metadata remains server-owned; reading activity does not.
 */
const PREFIX = 'spykespace:progress:v2:';
const LEGACY_PREFIX = 'spykespace:progress:v1:';

const validPage = (value, pageCount) => {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 &&
    page <= pageCount ? page : 1;
};

export function getProgress(uuid, pageCount = 1) {
  const total = Math.max(1, Number(pageCount) || Number.MAX_SAFE_INTEGER);

  try {
    const saved = localStorage.getItem(PREFIX + uuid);

    if (saved !== null) {
      const record = JSON.parse(saved);

      return {
        currentPage: validPage(record.currentPage, total),
        completed: record.completed === true,
        hiddenFromContinue: record.hiddenFromContinue === true,
        lastReadAt: Number(record.lastReadAt) || 0,
      };
    }

    const legacy = localStorage.getItem(LEGACY_PREFIX + uuid);

    if (legacy !== null) {
      return {
        currentPage: validPage(legacy, total),
        completed: false,
        hiddenFromContinue: false,
        lastReadAt: 0,
      };
    }
  } catch (error) {
    console.warn('Unable to read local progress:', error);
  }

  return {
    currentPage: 1,
    completed: false,
    hiddenFromContinue: false,
    lastReadAt: 0,
  };
}

export function saveProgress(uuid, pageCount, changes = {}, { touchReading = true } = {}) {
  const previous = getProgress(uuid, pageCount);
  const currentPage = validPage(
    changes.currentPage ?? previous.currentPage,
    Math.max(1, Number(pageCount) || Number.MAX_SAFE_INTEGER)
  );

  const record = {
    currentPage,
    completed: changes.completed ?? previous.completed,
    hiddenFromContinue: changes.hiddenFromContinue ?? previous.hiddenFromContinue ?? false,
    lastReadAt: touchReading ? Date.now() : previous.lastReadAt,
  };

  localStorage.setItem(PREFIX + uuid, JSON.stringify(record));
  localStorage.removeItem(LEGACY_PREFIX + uuid);
  return record;
}

export function clearProgress(uuid) {
  localStorage.removeItem(PREFIX + uuid);
  localStorage.removeItem(LEGACY_PREFIX + uuid);
}

export function listProgress() {
  const records = [];

  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith(PREFIX)) continue;

    try {
      const record = JSON.parse(localStorage.getItem(key));

      if (record && typeof record === 'object') {
        records.push({
          uuid: key.slice(PREFIX.length),
          ...record,
        });
      }
    } catch (_) {
      // Ignore invalid local records.
    }
  }

  return records.sort(
    (a, b) => (Number(b.lastReadAt) || 0) -
      (Number(a.lastReadAt) || 0)
  );
}
