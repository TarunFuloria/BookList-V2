// Utility for client-side routing in MyDeepwork

export function parseRoute() {
  const hash = window.location.hash || '';
  let pathname = window.location.pathname || '/';

  // Support hash routing fallback e.g. #/crm or #/login or #crm
  if ((pathname === '/' || pathname === '') && hash) {
    const hashMatch = /^#\/?([a-zA-Z0-9_-]+)/.exec(hash);
    if (hashMatch && !hash.startsWith('#p.') && !hash.startsWith('#s.') && !hash.startsWith('#b.')) {
      pathname = '/' + hashMatch[1];
    }
  }

  // Detect public share links: /p/:sid or #p.:sid or #p.slug.sid
  const mPubPath = /^\/p\/([a-zA-Z0-9_-]+)$/i.exec(pathname);
  if (mPubPath) return { name: 'public', sid: mPubPath[1], pathname, search: window.location.search };
  const mPubHash = /^#p\.(?:([A-Za-z0-9_-]+)\.)?([a-zA-Z0-9_-]+)$/i.exec(hash);
  if (mPubHash) return { name: 'public', sid: mPubHash[2], pathname, search: window.location.search };

  // Detect private in-app share links: /s/:sid or #s.:sid
  const mSharePath = /^\/s\/([a-zA-Z0-9_-]+)$/i.exec(pathname);
  if (mSharePath) return { name: 'share', sid: mSharePath[1], pathname, search: window.location.search };
  const mShareHash = /^#s\.(?:([A-Za-z0-9_-]+)\.)?([a-zA-Z0-9_-]+)$/i.exec(hash);
  if (mShareHash) return { name: 'share', sid: mShareHash[2], pathname, search: window.location.search };

  // Detect shared bookmark pages: /b/:sid or #b.:sid
  const mBmPath = /^\/b\/([a-zA-Z0-9_-]+)$/i.exec(pathname);
  if (mBmPath) return { name: 'bookmarkShare', sid: mBmPath[1], pathname, search: window.location.search };
  const mBmHash = /^#b\.([a-zA-Z0-9_-]+)$/i.exec(hash);
  if (mBmHash) return { name: 'bookmarkShare', sid: mBmHash[1], pathname, search: window.location.search };

  const clean = (pathname.replace(/\/+$/, '') || '/').toLowerCase();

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
