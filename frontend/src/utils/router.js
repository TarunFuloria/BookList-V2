// Utility for client-side routing in MyDeepwork

export function slugifyListName(name) {
  return String(name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getListSlug(list, lists = []) {
  if (!list) return '';
  const base = slugifyListName(list.name);
  if (!base) return list.id || '';
  if (Array.isArray(lists) && lists.length > 1) {
    const firstMatch = lists.find(l => slugifyListName(l?.name) === base);
    if (firstMatch && firstMatch.id !== list.id) {
      return `${base}-${list.id}`;
    }
  }
  return base;
}

export function getListPath(list, lists = []) {
  const slug = getListSlug(list, lists);
  return slug ? `/lists/${encodeURIComponent(slug)}` : '/lists';
}

export function getShareListPath(listName, sid) {
  if (!sid) return '';
  const slug = slugifyListName(listName);
  return slug ? `/s/${slug}/${sid}` : `/s/${sid}`;
}

export function findListBySlug(lists, slug) {
  if (!Array.isArray(lists) || !slug) return null;
  let decoded = slug;
  try { decoded = decodeURIComponent(slug); } catch {}
  const target = decoded.trim().toLowerCase();
  if (!target) return null;

  const exactSlug = lists.find(l => getListSlug(l, lists).toLowerCase() === target);
  if (exactSlug) return exactSlug;

  const byId = lists.find(l => String(l.id || '').toLowerCase() === target);
  if (byId) return byId;

  return lists.find(l => slugifyListName(l?.name) === target) || null;
}

export function parseRoute() {
  const hash = window.location.hash || '';
  let pathname = window.location.pathname || '/';

  // Support hash routing fallback e.g. #/crm or #/login or #crm or #/lists/ideas
  if ((pathname === '/' || pathname === '') && hash) {
    const hashMatch = /^#\/?([a-zA-Z0-9_/-]+)/.exec(hash);
    if (hashMatch && !hash.startsWith('#p.') && !hash.startsWith('#s.') && !hash.startsWith('#b.')) {
      pathname = '/' + hashMatch[1].replace(/^\/+/, '');
    }
  }

  // Detect public share links: /p/:sid or #p.:sid or #p.slug.sid
  const mPubPath = /^\/p\/([a-zA-Z0-9_-]+)$/i.exec(pathname);
  if (mPubPath) return { name: 'public', sid: mPubPath[1], pathname, search: window.location.search };
  const mPubHash = /^#p\.(?:([A-Za-z0-9_-]+)\.)?([a-zA-Z0-9_-]+)$/i.exec(hash);
  if (mPubHash) return { name: 'public', sid: mPubHash[2], pathname, search: window.location.search };

  const trimmedPath = pathname.replace(/\/+$/, '') || '/';

  // Detect private in-app share links: /s/:sid, /s/:slug/:sid, or #s.:sid
  const mSharePath = /^\/s\/(?:[a-zA-Z0-9_-]+\/)?([a-zA-Z0-9_-]+)$/i.exec(trimmedPath);
  if (mSharePath) return { name: 'share', sid: mSharePath[1], pathname: trimmedPath, search: window.location.search };
  const mShareHash = /^#s\.(?:([A-Za-z0-9_-]+)\.)?([a-zA-Z0-9_-]+)$/i.exec(hash);
  if (mShareHash) return { name: 'share', sid: mShareHash[2], pathname, search: window.location.search };

  // Detect shared bookmark pages: /b/:sid or #b.:sid
  const mBmPath = /^\/b\/([a-zA-Z0-9_-]+)$/i.exec(pathname);
  if (mBmPath) return { name: 'bookmarkShare', sid: mBmPath[1], pathname, search: window.location.search };
  const mBmHash = /^#b\.([a-zA-Z0-9_-]+)$/i.exec(hash);
  if (mBmHash) return { name: 'bookmarkShare', sid: mBmHash[1], pathname, search: window.location.search };

  const mListPath = /^\/lists\/([^/]+)$/i.exec(trimmedPath);
  if (mListPath) {
    let listSlug = mListPath[1];
    try { listSlug = decodeURIComponent(listSlug); } catch {}
    return { name: 'lists', listSlug, pathname: trimmedPath, search: window.location.search };
  }

  const clean = trimmedPath.toLowerCase();

  if (clean === '/' || clean === '') {
    return { name: 'root', pathname: '/', search: window.location.search };
  }
  if (clean === '/login') {
    return { name: 'login', pathname: '/login', search: window.location.search };
  }
  if (clean === '/crm') {
    return { name: 'crm', pathname: '/crm', search: window.location.search };
  }
  if (clean === '/bookmarks') {
    return { name: 'bookmarks', pathname: '/bookmarks', search: window.location.search };
  }
  if (clean === '/journal') {
    return { name: 'journal', pathname: '/journal', search: window.location.search };
  }
  if (clean === '/habits') {
    return { name: 'habits', pathname: '/habits', search: window.location.search };
  }
  if (clean === '/lists') {
    return { name: 'lists', pathname: '/lists', search: window.location.search };
  }
  if (clean === '/notes') {
    return { name: 'notes', pathname: '/notes', search: window.location.search };
  }
  if (clean === '/admin') {
    return { name: 'admin', pathname: '/admin', search: window.location.search };
  }

  return { name: 'unknown', pathname: clean, search: window.location.search };
}

export function navigate(to, { replace = false, state } = {}) {
  if (to.startsWith('http://') || to.startsWith('https://')) {
    if (replace) {
      window.location.replace(to);
    } else {
      window.location.href = to;
    }
    return;
  }

  const current = window.location.pathname + window.location.search + window.location.hash;
  // Preserve existing history.state unless a new state is provided.
  // Critical for mobile master-detail: modalView must survive replace navigations.
  const nextState = state !== undefined ? state : (window.history.state || null);

  // Same URL: still push/replace when we need to attach mobile modalView state
  if (current === to) {
    if (state !== undefined) {
      if (replace) {
        window.history.replaceState(nextState, '', to);
      } else {
        window.history.pushState(nextState, '', to);
      }
      window.dispatchEvent(new PopStateEvent('popstate', { state: nextState }));
    }
    return;
  }

  if (replace) {
    window.history.replaceState(nextState, '', to);
  } else {
    window.history.pushState(nextState, '', to);
  }

  // Use PopStateEvent so listeners receive e.state (plain Event has no state).
  window.dispatchEvent(new PopStateEvent('popstate', { state: nextState }));
}
