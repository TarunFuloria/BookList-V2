import { useState, useRef, useEffect, useMemo } from 'react';
import Sortable from 'sortablejs';
import { useApp } from '../context/AppContext';
import { BM_COLORS, FAV_TINTS, linkKind, hostOf, autoTitle, normUrl, parseLinks } from '../utils/bookmarks';
import { PlusIcon, TrashIcon, GripIcon, XIcon, SearchIcon, SortAZIcon } from './Icons';

export const BookmarkEditModal = ({ page, initialWidgetId, initialFocus, onClose }) => {
  const {
    saveBookmarks,
    createBookmarkWidget,
    updateBookmarkWidget,
    deleteBookmarkWidget,
    addBookmarkLinks,
    deleteBookmarkLink,
    updateBookmarkLink,
    showToast
  } = useApp();

  const [activeWidgetId, setActiveWidgetId] = useState(initialWidgetId);
  const [filterQuery, setFilterQuery] = useState('');
  const [linksInput, setLinksInput] = useState('');
  const linksListRef = useRef(null);
  const titleInputRef = useRef(null);
  const addInputRef = useRef(null);

  const widgets = page?.widgets || [];
  const currentWidget = widgets.find(w => w.id === activeWidgetId) || widgets[0];

  // Auto-focus based on initialFocus
  useEffect(() => {
    if (initialFocus === 'title' && titleInputRef.current) {
      titleInputRef.current.focus();
      titleInputRef.current.select();
    } else if (initialFocus === 'add' && addInputRef.current) {
      addInputRef.current.focus();
    }
  }, [initialFocus, activeWidgetId]);

  // SortableJS for link reordering inside current widget
  useEffect(() => {
    if (!linksListRef.current || !currentWidget) return;
    const sortable = Sortable.create(linksListRef.current, {
      animation: 150,
      handle: '.grip',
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
            if (p.id !== page.id) return p;
            return {
              ...p,
              widgets: (p.widgets || []).map(w => {
                if (w.id !== currentWidget.id) return w;
                const linkMap = new Map((w.links || []).map(l => [l.id, l]));
                const nextLinks = ids.map(id => linkMap.get(id)).filter(Boolean);
                return { ...w, links: nextLinks };
              })
            };
          })
        }));
      }
    });

    return () => {
      sortable.destroy();
    };
  }, [currentWidget?.id, currentWidget?.links, page.id, saveBookmarks]);

  const filteredWidgets = useMemo(() => {
    if (!filterQuery.trim()) return widgets;
    const q = filterQuery.toLowerCase();
    return widgets.filter(w => (w.title || '').toLowerCase().includes(q));
  }, [widgets, filterQuery]);

  const handleAddLinksSubmit = (e) => {
    e.preventDefault();
    if (!linksInput.trim() || !currentWidget) return;
    const count = addBookmarkLinks(page.id, currentWidget.id, linksInput);
    if (count > 0) {
      setLinksInput('');
      showToast(`Added ${count} ${count === 1 ? 'link' : 'links'}.`);
    } else {
      showToast("Couldn't find any valid links in text.");
    }
  };

  const handleSortAZ = () => {
    if (!currentWidget) return;
    const sorted = [...(currentWidget.links || [])].sort((a, b) => {
      return (a.title || '').localeCompare(b.title || '', undefined, { sensitivity: 'base', numeric: true });
    });
    updateBookmarkWidget(page.id, currentWidget.id, { links: sorted });
    showToast('Links sorted A–Z');
  };

  const handleCreateNewWidget = () => {
    const nw = createBookmarkWidget(page.id, 'New widget', '');
    setActiveWidgetId(nw.id);
  };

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

  if (!currentWidget) return null;

  return (
    <div className="modal-back" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal bme" role="dialog" aria-modal="true" aria-label="Edit bookmarks">
        <div className="modal-head">
          <h2>Edit bookmarks</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <XIcon />
          </button>
        </div>

        <div className="bme-body">
          {/* Left Navigation: Widget list */}
          <nav className="bme-side" aria-label="Widgets on page">
            <label className="crm-search">
              <SearchIcon size={16} />
              <input
                id="bmeFind"
                placeholder="Find a widget"
                value={filterQuery}
                onChange={e => setFilterQuery(e.target.value)}
                autoComplete="off"
                aria-label="Find a widget"
              />
            </label>

            <div className="bme-wlist">
              {filteredWidgets.map(w => {
                const col = BM_COLORS[w.color] || 'var(--accent)';
                return (
                  <button
                    key={w.id}
                    type="button"
                    className={`bme-w ${w.id === currentWidget.id ? 'on' : ''}`}
                    style={{ '--bw': col }}
                    onClick={() => setActiveWidgetId(w.id)}
                  >
                    <span className="bw-dot"></span>
                    <span>{w.title || 'Untitled'}</span>
                    <span className="count">{(w.links || []).length}</span>
                  </button>
                );
              })}
            </div>

            <button type="button" className="bme-neww" onClick={handleCreateNewWidget}>
              <PlusIcon /> New bookmark widget
            </button>
          </nav>

          {/* Right Main Pane: Widget Editor */}
          <div className="bme-main">
            {/* Widget Name */}
            <div className="field">
              <label htmlFor="bmeTitle">Widget name</label>
              <input
                ref={titleInputRef}
                className="input"
                id="bmeTitle"
                value={currentWidget.title || ''}
                maxLength={60}
                placeholder="e.g. Frequent links"
                autoComplete="off"
                onChange={e => updateBookmarkWidget(page.id, currentWidget.id, { title: e.target.value })}
              />
            </div>

            {/* Colour Selector */}
            <div className="bme-row">
              <span className="sec-label" style={{ padding: 0 }}>Colour</span>
              <div className="bm-colors">
                {Object.entries(BM_COLORS).map(([key, col]) => (
                  <button
                    key={key}
                    type="button"
                    className={`bm-sw ${key === currentWidget.color ? 'on' : ''}`}
                    style={{ '--bw': col || 'var(--accent)' }}
                    title={key || 'Theme'}
                    aria-label={key || 'Theme colour'}
                    aria-pressed={key === currentWidget.color}
                    onClick={() => updateBookmarkWidget(page.id, currentWidget.id, { color: key })}
                  />
                ))}
              </div>
            </div>

            {/* Add links textarea form */}
            <form className="bme-add" onSubmit={handleAddLinksSubmit}>
              <textarea
                ref={addInputRef}
                className="input"
                id="bmeAddIn"
                rows={2}
                placeholder="Add a site or paste links — one per line, “Title https://…” sets the name"
                aria-label="Add a site or paste links"
                value={linksInput}
                onChange={e => setLinksInput(e.target.value)}
              />
              <button className="pill ink" type="submit">Add</button>
            </form>

            {/* Links Section Header */}
            <div className="bme-lhead">
              <span className="sec-label">
                {(currentWidget.links || []).length} {(currentWidget.links || []).length === 1 ? 'link' : 'links'}
              </span>
              {(currentWidget.links || []).length > 1 && (
                <button type="button" className="text-btn" onClick={handleSortAZ} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <SortAZIcon size={15} /> Sort A–Z
                </button>
              )}
            </div>

            {/* Links List */}
            <div className="bme-links" ref={linksListRef}>
              {(currentWidget.links || []).length > 0 ? (
                currentWidget.links.map(l => (
                  <div key={l.id} className="bme-l" data-id={l.id}>
                    <span className="grip" title="Drag to reorder" aria-hidden="true">
                      <GripIcon />
                    </span>
                    {renderFavicon(l.url)}
                    <div className="bme-in">
                      <input
                        className="bme-t"
                        value={l.title || ''}
                        placeholder={autoTitle(l.url)}
                        maxLength={120}
                        aria-label="Link name"
                        onChange={e => updateBookmarkLink(page.id, currentWidget.id, l.id, { title: e.target.value })}
                      />
                      <input
                        className="bme-u"
                        value={l.url || ''}
                        spellCheck="false"
                        aria-label="Web address"
                        onChange={e => updateBookmarkLink(page.id, currentWidget.id, l.id, { url: e.target.value })}
                        onBlur={e => {
                          const norm = normUrl(e.target.value);
                          if (norm && norm !== l.url) {
                            updateBookmarkLink(page.id, currentWidget.id, l.id, { url: norm });
                          }
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Delete link"
                      aria-label="Delete link"
                      onClick={() => deleteBookmarkLink(page.id, currentWidget.id, l.id)}
                    >
                      <TrashIcon />
                    </button>
                  </div>
                ))
              ) : (
                <p className="bme-empty">No links yet. Paste one above.</p>
              )}
            </div>
          </div>
        </div>

        <div className="modal-foot">
          <span className="muted grow">Changes save automatically</span>
          <button type="button" className="pill ink" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
};
