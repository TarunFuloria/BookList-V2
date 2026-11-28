import { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { formatLastOnline } from '../utils/constants';
import { XIcon, SearchIcon } from './Icons';
import { OnlinePresenceSkeleton } from './Skeletons';

export const OnlinePresenceModal = ({ onClose }) => {
  const { ui, setUi, presenceUsers, onlineUsers, isUserOnline, session } = useApp();
  const [filter, setFilter] = useState('online'); // 'online' | 'all'
  const [search, setSearch] = useState('');

  const handleClose = () => {
    if (typeof onClose === 'function') {
      onClose();
    }
    setUi(prev => ({ ...prev, onlineModal: false }));
  };

  const list = useMemo(() => {
    const q = (search || '').trim().toLowerCase();
    const all = presenceUsers || [];

    return all.filter(u => {
      const uName = (u.name || '').toLowerCase();
      const uUser = (u.u || u.username || '').toLowerCase();
      const matchesSearch = !q || uName.includes(q) || uUser.includes(q);
      if (!matchesSearch) return false;

      const online = isUserOnline(u.u || u.username);
      if (filter === 'online') return online;
      return true;
    }).sort((a, b) => {
      // Sort online users first, then by lastSeen desc
      const aOnline = isUserOnline(a.u || a.username);
      const bOnline = isUserOnline(b.u || b.username);
      if (aOnline && !bOnline) return -1;
      if (!aOnline && bOnline) return 1;
      const aSeen = a.lastSeen ? new Date(a.lastSeen).getTime() : 0;
      const bSeen = b.lastSeen ? new Date(b.lastSeen).getTime() : 0;
      return bSeen - aSeen;
    });
  }, [presenceUsers, filter, search, isUserOnline]);

  const onlineCount = onlineUsers?.size || 0;
  const totalCount = presenceUsers?.length || 0;

  return (
    <div
      className="online-presence-popover"
      role="region"
      aria-label="Who's Online"
      onClick={e => e.stopPropagation()}
    >
      {/* Header */}
      <div className="popover-presence-head">
        <div className="popover-presence-title-box">
          <span className="popover-presence-title">Who's Online</span>
          <span className="popover-presence-badge">
            <span className="live-pulse-dot online" />
            <span><b>{onlineCount}</b> {onlineCount === 1 ? 'member' : 'members'}</span>
          </span>
        </div>

        <button
          type="button"
          className="popover-presence-close-btn"
          onClick={handleClose}
          title="Close"
          aria-label="Close"
        >
          <XIcon size={14} />
        </button>
      </div>

      {/* Filter Tabs and Search Bar */}
      <div className="popover-presence-controls">
        <div className="popover-presence-tabs">
          <button
            type="button"
            className={`popover-presence-tab ${filter === 'online' ? 'active' : ''}`}
            onClick={() => setFilter('online')}
          >
            <span className="live-pulse-dot online" /> Online ({onlineCount})
          </button>
          <button
            type="button"
            className={`popover-presence-tab ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            All Team ({totalCount})
          </button>
        </div>

        {totalCount > 3 && (
          <div className="popover-presence-search">
            <SearchIcon size={13} />
            <input
              type="text"
              className="input popover-presence-search-input"
              placeholder="Search teammates…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                className="popover-presence-clear-search"
                onClick={() => setSearch('')}
                aria-label="Clear search"
              >
                <XIcon size={12} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Teammates List */}
      <div className="popover-presence-list">
        {!presenceUsers || presenceUsers.length === 0 ? (
          <OnlinePresenceSkeleton count={3} />
        ) : list.length === 0 ? (
          <div className="popover-presence-empty">
            {filter === 'online'
              ? 'No other teammates online right now.'
              : 'No teammates found.'}
          </div>
        ) : (
          list.map(u => {
            const username = (u.u || u.username || '').toLowerCase();
            const isSelf = session?.username?.toLowerCase() === username;
            const online = isUserOnline(username);
            const displayName = u.name || username;
            const letter = displayName.trim().charAt(0).toUpperCase();

            return (
              <div key={username} className={`popover-presence-item ${online ? 'is-online' : ''}`}>
                <div className="person-avatar-wrap">
                  <span className="avatar sm">
                    {u.photo ? (
                      <img src={u.photo} alt={displayName} />
                    ) : (
                      letter
                    )}
                  </span>
                  <span
                    className={`status-indicator-dot ${online ? 'online' : 'offline'}`}
                    title={online ? 'Online now' : u.lastSeen ? `Last online: ${formatLastOnline(u.lastSeen)}` : "Hasn't signed in yet"}
                  />
                </div>

                <div className="popover-presence-item-main">
                  <div className="popover-presence-item-name-row">
                    <span className="popover-presence-name">{displayName}</span>
                    {isSelf && (
                      <span className="pill-state is-on" style={{ fontSize: '0.66rem', padding: '1px 5px' }}>
                        You
                      </span>
                    )}
                    {u.role === 'admin' && (
                      <span className="pill-state is-admin" style={{ fontSize: '0.66rem', padding: '1px 5px' }}>
                        Admin
                      </span>
                    )}
                  </div>
                  <div className="popover-presence-item-sub">
                    @{username}
                  </div>
                </div>

                <div className="popover-presence-item-status">
                  {online ? (
                    <span className="pill-state is-online" style={{ fontSize: '0.7rem', padding: '2px 7px' }}>
                      <span className="live-pulse-dot online" /> Online
                    </span>
                  ) : (
                    <span
                      className="popover-presence-last-seen"
                      title={u.lastSeen ? new Date(u.lastSeen).toLocaleString() : ''}
                    >
                      {u.lastSeen ? formatLastOnline(u.lastSeen) : "Offline"}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer */}
      <div className="popover-presence-foot">
        <div className="popover-presence-foot-status">
          <span className="live-pulse-dot online" />
          <span>Connected as <b>@{session?.username || 'you'}</b></span>
        </div>
        <button
          type="button"
          className="pill plain"
          style={{ fontSize: '.74rem', padding: '2px 8px' }}
          onClick={handleClose}
        >
          Close
        </button>
      </div>
    </div>
  );
};
