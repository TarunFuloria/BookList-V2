import { useState, useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { bookmarksAPI } from '../services/api';
import { XIcon, EyeIcon, PencilIcon, CopyIcon, CheckIcon, TrashIcon } from './Icons';

export const BookmarkShareModal = ({ page, onClose }) => {
  const { session, bookmarks, setBookmarks, showToast } = useApp();

  const [directory, setDirectory] = useState([]);
  const [loadingDir, setLoadingDir] = useState(false);
  const [selectedUser, setSelectedUser] = useState('');
  const [selectedRole, setSelectedRole] = useState('view');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const sharedInfo = page?.ref ? bookmarks?.shared?.[page.ref] : null;
  const myId = session?.id || session?._id;
  const isOwner = !sharedInfo || sharedInfo.ownerId === myId || sharedInfo.ownerUsername === session?.username;

  useEffect(() => {
    let mounted = true;
    setLoadingDir(true);
    bookmarksAPI.getDirectory()
      .then(res => {
        if (mounted && res && res.directory) {
          setDirectory(res.directory);
        }
      })
      .catch(err => {
        console.warn('Failed to load team directory:', err);
      })
      .finally(() => {
        if (mounted) setLoadingDir(false);
      });
    return () => { mounted = false; };
  }, []);

  const membersList = useMemo(() => {
    if (!sharedInfo?.members) return [];
    return Object.entries(sharedInfo.members)
      .filter(([_, m]) => m && (m.role === 'view' || m.role === 'edit'))
      .map(([key, m]) => ({
        key,
        name: m.name || key.replace(/^u:/, ''),
        role: m.role
      }));
  }, [sharedInfo]);

  const availableDirectory = useMemo(() => {
    const existing = new Set(membersList.map(m => m.key));
    existing.add(`u:${session?.username}`);
    return directory.filter(d => !existing.has(d.key));
  }, [directory, membersList, session?.username]);

  const ensureSharedPage = async () => {
    if (page.ref && sharedInfo) return sharedInfo;
    setBusy(true);
    try {
      const res = await bookmarksAPI.sharePage({
        name: page.name || 'Untitled',
        widgets: page.widgets || []
      });
      const newShare = res.share;
      setBookmarks(prev => {
        const nextPages = prev.pages.map(p => p.id === page.id ? { ...p, ref: newShare.sid } : p);
        const nextShared = { ...(prev.shared || {}), [newShare.sid]: newShare };
        return { ...prev, pages: nextPages, shared: nextShared };
      });
      return newShare;
    } finally {
      setBusy(false);
    }
  };

  const handleAddMember = async () => {
    if (!selectedUser) {
      showToast('Choose a person to share with.');
      return;
    }
    const person = directory.find(d => d.key === selectedUser);
    setBusy(true);
    try {
      const sh = await ensureSharedPage();
      const updatedMembers = {
        ...(sh.members || {}),
        [selectedUser]: {
          role: selectedRole,
          name: person?.name || selectedUser.replace(/^u:/, '')
        }
      };
      const updatedAccess = [...new Set([...(sh.access || []), selectedUser])];
      const res = await bookmarksAPI.updateSharedPage(sh.sid, {
        members: updatedMembers,
        access: updatedAccess
      });

      setBookmarks(prev => ({
        ...prev,
        shared: { ...prev.shared, [sh.sid]: res.share }
      }));
      setSelectedUser('');
      showToast(`${person?.name || 'They'} can now ${selectedRole === 'edit' ? 'edit' : 'view'} this page.`);
    } catch {
      showToast("Couldn't update page sharing.");
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateMemberRole = async (key, role) => {
    if (!sharedInfo) return;
    setBusy(true);
    try {
      const updatedMembers = {
        ...(sharedInfo.members || {}),
        [key]: {
          ...(sharedInfo.members?.[key] || {}),
          role
        }
      };
      const res = await bookmarksAPI.updateSharedPage(sharedInfo.sid, {
        members: updatedMembers
      });
      setBookmarks(prev => ({
        ...prev,
        shared: { ...prev.shared, [sharedInfo.sid]: res.share }
      }));
    } catch {
      showToast("Couldn't change role.");
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async (key) => {
    if (!sharedInfo) return;
    setBusy(true);
    try {
      const updatedMembers = { ...(sharedInfo.members || {}) };
      delete updatedMembers[key];
      const updatedAccess = (sharedInfo.access || []).filter(k => k !== key);
      const res = await bookmarksAPI.updateSharedPage(sharedInfo.sid, {
        members: updatedMembers,
        access: updatedAccess
      });
      setBookmarks(prev => ({
        ...prev,
        shared: { ...prev.shared, [sharedInfo.sid]: res.share }
      }));
      showToast('Removed member access.');
    } catch {
      showToast("Couldn't remove member.");
    } finally {
      setBusy(false);
    }
  };

  const handleSetLinkAccess = async (linkMode) => {
    setBusy(true);
    try {
      const sh = await ensureSharedPage();
      const res = await bookmarksAPI.updateSharedPage(sh.sid, { link: linkMode });
      setBookmarks(prev => ({
        ...prev,
        shared: { ...prev.shared, [sh.sid]: res.share }
      }));
    } catch {
      showToast("Couldn't update link sharing.");
    } finally {
      setBusy(false);
    }
  };

  const handleStopSharing = async () => {
    if (!sharedInfo) return;
    setBusy(true);
    try {
      await bookmarksAPI.deleteSharedPage(sharedInfo.sid);
      setBookmarks(prev => {
        const nextPages = prev.pages.map(p => p.ref === sharedInfo.sid ? { ...p, ref: null } : p);
        const nextShared = { ...prev.shared };
        delete nextShared[sharedInfo.sid];
        return { ...prev, pages: nextPages, shared: nextShared };
      });
      showToast('Stopped sharing. Page is now private to you.');
      onClose();
    } catch {
      showToast("Couldn't stop sharing.");
    } finally {
      setBusy(false);
    }
  };

  const shareLinkUrl = sharedInfo ? `${window.location.origin}/#b.${sharedInfo.sid}` : '';

  const handleCopyLink = async () => {
    if (!shareLinkUrl) return;
    try {
      await navigator.clipboard.writeText(shareLinkUrl);
      setCopied(true);
      showToast('Link copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Failed to copy link.');
    }
  };

  return (
    <div className="modal-back" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal bms" role="dialog" aria-modal="true" aria-label="Share page">
        <div className="modal-head">
          <h2>{isOwner ? 'Share' : 'Sharing'} “{page?.name || 'Untitled'}”</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <XIcon />
          </button>
        </div>

        <div className="modal-body">
          {!isOwner ? (
            <div>
              <div className="byline" style={{ margin: 0 }}>
                <span className="avatar sm">{(sharedInfo?.ownerName || '?').charAt(0).toUpperCase()}</span>
                <span className="txt">
                  <b>{sharedInfo?.ownerName || 'Someone'}</b> shared this page with you.
                </span>
              </div>
              <p className="muted" style={{ marginTop: 12 }}>
                {sharedInfo?.link === 'edit' || sharedInfo?.members?.[session?.username]?.role === 'edit'
                  ? 'You can add, edit and reorder links. Changes show up for everyone on the page.'
                  : 'You can open the links. Only people with edit access can change them.'}
              </p>
              <p className="muted">Want your own version? Use “Make a private copy” in the ⋯ menu.</p>
            </div>
          ) : (
            <>
              {/* Add people form */}
              <div className="field">
                <label htmlFor="bmsWho">Add people</label>
                <div className="bms-add">
                  <select
                    className="input"
                    id="bmsWho"
                    value={selectedUser}
                    onChange={e => setSelectedUser(e.target.value)}
                    disabled={busy || loadingDir}
                  >
                    {loadingDir ? (
                      <option>Loading team…</option>
                    ) : availableDirectory.length > 0 ? (
                      <>
                        <option value="">Choose a person…</option>
                        {availableDirectory.map(d => (
                          <option key={d.key} value={d.key}>
                            {d.name} (@{d.user})
                          </option>
                        ))}
                      </>
                    ) : (
                      <option>No other teammates available</option>
                    )}
                  </select>

                  <select
                    className="input bms-role"
                    value={selectedRole}
                    onChange={e => setSelectedRole(e.target.value)}
                    disabled={busy}
                  >
                    <option value="view">Can view</option>
                    <option value="edit">Can edit</option>
                  </select>

                  <button
                    className="pill ink"
                    type="button"
                    onClick={handleAddMember}
                    disabled={busy || !selectedUser}
                  >
                    Share
                  </button>
                </div>
              </div>

              {/* Members List */}
              <div className="bms-people">
                {/* Current User (Owner) */}
                <div className="bms-person">
                  <span className="avatar sm">{(session?.name || 'Y').charAt(0).toUpperCase()}</span>
                  <span className="bms-name">
                    <b>{session?.name || 'You'}</b>
                    <small>You (Owner)</small>
                  </span>
                  <span className="bms-tag">Owner</span>
                </div>

                {/* Shared Teammates */}
                {membersList.map(m => (
                  <div key={m.key} className="bms-person">
                    <span className="avatar sm">{m.name.charAt(0).toUpperCase()}</span>
                    <span className="bms-name">
                      <b>{m.name}</b>
                      <small>@{m.key.replace(/^u:/, '')}</small>
                    </span>
                    <select
                      className="input bms-role"
                      value={m.role}
                      onChange={e => handleUpdateMemberRole(m.key, e.target.value)}
                      disabled={busy}
                    >
                      <option value="view">Can view</option>
                      <option value="edit">Can edit</option>
                    </select>
                    <button
                      className="icon-btn"
                      type="button"
                      title="Remove access"
                      onClick={() => handleRemoveMember(m.key)}
                      disabled={busy}
                    >
                      <XIcon size={16} />
                    </button>
                  </div>
                ))}
              </div>

              {/* Public / Workspace Link Access */}
              <div className="field" style={{ marginTop: 16 }}>
                <label>Link access</label>
                <div className="mode-seg three">
                  <button
                    type="button"
                    className={!sharedInfo || sharedInfo.link === 'off' ? 'on' : ''}
                    onClick={() => handleSetLinkAccess('off')}
                    disabled={busy}
                  >
                    Off
                  </button>
                  <button
                    type="button"
                    className={sharedInfo?.link === 'view' ? 'on' : ''}
                    onClick={() => handleSetLinkAccess('view')}
                    disabled={busy}
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                  >
                    <EyeIcon size={14} /> Can view
                  </button>
                  <button
                    type="button"
                    className={sharedInfo?.link === 'edit' ? 'on' : ''}
                    onClick={() => handleSetLinkAccess('edit')}
                    disabled={busy}
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                  >
                    <PencilIcon size={14} /> Can edit
                  </button>
                </div>

                {sharedInfo && sharedInfo.link !== 'off' ? (
                  <>
                    <div className="link-row" style={{ marginTop: 10, display: 'flex', gap: 8 }}>
                      <input
                        className="input"
                        id="bmsLink"
                        value={shareLinkUrl}
                        readOnly
                        aria-label="Share link"
                        style={{ flex: 1 }}
                      />
                      <button
                        className="pill ink"
                        type="button"
                        onClick={handleCopyLink}
                        aria-label="Copy link"
                      >
                        {copied ? <CheckIcon size={16} /> : <CopyIcon size={16} />}
                      </button>
                    </div>
                    <p className="hint">
                      Anyone signed in to MyDeepwork who opens this link joins the page and {sharedInfo.link === 'edit' ? 'can edit it' : 'can view it'}.
                    </p>
                  </>
                ) : (
                  <p className="hint">Turn this on to share with a link instead of picking people.</p>
                )}
              </div>
            </>
          )}
        </div>

        <div className="modal-foot">
          {isOwner && sharedInfo && (
            <button
              type="button"
              className="text-btn danger"
              onClick={handleStopSharing}
              disabled={busy}
            >
              Stop sharing
            </button>
          )}
          <span className="grow"></span>
          <button type="button" className="pill ink" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
};
