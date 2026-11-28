import { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { notificationAPI } from '../services/api';
import {
  initFirebasePush,
  requestPushPermission,
  getPushPermissionState
} from '../services/firebase';
import {
  BellIcon,
  BellOffIcon,
  SlidersIcon,
  XIcon,
  CheckIcon,
  TrashIcon,
  ChecklistIcon,
  ListsIcon,
  NotesIcon,
  JournalIcon,
  CrmIcon,
  SparklesIcon,
  SpinnerIcon
} from './Icons';
import { SkeletonBox } from './Skeletons';

// Categories available for user notification preferences
export const NOTIFICATION_CATEGORIES = [
  {
    key: 'task_update',
    label: 'Tasks',
    icon: ChecklistIcon,
    description: 'Created, completed, reopened, or deleted tasks'
  },
  {
    key: 'note_update',
    label: 'Notes',
    icon: NotesIcon,
    description: 'New notes created, saved edits, and note deletions'
  },
  {
    key: 'list_update',
    label: 'Lists',
    icon: ListsIcon,
    description: 'New lists created, updated, or deleted'
  },
  {
    key: 'journal_update',
    label: 'Journal',
    icon: JournalIcon,
    description: 'Daily reflections logged and mood check-ins'
  },
  {
    key: 'crm_update',
    label: 'CRM & Clients',
    icon: CrmIcon,
    description: 'New members, renewals, follow-ups & session notes'
  },
  {
    key: 'system_update',
    label: 'Workspace & Collaborations',
    icon: SparklesIcon,
    description: 'Shared collaborations, backups, and security alerts'
  }
];

// Helper to format friendly relative time
function timeAgo(dateString) {
  if (!dateString) return '';
  const now = Date.now();
  const past = new Date(dateString).getTime();
  const diffSec = Math.floor((now - past) / 1000);

  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h ago`;
  const diffDays = Math.floor(diffHour / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(dateString).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// Reusable notification button for application navigation bars
export const NotificationNavButton = ({ className = 'icon-btn notif-head-btn', iconSize = 20, id = 'notifBellBtn' }) => {
  const { notifOpen, toggleNotifCenter, unreadNotifCount } = useApp();
  return (
    <button
      type="button"
      id={id}
      className={`${className} ${notifOpen ? 'on active' : ''}`}
      aria-label="Activity & Notifications"
      title="Activity & Notifications"
      onClick={toggleNotifCenter}
    >
      <BellIcon size={iconSize} />
      {unreadNotifCount > 0 && (
        <span className="notif-badge-pill" aria-label={`${unreadNotifCount} unread updates`}>
          {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
        </span>
      )}
    </button>
  );
};

export const NotificationCenter = () => {
  const { session, notifOpen, setNotifOpen, unreadNotifCount, setUnreadNotifCount } = useApp();
  const isOpen = notifOpen;
  const setIsOpen = setNotifOpen;
  const unreadCount = unreadNotifCount;
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pushStatus, setPushStatus] = useState(getPushPermissionState());
  const [pushLoading, setPushLoading] = useState(false);
  const [testSending, setTestSending] = useState(false);
  const [messageToast, setMessageToast] = useState('');
  const [isBraveBrowser, setIsBraveBrowser] = useState(false);
  const drawerRef = useRef(null);

  // Mute & Notification Category Preferences State
  const [muted, setMuted] = useState(false);
  const [categories, setCategories] = useState({
    task_update: true,
    list_update: true,
    note_update: true,
    journal_update: true,
    crm_update: true,
    system_update: true
  });
  const [showPreferences, setShowPreferences] = useState(false);
  const mutedRef = useRef(false);
  const categoriesRef = useRef({
    task_update: true,
    list_update: true,
    note_update: true,
    journal_update: true,
    crm_update: true,
    system_update: true
  });

  // Check if browser is Brave
  useEffect(() => {
    if (navigator.brave && typeof navigator.brave.isBrave === 'function') {
      navigator.brave.isBrave().then(val => setIsBraveBrowser(Boolean(val))).catch(() => {});
    }
  }, []);

  // Load user notification preferences from API
  const loadPreferences = async () => {
    try {
      const res = await notificationAPI.getPreferences();
      if (res?.preferences) {
        const isMuted = Boolean(res.preferences.muted);
        setMuted(isMuted);
        mutedRef.current = isMuted;
        if (res.preferences.categories) {
          setCategories(prev => {
            const next = { ...prev, ...res.preferences.categories };
            categoriesRef.current = next;
            return next;
          });
        }
      }
    } catch (err) {
      console.warn('Failed to load notification preferences:', err.message);
    }
  };

  // Toggle Mute / Unmute
  const handleToggleMute = async () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    mutedRef.current = nextMuted;
    try {
      await notificationAPI.updatePreferences({ muted: nextMuted });
      setMessageToast(nextMuted ? 'All notifications muted 🔕' : 'Notifications unmuted 🔔');
    } catch {
      setMuted(muted);
      mutedRef.current = muted;
      setMessageToast('Failed to update mute state.');
    } finally {
      setTimeout(() => setMessageToast(''), 3000);
    }
  };

  // Toggle individual category checkbox
  const handleToggleCategory = async (catKey) => {
    const updated = {
      ...categories,
      [catKey]: !categories[catKey]
    };
    setCategories(updated);
    categoriesRef.current = updated;
    try {
      await notificationAPI.updatePreferences({ categories: updated });
    } catch (err) {
      console.warn('Failed to update notification category:', err.message);
    }
  };

  // Quick preset: Select All or Clear All
  const handleSetAllCategories = async (enableAll) => {
    const updated = {
      task_update: enableAll,
      list_update: enableAll,
      note_update: enableAll,
      journal_update: enableAll,
      crm_update: enableAll,
      system_update: enableAll
    };
    setCategories(updated);
    categoriesRef.current = updated;
    try {
      await notificationAPI.updatePreferences({ categories: updated });
      setMessageToast(enableAll ? 'All notification types enabled ✅' : 'All notification types disabled ⏹️');
    } catch {
      setMessageToast('Failed to save preferences.');
    } finally {
      setTimeout(() => setMessageToast(''), 3000);
    }
  };

  // Load notifications
  const loadNotifications = async (showSkeleton = true) => {
    if (showSkeleton) setLoading(true);
    try {
      const data = await notificationAPI.getNotifications(40);
      const all = data.notifications || [];
      const filtered = all.filter(n => {
        if (session) {
          const aId = n.data?.actorId;
          const aName = n.data?.actorName;
          if (aId && session._id && String(aId) === String(session._id)) return false;
          if (aName && session.name && aName.toLowerCase() === session.name.toLowerCase()) return false;
        }
        return true;
      });
      setNotifications(filtered);
      const unread = filtered.filter(n => !n.read).length;
      setUnreadNotifCount(unread);
    } catch (err) {
      console.warn('Failed to load notifications:', err.message);
    } finally {
      if (showSkeleton) setLoading(false);
    }
  };

  // Initialize notifications & foreground push listener on mount
  useEffect(() => {
    loadNotifications(false);
    loadPreferences();

    // Initialize Firebase Push listener
    initFirebasePush((payload) => {
      const notifType = payload.data?.type || 'system_update';

      // Never alert if the actor is the current user
      const actorId = payload.data?.actorId;
      const actorName = payload.data?.actorName;
      if (session) {
        if (actorId && session._id && String(actorId) === String(session._id)) return;
        if (actorName && session.name && actorName.toLowerCase() === session.name.toLowerCase()) return;
      }

      // Respect user's mute state and category preferences
      if (mutedRef.current) return;
      if (categoriesRef.current && categoriesRef.current[notifType] === false) return;

      // Foreground notification received: reload list and show banner
      loadNotifications(false);
      const title = payload.notification?.title || payload.data?.title || 'Data Update';
      const body = payload.notification?.body || payload.data?.body || '';
      setMessageToast(`${title}: ${body}`);
      setTimeout(() => setMessageToast(''), 4500);

      // Trigger system desktop notification if permission is granted
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(title, {
            body,
            icon: '/favicon.png',
            badge: '/favicon.png',
            tag: payload.data?.type || 'mydeepwork_update'
          });
        } catch {
          navigator.serviceWorker?.ready?.then(reg => {
            reg.showNotification(title, {
              body,
              icon: '/favicon.png',
              badge: '/favicon.png',
              tag: payload.data?.type || 'mydeepwork_update'
            });
          }).catch(() => {});
        }
      }
    }).then(res => {
      if (res?.permission) {
        setPushStatus(res.permission);
      }
      if (res?.error) {
        console.warn('[FCM] Push init note:', res.error);
      }
    });

    // Periodic refresh every 30 seconds
    const interval = setInterval(() => {
      loadNotifications(false);
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  // Update permission status & preferences on drawer open
  useEffect(() => {
    if (isOpen) {
      setPushStatus(getPushPermissionState());
      loadNotifications(false);
      loadPreferences();
    }
  }, [isOpen]);

  // Close on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (isOpen && drawerRef.current && !drawerRef.current.contains(e.target)) {
        // Check if click was on any notification toggle button
        if (!e.target.closest('.notif-header-btn, .notif-rail-btn, .notif-head-btn, #notifBellBtn')) {
          setIsOpen(false);
        }
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isOpen, setIsOpen]);

  // Request browser push permission
  const handleEnablePush = async () => {
    setPushLoading(true);
    try {
      const res = await requestPushPermission();
      setPushStatus(res.permission);
      if (res.granted && res.token) {
        setMessageToast('Push notifications enabled and device registered successfully! 🔔');
      } else if (res.granted && res.error) {
        setMessageToast(`Push permitted, but device token registration failed: ${res.error}`);
      } else if (res.permission === 'denied') {
        setMessageToast('Push notifications are blocked in your browser settings.');
      } else if (res.reason) {
        setMessageToast(`Notice: ${res.reason}`);
      }
    } catch (err) {
      setMessageToast(`Could not enable push: ${err.message}`);
    } finally {
      setPushLoading(false);
      setTimeout(() => setMessageToast(''), 6000);
    }
  };

  // Send a test notification
  const handleSendTestPush = async () => {
    setTestSending(true);
    try {
      // Ensure this device has registered its token if permission is already granted
      if (typeof Notification !== 'undefined') {
        const regRes = await requestPushPermission().catch(err => ({ error: err.message }));
        if (regRes?.error) {
          setMessageToast(`⚠️ Device Push Notice: ${regRes.error}`);
          setTestSending(false);
          return;
        }
        if (!regRes?.token && !localStorage.getItem('fcm_token')) {
          setMessageToast(`⚠️ Device token not yet registered. If using Brave, please completely close and restart Brave, then refresh this page.`);
          setTestSending(false);
          return;
        }
      }

      const res = await notificationAPI.sendTestNotification();
      if (res?.pushSent || res?.result?.pushSent) {
        const count = res?.result?.successCount || 1;
        setMessageToast(`Push notification dispatched to ${count} active device(s)! 🔔 Check your device banner.`);
      } else {
        const reason = res?.reason || res?.result?.reason || 'No active device tokens found for user';
        let hint = '';
        if (reason.includes('No active device tokens')) {
          hint = ' (If using Brave browser, enable "Use Google services for push messaging" in brave://settings/privacy and restart Brave).';
        }
        setMessageToast(`⚠️ Notification saved in-app, but device push was skipped: ${reason}.${hint}`);
      }
      await loadNotifications(false);
    } catch (err) {
      setMessageToast(`Test failed: ${err.message}`);
    } finally {
      setTestSending(false);
      setTimeout(() => setMessageToast(''), 8000);
    }
  };

  // Mark single notification read
  const handleMarkRead = async (id) => {
    try {
      const res = await notificationAPI.markAsRead(id);
      setNotifications(prev => prev.map(n => n._id === id ? { ...n, read: true } : n));
      setUnreadNotifCount(res.unreadCount || 0);
    } catch {}
  };

  // Mark all read
  const handleMarkAllRead = async () => {
    try {
      await notificationAPI.markAllAsRead();
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
      setUnreadNotifCount(0);
    } catch {}
  };

  // Clear all
  const handleClearAll = async () => {
    try {
      await notificationAPI.clearAll();
      setNotifications([]);
      setUnreadNotifCount(0);
    } catch {}
  };

  // Delete single
  const handleDelete = async (e, id) => {
    e.stopPropagation();
    try {
      const res = await notificationAPI.deleteNotification(id);
      setNotifications(prev => prev.filter(n => n._id !== id));
      setUnreadNotifCount(res.unreadCount || 0);
    } catch {}
  };

  const getTypeIcon = (type) => {
    switch (type) {
      case 'task_update':
        return <ChecklistIcon size={16} className="notif-type-icon task" />;
      case 'list_update':
        return <ListsIcon size={16} className="notif-type-icon list" />;
      case 'note_update':
        return <NotesIcon size={16} className="notif-type-icon note" />;
      case 'journal_update':
        return <JournalIcon size={16} className="notif-type-icon journal" />;
      case 'crm_update':
        return <CrmIcon size={16} className="notif-type-icon crm" />;
      default:
        return <SparklesIcon size={16} className="notif-type-icon system" />;
    }
  };

  return (
    <>
      {/* Floating in-app toast for foreground updates */}
      {messageToast && (
        <div className="notif-floating-banner animate-fade-in" role="status">
          <BellIcon size={16} />
          <span>{messageToast}</span>
        </div>
      )}

      {/* Slideout Notification Center Drawer */}
      {isOpen && (
        <div className="notif-drawer-backdrop" onClick={() => setIsOpen(false)}>
          <aside
            ref={drawerRef}
            className="notif-drawer"
            role="dialog"
            aria-label="Notification Center"
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="notif-drawer-head">
              <div className="notif-head-title-row">
                <div className="notif-head-title">
                  {muted ? (
                    <BellOffIcon size={18} style={{ color: '#f59e0b' }} />
                  ) : (
                    <BellIcon size={18} />
                  )}
                  <h3>Data Updates</h3>
                  {unreadCount > 0 && (
                    <span className="notif-unread-pill">{unreadCount} new</span>
                  )}
                  {muted && (
                    <span className="notif-unread-pill muted-pill">
                      Browser Muted
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="icon-btn notif-close-btn"
                  aria-label="Close"
                  onClick={() => setIsOpen(false)}
                >
                  <XIcon size={18} />
                </button>
              </div>

              <div className="notif-head-toolbar">
                <div className="notif-toolbar-left">
                  {/* Mute / Unmute Browser Notifications Button */}
                  <button
                    type="button"
                    className={`notif-toolbar-btn ${muted ? 'is-muted' : ''}`}
                    title={muted ? 'Unmute browser push notifications' : 'Mute browser push notifications'}
                    onClick={handleToggleMute}
                  >
                    {muted ? <BellOffIcon size={13} /> : <BellIcon size={13} />}
                    <span>{muted ? 'Browser Muted' : 'Mute Browser'}</span>
                  </button>

                  {/* Filter / Preferences Button */}
                  <button
                    type="button"
                    className={`notif-toolbar-btn ${showPreferences ? 'active' : ''}`}
                    title="Customize notification categories"
                    onClick={() => setShowPreferences(prev => !prev)}
                  >
                    <SlidersIcon size={13} />
                    <span>Filter</span>
                  </button>
                </div>

                <div className="notif-toolbar-right">
                  {notifications.length > 0 && unreadCount > 0 && (
                    <button
                      type="button"
                      className="notif-toolbar-btn"
                      title="Mark all as read"
                      onClick={handleMarkAllRead}
                    >
                      <CheckIcon size={13} />
                      <span>Read all</span>
                    </button>
                  )}
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      className="notif-toolbar-btn danger"
                      title="Clear all updates"
                      onClick={handleClearAll}
                    >
                      <TrashIcon size={13} />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Notification Preferences Panel */}
            {showPreferences && (
              <div className="notif-prefs-panel animate-fade-in">
                <div className="notif-prefs-header">
                  <div className="notif-prefs-title">
                    <SlidersIcon size={16} />
                    <strong>Notification Preferences</strong>
                  </div>
                  <button
                    type="button"
                    className="notif-prefs-close"
                    onClick={() => setShowPreferences(false)}
                    title="Close preferences"
                  >
                    <XIcon size={14} />
                  </button>
                </div>

                <p className="notif-prefs-subtitle">
                  Configure browser notifications and data alert categories:
                </p>

                {/* Master Mute Toggle Banner */}
                <div className="notif-pref-mute-banner" onClick={handleToggleMute}>
                  <div className="notif-pref-mute-info">
                    {muted ? <BellOffIcon size={18} style={{ color: '#f59e0b' }} /> : <BellIcon size={18} />}
                    <div>
                      <strong>{muted ? 'Browser Notifications Muted' : 'Browser Notifications Active'}</strong>
                      <span>{muted ? 'Browser push alerts paused. Workspace records remain saved.' : 'Browser push alerts are enabled for selected categories.'}</span>
                    </div>
                  </div>
                  <div className={`notif-toggle-switch ${muted ? 'on' : ''}`}>
                    <span className="notif-toggle-knob" />
                  </div>
                </div>

                {/* Categories Checkboxes */}
                <div className="notif-categories-list">
                  {NOTIFICATION_CATEGORIES.map(cat => {
                    const Icon = cat.icon;
                    const isChecked = categories[cat.key] !== false;
                    return (
                      <label
                        key={cat.key}
                        className={`notif-category-checkbox-row ${isChecked ? 'checked' : ''} ${muted ? 'disabled' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          disabled={muted}
                          onChange={() => handleToggleCategory(cat.key)}
                        />
                        <div className="notif-cat-icon-wrap">
                          <Icon size={15} />
                        </div>
                        <div className="notif-cat-details">
                          <span className="notif-cat-name">{cat.label}</span>
                          <span className="notif-cat-desc">{cat.description}</span>
                        </div>
                      </label>
                    );
                  })}
                </div>

                {/* Footer Quick Presets */}
                <div className="notif-prefs-footer">
                  <div className="notif-prefs-presets">
                    <button
                      type="button"
                      className="notif-mini-btn"
                      disabled={muted}
                      onClick={() => handleSetAllCategories(true)}
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      className="notif-mini-btn"
                      disabled={muted}
                      onClick={() => handleSetAllCategories(false)}
                    >
                      Clear All
                    </button>
                  </div>
                  <button
                    type="button"
                    className="notif-done-btn"
                    onClick={() => setShowPreferences(false)}
                  >
                    Done
                  </button>
                </div>
              </div>
            )}

            {/* Notification Items List */}
            <div className="notif-drawer-body">
              {muted && (
                <div className="notif-muted-callout animate-fade-in">
                  <BellOffIcon size={16} />
                  <div style={{ flex: 1 }}>
                    <strong>Browser Notifications Muted</strong>
                    <p>Browser popups and sound alerts are silenced. Workspace updates are still recorded below.</p>
                  </div>
                  <button
                    type="button"
                    className="notif-unmute-pill-btn"
                    onClick={handleToggleMute}
                  >
                    Unmute
                  </button>
                </div>
              )}

              {loading ? (
                <div className="notif-loading-list">
                  {[1, 2, 3, 4].map(idx => (
                    <div key={idx} className="notif-skeleton-item">
                      <SkeletonBox width="28px" height="28px" borderRadius="8px" />
                      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <SkeletonBox width="60%" height="14px" />
                        <SkeletonBox width="90%" height="12px" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : notifications.length === 0 ? (
                <div className="notif-empty-state">
                  <div className="notif-empty-icon">{muted ? '🔕' : '🔔'}</div>
                  <h4>{muted ? 'Notifications are Muted' : 'All caught up!'}</h4>
                  <p>
                    {muted
                      ? 'Alerts are silenced while notifications are muted.'
                      : 'Recent updates to your tasks, lists, notes, journal, and CRM pipeline will appear here in real time.'}
                  </p>
                  <button
                    type="button"
                    className="btn secondary sm"
                    style={{ marginTop: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    onClick={() => setShowPreferences(true)}
                  >
                    <SlidersIcon size={14} />
                    <span>Notification Preferences</span>
                  </button>
                </div>
              ) : (
                <div className="notif-list">
                  {notifications.map(n => (
                    <div
                      key={n._id}
                      className={`notif-item ${!n.read ? 'unread' : ''}`}
                      onClick={() => !n.read && handleMarkRead(n._id)}
                    >
                      <div className="notif-item-left">
                        {getTypeIcon(n.type)}
                      </div>
                      <div className="notif-item-content">
                        <div className="notif-item-header">
                          <span className="notif-item-title">{n.title}</span>
                          <span className="notif-item-time">{timeAgo(n.createdAt)}</span>
                        </div>
                        <p className="notif-item-body">{n.body}</p>
                      </div>
                      <button
                        type="button"
                        className="notif-item-delete"
                        title="Remove update"
                        onClick={e => handleDelete(e, n._id)}
                      >
                        <TrashIcon size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
