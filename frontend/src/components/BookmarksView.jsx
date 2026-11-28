import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import Sortable from 'sortablejs';
import { useApp } from '../context/AppContext';
import { BM_COLORS, FAV_TINTS, linkKind, hostOf, autoTitle, normUrl, parseLinks } from '../utils/bookmarks';
import { BookmarkEditModal } from './BookmarkEditModal';
import { BookmarkShareModal } from './BookmarkShareModal';
import {
  SearchIcon, PlusIcon, MoreIcon, GripIcon, UsersIcon,
  ChevronDownIcon, ChevronRightIcon, PencilIcon, CopyIcon, TrashIcon,
  ExternalLinkIcon, SortAZIcon, MoveIcon, XIcon, BackIcon, ShareIcon
} from './Icons';

export const BookmarksView = () => {
  const {
    session,
    bookmarks,
    bookmarksStatus,
    setBookmarks,
    saveBookmarks,
    createBookmarkPage,
    updateBookmarkPage,
    deleteBookmarkPage,
    createBookmarkWidget,
    updateBookmarkWidget,
    deleteBookmarkWidget,
    addBookmarkLinks,
    moveBookmarkWidget,
    setUi,
    showToast,
    showUndoToast
  } = useApp();

  // Search & Navigation
  const [searchQuery, setSearchQuery] = useState('');
  const [inlineAddingWidgetId, setInlineAddingWidgetId] = useState(null);
  const [inlineLinksText, setInlineLinksText] = useState('');

  // Modals & Popovers
  const [editModal, setEditModal] = useState({ open: false, widgetId: null, focus: null });
  const [shareModal, setShareModal] = useState(false);
  const [pageMenuOpen, setPageMenuOpen] = useState(false);
  const [widgetMenu, setWidgetMenu] = useState(null); // { widgetId, x, y }

  const gridRef = useRef(null);
  const linksSortablesRef = useRef([]);
  const titleInputRef = useRef(null);
  const pageMenuBtnRef = useRef(null);

  const pages = bookmarks?.pages || [];
  const activePageId = bookmarks?.active;
  const sharedMap = bookmarks?.shared || {};

  // Resolve current active page (live or from shared)
  const activePage = useMemo(() => {
    let p = pages.find(x => x.id === activePageId);
    if (!p && pages.length > 0) p = pages[0];
    if (p && p.ref && sharedMap[p.ref]) {
      return {
        ...p,
        name: sharedMap[p.ref].name || p.name,
        widgets: sharedMap[p.ref].widgets || []
      };
    }
    return p || { id: 'temp', name: 'Start page', widgets: [] };
  }, [pages, activePageId, sharedMap]);

  const sharedInfo = activePage?.ref ? sharedMap[activePage.ref] : null;
  const myId = session?.id || session?._id;
  const isOwner = !sharedInfo || sharedInfo.ownerId === myId || sharedInfo.ownerUsername === session?.username;
  const canEdit = !sharedInfo || sharedInfo.link === 'edit' || isOwner || sharedInfo.members?.[session?.username]?.role === 'edit';

  // SortableJS for widget grid
  useEffect(() => {
    if (!gridRef.current || !activePage?.id || !canEdit) return;
    const sortable = Sortable.create(gridRef.current, {
      animation: 150,
      handle: '.bw-grip',
      draggable: '.bw',
      ghostClass: 'sortable-ghost',
      chosenClass: 'sortable-chosen',
      dragClass: 'sortable-drag',
      onEnd: (evt) => {
        const { oldIndex, newIndex, from } = evt;
        if (oldIndex === newIndex) return;
        const ids = Array.from(from.children).map(c => c.dataset.id).filter(Boolean);
        const item = evt.item;
        const targetNode = from.children[oldIndex > newIndex ? oldIndex + 1 : oldIndex];
        from.insertBefore(item, targetNode || null);

        saveBookmarks(prev => ({
          ...prev,
          pages: prev.pages.map(p => {
            if (p.id !== activePage.id) return p;
            const wMap = new Map((p.widgets || []).map(w => [w.id, w]));
            const nextWidgets = ids.map(id => wMap.get(id)).filter(Boolean);
            return { ...p, widgets: nextWidgets };
          })
        }));
      }
    });

    return () => {
      sortable.destroy();
    };
  }, [activePage?.id, activePage?.widgets, canEdit, saveBookmarks]);

  // SortableJS for links inside/between widgets
  useEffect(() => {
    if (!canEdit || !activePage?.id) return;
    linksSortablesRef.current.forEach(s => {
      try { s.destroy(); } catch {}
    });
    linksSortablesRef.current = [];

    const boxes = document.querySelectorAll('.bw-links');
    boxes.forEach(box => {
      const s = Sortable.create(box, {
        animation: 160,
        group: 'bm-links',
        filter: '.bl-x',
        preventOnFilter: false,
        ghostClass: 'sortable-ghost',
        chosenClass: 'sortable-chosen',
        dragClass: 'sortable-drag',
        onEnd: () => {
          const allLinks = {};
          (activePage.widgets || []).forEach(w => {
            (w.links || []).forEach(l => { allLinks[l.id] = l; });
          });

          const currentBoxes = document.querySelectorAll('.bw-links');
          saveBookmarks(prev => ({
            ...prev,
            pages: prev.pages.map(p => {
              if (p.id !== activePage.id) return p;
              return {
                ...p,
                widgets: (p.widgets || []).map(w => {
                  const targetBox = Array.from(currentBoxes).find(b => b.dataset.wid === w.id);
                  if (!targetBox) return w;
                  const newLinks = Array.from(targetBox.children)
                    .map(c => allLinks[c.dataset.id])
                    .filter(Boolean);
                  return { ...w, links: newLinks };
                })
              };
            })
          }));
        }
      });
      linksSortablesRef.current.push(s);
    });

    return () => {
      linksSortablesRef.current.forEach(s => {
        try { s.destroy(); } catch {}
      });
      linksSortablesRef.current = [];
    };
  }, [activePage?.id, activePage?.widgets, canEdit, saveBookmarks]);

  // Close menus on outside click or ESC
  useEffect(() => {
    const handleGlobalClick = (e) => {
      if (pageMenuOpen && !e.target.closest('.bm-pop') && !e.target.closest('#bmPageMenuBtn')) {
        setPageMenuOpen(false);
      }
      if (widgetMenu && !e.target.closest('.bm-pop') && !e.target.closest('[data-wmenu-btn]')) {
        setWidgetMenu(null);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setPageMenuOpen(false);
        setWidgetMenu(null);
        if (searchQuery) setSearchQuery('');
      }
    };
    document.addEventListener('click', handleGlobalClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('click', handleGlobalClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [pageMenuOpen, widgetMenu, searchQuery]);

  // Search Results across all pages and widgets
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results = [];
    for (const p of pages) {
      const sh = p.ref ? sharedMap[p.ref] : null;
      const widgets = p.widgets || (sh ? sh.widgets : []);
      const pageName = p.name || (sh ? sh.name : 'Page');

      for (const w of widgets) {
        for (const l of (w.links || [])) {
          const title = (l.title || '').toLowerCase();
          const url = (l.url || '').toLowerCase();
          const host = hostOf(l.url).toLowerCase();
          if (title.includes(q) || url.includes(q) || host.includes(q)) {
            results.push({
              link: l,
              pageName,
              widgetTitle: w.title || 'Widget',
              host: hostOf(l.url)
            });
          }
        }
      }
    }
    return results;
  }, [searchQuery, pages, sharedMap]);

  // Page title change
  const handlePageTitleChange = (e) => {
    const val = e.target.value;
    updateBookmarkPage(activePage.id, { name: val });
  };

  const handlePageTitleBlur = (e) => {
    const val = e.target.value.trim();
    if (!val) {
      updateBookmarkPage(activePage.id, { name: 'Untitled' });
    }
  };

  // Add new widget
  const handleAddWidget = () => {
    const nw = createBookmarkWidget(activePage.id, 'New widget', '');
    setEditModal({ open: true, widgetId: nw.id, focus: 'title' });
  };

  // Page actions
  const handleCollapseAllWidgets = (collapse) => {
    const nextWidgets = (activePage.widgets || []).map(w => ({ ...w, collapsed: collapse }));
    updateBookmarkPage(activePage.id, { widgets: nextWidgets });
    setPageMenuOpen(false);
  };

  const handleDuplicatePage = () => {
    const newPage = {
      id: 'p_' + Math.random().toString(36).slice(2, 10),
      name: `${activePage.name || 'Page'} (Copy)`.slice(0, 60),
      widgets: (activePage.widgets || []).map(w => ({
        ...w,
        id: 'w_' + Math.random().toString(36).slice(2, 10),
        links: (w.links || []).map(l => ({ ...l, id: 'l_' + Math.random().toString(36).slice(2, 10) }))
      }))
    };
    saveBookmarks(prev => ({
      ...prev,
      pages: [...prev.pages, newPage],
      active: newPage.id
    }));
    setPageMenuOpen(false);
    showToast(`Page duplicated as “${newPage.name}”.`);
  };

  const handleDeletePage = () => {
    setPageMenuOpen(false);
    deleteBookmarkPage(activePage.id);
  };

  // Inline link add submit
  const handleInlineAddSubmit = (e, widgetId) => {
    e.preventDefault();
    if (!inlineLinksText.trim()) return;
    const count = addBookmarkLinks(activePage.id, widgetId, inlineLinksText);
    setInlineLinksText('');
    setInlineAddingWidgetId(null);
    if (count > 0) {
      showToast(`Added ${count} ${count === 1 ? 'link' : 'links'}.`);
    }
  };

  // Open all links in tabs
  const handleOpenAllLinks = (links) => {
    if (!links || !links.length) return;
    let blocked = 0;
    links.forEach(l => {
      const w = window.open(l.url, '_blank');
      if (!w) blocked++;
    });
    if (blocked > 0) {
      showToast(`Opened ${links.length - blocked} of ${links.length} tabs. Allow pop-ups to open all.`);
    } else {
      showToast(`Opened all ${links.length} links.`);
    }
    setWidgetMenu(null);
  };

  // Favicon renderer
  const renderFavicon = (url) => {
    const kind = linkKind(url);
    if (kind) {
      return (
        <span className="fav" style={{ '--fv': kind.c }}>
          {kind.l}
        </span>
      );
    }
    const h = hostOf(url);
    let n = 0;
    for (const ch of h) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
    const tint = FAV_TINTS[n % FAV_TINTS.length];
    const letter = (h.replace(/^(m|app|web)\./, '')[0] || '?').toUpperCase();
    const faviconUrl = /^https?:/.test(url)
      ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(h)}&sz=64`
      : null;

    return (
      <span className="fav" style={{ '--fv': tint }}>
        {letter}
        {faviconUrl && (
          <img
            className="fav-img"
            src={faviconUrl}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
            onLoad={(e) => { e.currentTarget.classList.add('ok'); }}
          />
        )}
      </span>
    );
  };

  const totalLinksOnPage = (activePage.widgets || []).reduce((acc, w) => acc + (w.links || []).length, 0);
  const anyWidgetOpen = (activePage.widgets || []).some(w => !w.collapsed);

  return (
    <>
      {/* Top Header */}
      <div className="main-head bm-head">
        <button
          type="button"
          className="icon-btn back"
          id="back"
          aria-label="Back"
          onClick={() => {
            if (window.history.state?.modalView) {
              window.history.back();
            } else {
              setUi(prev => ({ ...prev, viewing: false }));
            }
          }}
        >
          <BackIcon />
        </button>

        <div className="title-wrap">
          <input
            ref={titleInputRef}
            className="title"
            id="bmTitle"
            value={activePage.name || ''}
            onChange={handlePageTitleChange}
            onBlur={handlePageTitleBlur}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
            placeholder="Page title"
            disabled={!canEdit}
            maxLength={60}
            autoComplete="off"
            aria-label="Page name"
          />
          <div className="sub">
            <span id="bmCount">
              {(activePage.widgets || []).length} {activePage.widgets?.length === 1 ? 'widget' : 'widgets'} · {totalLinksOnPage} {totalLinksOnPage === 1 ? 'link' : 'links'}
            </span>
            {bookmarksStatus && <span id="bmStatus">{bookmarksStatus}</span>}
          </div>

          {/* Byline if shared */}
          {activePage.ref && sharedInfo && (
            <div className="byline">
              <span className="avatar sm" style={{ width: 20, height: 20, fontSize: '.65rem' }}>
                {(sharedInfo.ownerName || '?').charAt(0).toUpperCase()}
              </span>
              <span className="txt muted">
                {!isOwner ? (
                  <>Shared by <b style={{ color: 'var(--ink)' }}>{sharedInfo.ownerName}</b></>
                ) : (
                  <>Shared with <b style={{ color: 'var(--ink)' }}>{Object.keys(sharedInfo.members || {}).length}</b> people</>
                )}
              </span>
            </div>
          )}
        </div>

        {/* Right Header Actions */}
        <div className="head-actions">
          {canEdit && (
            <button
              type="button"
              className="pill ink add-member"
              onClick={handleAddWidget}
              title="Add widget"
            >
              <PlusIcon size={16} /> <span>Widget</span>
            </button>
          )}

          {!activePage.placeholder && (
            <button
              type="button"
              className={`icon-btn ${activePage.ref ? 'shared-on' : ''}`}
              onClick={() => setShareModal(true)}
              title={isOwner ? 'Share page' : 'Sharing details'}
              aria-label={isOwner ? 'Share page' : 'Sharing details'}
            >
              <ShareIcon size={20} />
            </button>
          )}

          {/* Page Menu Button (•••) */}
          <button
            ref={pageMenuBtnRef}
            id="bmPageMenuBtn"
            type="button"
            className="icon-btn"
            title="Page options"
            aria-label="Page options"
            onClick={() => setPageMenuOpen(!pageMenuOpen)}
          >
            <MoreIcon size={20} />
          </button>
        </div>
      </div>

      {/* Page Popover Menu */}
      {pageMenuOpen && (
        <div
          className="bm-pop"
          style={{
            top: pageMenuBtnRef.current ? pageMenuBtnRef.current.getBoundingClientRect().bottom + 6 : 60,
            right: pageMenuBtnRef.current
              ? Math.max(16, window.innerWidth - pageMenuBtnRef.current.getBoundingClientRect().right)
              : 16
          }}
        >
          {canEdit && (
            <button
              type="button"
              className="menu-item"
              onClick={() => {
                setPageMenuOpen(false);
                if (titleInputRef.current) {
                  titleInputRef.current.focus();
                  titleInputRef.current.select();
                }
              }}
            >
              <PencilIcon /> <span>Rename page</span>
            </button>
          )}
          {canEdit && (activePage.widgets || []).length > 0 && (
            <button
              type="button"
              className="menu-item"
              onClick={() => handleCollapseAllWidgets(anyWidgetOpen)}
            >
              {anyWidgetOpen ? <ChevronDownIcon /> : <ChevronRightIcon />}
              <span>{anyWidgetOpen ? 'Collapse all widgets' : 'Expand all widgets'}</span>
            </button>
          )}
          {isOwner && (
            <button
              type="button"
              className="menu-item"
              onClick={() => { setPageMenuOpen(false); setShareModal(true); }}
            >
              <UsersIcon /> <span>{activePage.ref ? 'Sharing settings' : 'Share page'}</span>
            </button>
          )}
          <button
            type="button"
            className="menu-item"
            onClick={handleDuplicatePage}
          >
            <CopyIcon /> <span>{isOwner ? 'Duplicate page' : 'Make a private copy'}</span>
          </button>
          {pages.length > 1 && (
            <>
              <div className="menu-sep" style={{ height: 1, background: 'var(--line)', margin: '4px 0' }} />
              <button
                type="button"
                className="menu-item danger"
                onClick={handleDeletePage}
              >
                <TrashIcon /> <span>Delete page</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Tools Row: Search + Horizontal Page Tabs */}
      <div className="crm-tools bm-tools">
        <label className="crm-search">
          <SearchIcon size={16} />
          <input
            id="bmQ"
            type="search"
            placeholder="Search bookmarks or the web"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            autoComplete="off"
            aria-label="Search bookmarks"
          />
          {searchQuery && (
            <button
              type="button"
              className="icon-btn"
              style={{ width: 24, height: 24, padding: 0 }}
              onClick={() => setSearchQuery('')}
              title="Clear search"
            >
              <XIcon size={14} />
            </button>
          )}
        </label>

        {/* Page tabs */}
        <div className="bm-pages" role="tablist" aria-label="Pages">
          {pages.map(p => {
            const isActive = p.id === activePage.id;
            return (
              <button
                key={p.id}
                type="button"
                className={`bm-ptab ${isActive ? 'on' : ''}`}
                role="tab"
                aria-selected={isActive}
                onClick={() => saveBookmarks(prev => ({ ...prev, active: p.id }))}
              >
                {p.ref && <span className="bm-ptab-ic" aria-label="Shared"><UsersIcon size={14} /></span>}
                <span>{p.name || 'Untitled'}</span>
              </button>
            );
          })}
          {canEdit && (
            <button
              type="button"
              className="bm-ptab add"
              title="New page"
              aria-label="New page"
              onClick={() => {
                const np = createBookmarkPage('New page');
                saveBookmarks(prev => ({ ...prev, active: np.id }));
              }}
            >
              <PlusIcon size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="bm-scroll" id="bmMain">
        {searchQuery.trim() ? (
          <div className="bm-results" role="listbox">
            {searchResults.length > 0 ? (
              searchResults.slice(0, 200).map(({ link, pageName, widgetTitle, host }, idx) => (
                <a
                  key={link.id || idx}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`bm-hit ${idx === 0 ? 'first' : ''}`}
                  onClick={() => setSearchQuery('')}
                >
                  {renderFavicon(link.url)}
                  <span className="bm-hit-t">
                    <b>{link.title || autoTitle(link.url)}</b>
                    <small>{pageName} · {widgetTitle} · {host}</small>
                  </span>
                </a>
              ))
            ) : (
              <div className="bm-none">No bookmarks match “{searchQuery}”.</div>
            )}
            <a
              href={`https://www.google.com/search?q=${encodeURIComponent(searchQuery)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={`bm-hit web ${searchResults.length ? '' : 'first'}`}
            >
              <span className="fav" style={{ '--fv': 'var(--muted)' }}>
                <SearchIcon size={14} />
              </span>
              <span className="bm-hit-t">
                <b>Search the web for “{searchQuery}”</b>
                <small>Open Google search in a new tab</small>
              </span>
            </a>
          </div>
        ) : (activePage.widgets || []).length === 0 ? (
          <div className="crm-empty">
            <b>No widgets on this page yet</b>
            <span className="muted">
              A widget groups links by topic — “Frequent links”, “Content creation”, “Login pages”…
            </span>
            {canEdit && (
              <button type="button" className="pill ink" onClick={handleAddWidget}>
                <PlusIcon size={16} /> New widget
              </button>
            )}
          </div>
        ) : (
          <div className="bm-grid" ref={gridRef} id="bmGrid">
            {(activePage.widgets || []).map(widget => {
              const widgetColor = BM_COLORS[widget.color] || 'var(--accent)';
              const isCollapsed = Boolean(widget.collapsed);
              const isInlineAdding = inlineAddingWidgetId === widget.id;

              return (
                <section
                  key={widget.id}
                  className={`bw ${isCollapsed ? 'collapsed' : ''}`}
                  data-id={widget.id}
                  style={{ '--bw': widgetColor }}
                  aria-label={widget.title || 'Untitled'}
                >
                  {/* Widget Header */}
                  <div className="bw-head">
                    {canEdit ? (
                      <span className="grip bw-grip" title="Drag to move" aria-hidden="true">
                        <GripIcon />
                      </span>
                    ) : (
                      <span style={{ width: 8 }} />
                    )}

                    <button
                      type="button"
                      className="bw-title"
                      onClick={() => updateBookmarkWidget(activePage.id, widget.id, { collapsed: !isCollapsed })}
                      title={isCollapsed ? 'Expand' : 'Collapse'}
                    >
                      <span className="bw-dot" />
                      <span className="bw-tt">{widget.title || 'Untitled'}</span>
                      <span className="bw-n">{(widget.links || []).length}</span>
                    </button>

                    {canEdit && (
                      <button
                        type="button"
                        className="icon-btn"
                        title="Add links"
                        aria-label="Add links"
                        onClick={() => {
                          if (isCollapsed) updateBookmarkWidget(activePage.id, widget.id, { collapsed: false });
                          setInlineAddingWidgetId(isInlineAdding ? null : widget.id);
                        }}
                      >
                        <PlusIcon size={16} />
                      </button>
                    )}

                    <button
                      type="button"
                      className="icon-btn"
                      data-wmenu-btn="true"
                      title="Widget options"
                      aria-label="Widget options"
                      onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setWidgetMenu({
                          widgetId: widget.id,
                          x: rect.right,
                          y: rect.bottom + 4
                        });
                      }}
                    >
                      <MoreIcon size={16} />
                    </button>
                  </div>

                  {/* Widget Body */}
                  {!isCollapsed && (
                    <div className="bw-body">
                      {/* Links List */}
                      <div className="bw-links">
                        {(widget.links || []).map(link => (
                          <div key={link.id} className="bl" data-id={link.id}>
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={link.url}
                            >
                              {renderFavicon(link.url)}
                              <span className="bl-t">{link.title || autoTitle(link.url)}</span>
                            </a>
                            {canEdit && (
                              <button
                                type="button"
                                className="icon-btn bl-x"
                                title="Edit bookmark"
                                aria-label="Edit bookmark"
                                onClick={() => setEditModal({ open: true, widgetId: widget.id, focus: null })}
                              >
                                <PencilIcon size={14} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Inline Add Form */}
                      {isInlineAdding ? (
                        <form className="bw-form" onSubmit={(e) => handleInlineAddSubmit(e, widget.id)}>
                          <textarea
                            className="input"
                            rows={2}
                            placeholder="Paste a link, or several — one per line"
                            aria-label="Add links"
                            value={inlineLinksText}
                            onChange={e => setInlineLinksText(e.target.value)}
                            autoFocus
                          />
                          <div className="bw-form-row">
                            <span className="hint">“Title https://…” names it</span>
                            <button
                              type="button"
                              className="pill plain sm"
                              onClick={() => { setInlineAddingWidgetId(null); setInlineLinksText(''); }}
                            >
                              Cancel
                            </button>
                            <button type="submit" className="pill ink sm">
                              Add
                            </button>
                          </div>
                        </form>
                      ) : (
                        canEdit && (widget.links || []).length === 0 && (
                          <button
                            type="button"
                            className="bw-add"
                            onClick={() => setInlineAddingWidgetId(widget.id)}
                          >
                            <PlusIcon size={15} /> Add a site or paste links
                          </button>
                        )
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>

      {/* Widget Context Menu Popover */}
      {widgetMenu && (() => {
        const targetWidget = (activePage.widgets || []).find(w => w.id === widgetMenu.widgetId);
        if (!targetWidget) return null;
        const otherPages = pages.filter(p => p.id !== activePage.id);

        return (
          <div
            className="bm-pop"
            style={{
              top: Math.min(widgetMenu.y, window.innerHeight - 340),
              left: Math.max(12, Math.min(widgetMenu.x - 296, window.innerWidth - 308))
            }}
          >
            {(targetWidget.links || []).length > 0 && (
              <button
                type="button"
                className="menu-item"
                onClick={() => handleOpenAllLinks(targetWidget.links)}
              >
                <ExternalLinkIcon />
                <span>Open all {targetWidget.links.length} in tabs</span>
              </button>
            )}

            {canEdit && (
              <>
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    setWidgetMenu(null);
                    updateBookmarkWidget(activePage.id, targetWidget.id, { collapsed: false });
                    setInlineAddingWidgetId(targetWidget.id);
                  }}
                >
                  <PlusIcon /> <span>Add links</span>
                </button>

                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    setWidgetMenu(null);
                    setEditModal({ open: true, widgetId: targetWidget.id, focus: null });
                  }}
                >
                  <PencilIcon /> <span>Edit bookmarks</span>
                </button>

                {(targetWidget.links || []).length > 1 && (
                  <button
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      const sorted = [...(targetWidget.links || [])].sort((a, b) => {
                        return (a.title || '').localeCompare(b.title || '', undefined, { sensitivity: 'base', numeric: true });
                      });
                      updateBookmarkWidget(activePage.id, targetWidget.id, { links: sorted });
                      setWidgetMenu(null);
                      showToast('Links sorted A–Z');
                    }}
                  >
                    <SortAZIcon /> <span>Sort A–Z</span>
                  </button>
                )}

                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    setWidgetMenu(null);
                    setEditModal({ open: true, widgetId: targetWidget.id, focus: 'title' });
                  }}
                >
                  <PencilIcon /> <span>Rename</span>
                </button>

                <div className="menu-label">Colour</div>
                <div className="bm-colors">
                  {Object.entries(BM_COLORS).map(([key, c]) => (
                    <button
                      key={key}
                      type="button"
                      className={`bm-sw ${key === targetWidget.color ? 'on' : ''}`}
                      style={{ '--bw': c || 'var(--accent)' }}
                      title={key || 'Theme'}
                      aria-label={key || 'Theme colour'}
                      onClick={() => {
                        updateBookmarkWidget(activePage.id, targetWidget.id, { color: key });
                        setWidgetMenu(null);
                      }}
                    />
                  ))}
                </div>

                {otherPages.length > 0 && (
                  <>
                    <div className="menu-sep" style={{ height: 1, background: 'var(--line)', margin: '4px 0' }} />
                    <div className="menu-label">Move to page</div>
                    {otherPages.map(op => (
                      <button
                        key={op.id}
                        type="button"
                        className="menu-item"
                        onClick={() => {
                          moveBookmarkWidget(activePage.id, op.id, targetWidget.id);
                          setWidgetMenu(null);
                          showToast(`Moved widget to “${op.name}”.`);
                        }}
                      >
                        <MoveIcon /> <span>{op.name || 'Untitled'}</span>
                      </button>
                    ))}
                  </>
                )}

                <div className="menu-sep" style={{ height: 1, background: 'var(--line)', margin: '4px 0' }} />
                <button
                  type="button"
                  className="menu-item danger"
                  onClick={() => {
                    setWidgetMenu(null);
                    deleteBookmarkWidget(activePage.id, targetWidget.id);
                  }}
                >
                  <TrashIcon /> <span>Delete widget</span>
                </button>
              </>
            )}
          </div>
        );
      })()}

      {/* Edit Modal */}
      {editModal.open && (
        <BookmarkEditModal
          page={activePage}
          initialWidgetId={editModal.widgetId}
          initialFocus={editModal.focus}
          onClose={() => setEditModal({ open: false, widgetId: null, focus: null })}
        />
      )}

      {/* Share Modal */}
      {shareModal && (
        <BookmarkShareModal
          page={activePage}
          onClose={() => setShareModal(false)}
        />
      )}
    </>
  );
};
