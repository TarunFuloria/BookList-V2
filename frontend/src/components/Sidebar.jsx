import { useState, useRef, useEffect } from 'react';
import Sortable from 'sortablejs';
import { useApp } from '../context/AppContext';
import { authAPI, getClientPublicIp } from '../services/api';
import { ACCENTS, uid, reorderSubset, PLANS, LABELS, crmMatches, ymd } from '../utils/constants';
import { getListPath } from '../utils/router';
import {
  PlusIcon, StarIcon, GripIcon, PanelIcon, ListPlusIcon, NotePlusIcon,
  ListsIcon, NotesIcon, GearIcon, SunIcon, MoonIcon, MonitorIcon,
  LogoutIcon, ShieldIcon, CameraIcon, EyeIcon, UsersIcon, CrmIcon, JournalIcon, HabitIcon, ArchetypeIcon, MailIcon,
  KeyIcon, PinIcon, XIcon, CheckIcon, SmartphoneIcon, DevicesIcon, SpinnerIcon, BellIcon,
  BookmarkIcon
} from './Icons';
import { mmdd, today0, jHas, moodName } from './JournalView';
import { hbMonday, hbAdd, hbDue, hbDone, hbStats, hbStreak } from '../utils/habits';
import { OnlinePresenceModal } from './OnlinePresenceModal';
import { SessionsSkeleton } from './Skeletons';
import { NotificationNavButton } from './NotificationCenter';

const timeAgo = (date) => {
  if (!date) return 'recently';
  const d = new Date(date);
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

export const Sidebar = () => {
  const {
    board, updateBoard, ui, setUi, session, setSession, signOut,
    accent, setAccent, theme, setTheme,
    collapsed, setCollapsed, photo, savePhoto, removePhoto,
    showToast,
    crmMembers, crmFilter, setCrmFilter, isCrmAllowed,
    journalYears, journalViewMode, setJournalViewMode, setJournalCenter, setJournalMonth,
    bookmarks, saveBookmarks, createBookmarkPage,
    habitsData, addHabit, reorderHabits, setHabitEditId,
    navigate, openPrivacyPolicy, foldMode,
    sidebarWidth, setSidebarWidth, setSidebarWidthState,
    onlineUsers, isWsConnected
  } = useApp();

  const isAdmin = session?.role === 'admin';

  // Sidebar drag to resize
  const [isDragging, setIsDragging] = useState(false);

  const handlePointerDown = (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();

    try {
      e.target.setPointerCapture(e.pointerId);
    } catch {}

    setIsDragging(true);
    document.body.classList.add('is-resizing-sidebar');

    const getBounds = () => {
      const winW = window.innerWidth;
      if (winW <= 600) {
        return {
          minW: Math.min(280, winW - 60),
          maxW: Math.min(Math.round(winW * 0.88), 480)
        };
      }
      return {
        minW: 280,
        maxW: Math.max(540, Math.min(680, Math.round(winW * 0.75)))
      };
    };

    // Persist the last dragged width (more reliable than pointerup clientX)
    let lastWidth = sidebarWidth;

    const onPointerMove = (moveEvent) => {
      moveEvent.preventDefault();
      const { minW, maxW } = getBounds();
      const targetWidth = Math.max(minW, Math.min(Math.round(moveEvent.clientX), maxW));
      lastWidth = targetWidth;
      document.documentElement.style.setProperty('--sidebar-width', `${targetWidth}px`);
      setSidebarWidthState(targetWidth);
    };

    const onPointerUp = () => {
      try {
        e.target.releasePointerCapture(e.pointerId);
      } catch {}
      document.body.classList.remove('is-resizing-sidebar');
      setIsDragging(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      setSidebarWidth(lastWidth);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  const handleRailPointerDown = (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();

    try {
      e.target.setPointerCapture(e.pointerId);
    } catch {}

    document.body.classList.add('is-resizing-sidebar');
    let hasExpanded = false;
    let lastWidth = null;

    const getBounds = () => {
      const winW = window.innerWidth;
      if (winW <= 600) {
        return {
          minW: Math.min(280, winW - 60),
          maxW: Math.min(Math.round(winW * 0.88), 480)
        };
      }
      return {
        minW: 280,
        maxW: Math.max(540, Math.min(680, Math.round(winW * 0.75)))
      };
    };

    const onMove = (moveEvt) => {
      if (moveEvt.clientX >= 140) {
        if (!hasExpanded) {
          hasExpanded = true;
          setCollapsed(false);
        }
        const { minW, maxW } = getBounds();
        const targetWidth = Math.max(minW, Math.min(Math.round(moveEvt.clientX), maxW));
        lastWidth = targetWidth;
        document.documentElement.style.setProperty('--sidebar-width', `${targetWidth}px`);
        setSidebarWidthState(targetWidth);
      }
    };

    const onUp = () => {
      try {
        e.target.releasePointerCapture(e.pointerId);
      } catch {}
      document.body.classList.remove('is-resizing-sidebar');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (lastWidth != null) {
        setSidebarWidth(lastWidth);
      }
    };

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleDoubleClick = (e) => {
    e.preventDefault();
    const defaultW = foldMode === 'dual-vertical' ? 540 : 320;
    setSidebarWidth(defaultW);
    document.documentElement.style.setProperty('--sidebar-width', `${defaultW}px`);
    showToast(`Sidebar width reset to ${defaultW}px.`);
  };

  const [newListName, setNewListName] = useState('');
  const menuRef = useRef(null);
  const fileInputRef = useRef(null);

  // Recovery email editing state with mandatory OTP verification
  const [editingEmail, setEditingEmail] = useState(false);
  const [emailInput, setEmailInput] = useState(session?.email || '');
  const [emailStep, setEmailStep] = useState('input'); // 'input' | 'otp'
  const [emailOtp, setEmailOtp] = useState('');
  const [emailResendTimer, setEmailResendTimer] = useState(0);
  const [emailError, setEmailError] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);

  useEffect(() => {
    setEmailInput(session?.email || '');
  }, [session?.email]);

  useEffect(() => {
    if (emailResendTimer > 0) {
      const timer = setTimeout(() => setEmailResendTimer(prev => prev - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [emailResendTimer]);

  const handleRequestEmailOtp = async (e) => {
    if (e) e.preventDefault();
    setEmailError('');
    const cleanEmail = emailInput.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setEmailError('Please enter a valid email address.');
      return;
    }
    if (cleanEmail === (session?.email || '').toLowerCase()) {
      setEmailError('This is already your registered email.');
      return;
    }

    setSavingEmail(true);
    try {
      const res = await authAPI.requestEmailOtp(cleanEmail);
      setEmailStep('otp');
      setEmailResendTimer(60);
      showToast(res.message || `Verification code sent to ${cleanEmail}`);
    } catch (err) {
      setEmailError(err.message || 'Could not send verification code.');
    } finally {
      setSavingEmail(false);
    }
  };

  const handleVerifyEmailOtp = async (e) => {
    if (e) e.preventDefault();
    setEmailError('');
    const cleanEmail = emailInput.trim().toLowerCase();
    const cleanOtp = emailOtp.trim();

    if (!/^\d{6}$/.test(cleanOtp)) {
      setEmailError('Enter the 6-digit verification code.');
      return;
    }

    setSavingEmail(true);
    try {
      const res = await authAPI.verifyEmailOtp(cleanEmail, cleanOtp);
      if (res?.user) {
        setSession(res.user);
      }
      setEditingEmail(false);
      setEmailStep('input');
      setEmailOtp('');
      showToast('Email verified and updated successfully!');
    } catch (err) {
      setEmailError(err.message || 'Invalid or expired code.');
    } finally {
      setSavingEmail(false);
    }
  };

  const handleCancelEmailEdit = () => {
    setEditingEmail(false);
    setEmailStep('input');
    setEmailOtp('');
    setEmailError('');
    setEmailInput(session?.email || '');
  };

  // Change password / PIN modal state
  const [showChangePwModal, setShowChangePwModal] = useState(false);
  const [credentialModalType, setCredentialModalType] = useState('password'); // 'password' | 'pin'
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmNewPw, setConfirmNewPw] = useState('');
  const [changePwLoading, setChangePwLoading] = useState(false);
  const [changePwError, setChangePwError] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);

  const handleChangePassword = async (e) => {
    if (e) e.preventDefault();
    setChangePwError('');
    const isPin = credentialModalType === 'pin';

    if (!currentPw.trim()) {
      setChangePwError('Please enter your current password or PIN.');
      return;
    }

    if (isPin) {
      const cleanPin = newPw.trim();
      if (!/^\d{4}$/.test(cleanPin)) {
        setChangePwError('New PIN must be exactly 4 digits.');
        return;
      }
      if (cleanPin !== confirmNewPw.trim()) {
        setChangePwError('PINs do not match.');
        return;
      }
    } else {
      if (newPw.length < 8) {
        setChangePwError('New password must be at least 8 characters long.');
        return;
      }
      if (newPw !== confirmNewPw) {
        setChangePwError('Passwords do not match.');
        return;
      }
    }

    setChangePwLoading(true);
    try {
      const res = await authAPI.changePassword({
        currentPassword: currentPw,
        newPassword: newPw,
        isPin
      });

      if (res.token) {
        try {
          localStorage.setItem('listbook:token', res.token);
        } catch {}
      }
      if (res.user) {
        setSession(res.user);
      }

      setShowChangePwModal(false);
      setCurrentPw('');
      setNewPw('');
      setConfirmNewPw('');
      showToast(res.message || `${isPin ? 'PIN' : 'Password'} updated! All other active sessions have been terminated.`);
    } catch (err) {
      setChangePwError(err.message || `Failed to update ${isPin ? 'PIN' : 'password'}. Please check your current credentials.`);
    } finally {
      setChangePwLoading(false);
    }
  };

  // Active Sessions & Devices Modal State
  const [showSessionsModal, setShowSessionsModal] = useState(false);
  const [sessionsList, setSessionsList] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [terminatingSessionId, setTerminatingSessionId] = useState(null);
  const [detectedPublicIp, setDetectedPublicIp] = useState(null);

  const loadSessions = async () => {
    setSessionsLoading(true);
    try {
      const [res, publicIp] = await Promise.all([
        authAPI.getSessions(),
        getClientPublicIp().catch(() => null)
      ]);
      if (publicIp) setDetectedPublicIp(publicIp);
      setSessionsList(res?.sessions || []);
    } catch {
      showToast('Could not load active sessions.');
    } finally {
      setSessionsLoading(false);
    }
  };

  const formatSessionIp = (s) => {
    const raw = s.ip ? String(s.ip).replace(/^::ffff:/, '').trim() : '';
    const isLoop = !raw || raw === '127.0.0.1' || raw === '::1' || raw.startsWith('127.');
    if (isLoop) {
      if (s.isCurrent) {
        return detectedPublicIp || 'Current device';
      }
      return 'Local network';
    }
    return raw;
  };

  const handleTerminateSession = async (sessionId) => {
    setTerminatingSessionId(sessionId);
    try {
      await authAPI.terminateSession(sessionId);
      setSessionsList(prev => prev.filter(s => s.sessionId !== sessionId));
      showToast('Device session logged out successfully.');
    } catch (err) {
      showToast(err.message || 'Could not log out session.');
    } finally {
      setTerminatingSessionId(null);
    }
  };

  const handleTerminateOtherSessions = async () => {
    setTerminatingSessionId('all');
    try {
      const res = await authAPI.terminateOtherSessions();
      setSessionsList(prev => prev.filter(s => s.isCurrent));
      showToast(res.message || 'All other devices have been logged out.');
    } catch (err) {
      showToast(err.message || 'Could not log out other sessions.');
    } finally {
      setTerminatingSessionId(null);
    }
  };

  // Keep session count fresh when menu opens
  useEffect(() => {
    if (ui.menu && session) {
      authAPI.getSessions().then(res => setSessionsList(res?.sessions || [])).catch(() => {});
    }
  }, [ui.menu, session]);
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ui.menu && menuRef.current && !menuRef.current.contains(e.target) && !e.target.closest('#meBtn') && !e.target.closest('#settingsBtn')) {
        setUi(prev => ({ ...prev, menu: false }));
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [ui.menu, setUi]);

  const handleAddList = (e) => {
    e.preventDefault();
    const name = newListName.trim();
    if (!name) {
      setUi(prev => ({ ...prev, adding: false }));
      return;
    }
    const newList = { id: uid(), name, starred: false, todos: [] };
    const nextLists = [...board.lists, newList];
    updateBoard({
      lists: nextLists,
      activeId: newList.id,
      tab: 'lists'
    });
    setNewListName('');
    setUi(prev => ({ ...prev, adding: false, viewing: true, admin: false }));
    navigate(getListPath(newList, nextLists), {
      replace: false,
      state: window.innerWidth <= 960 ? { modalView: true } : undefined
    });
  };

  const handleAddNote = () => {
    const newNote = { id: uid(), title: '', starred: false };
    updateBoard({
      notes: [newNote, ...board.notes],
      activeNoteId: newNote.id,
      tab: 'notes'
    });
    setUi(prev => ({ ...prev, adding: false, viewing: true, admin: false }));
    navigate('/notes', {
      replace: window.innerWidth > 960,
      state: window.innerWidth <= 960 ? { modalView: true } : undefined
    });
  };

  const toggleStar = (e, item, kind) => {
    e.stopPropagation();
    const isList = kind === 'list' || kind === 'lists';
    const listKey = isList ? 'lists' : 'notes';
    updateBoard({
      [listKey]: board[listKey].map(x => x.id === item.id ? { ...x, starred: !x.starred } : x)
    });
  };

  // Reorder items via SortableJS
  const starredGroupRef = useRef(null);
  const othersGroupRef = useRef(null);
  const sortablesRef = useRef([]);
  const boardRef = useRef(board);
  useEffect(() => {
    boardRef.current = board;
  }, [board]);

  useEffect(() => {
    sortablesRef.current.forEach(s => s.destroy());
    sortablesRef.current = [];

    const isList = board.tab === 'lists';
    const listKey = isList ? 'lists' : 'notes';

    const opts = {
      animation: 160,
      handle: '.grip',
      delay: 180,
      delayOnTouchOnly: true,
      touchStartThreshold: 6,
      ghostClass: 'sortable-ghost',
      chosenClass: 'sortable-chosen',
      dragClass: 'sortable-drag',
      onEnd(evt) {
        const { from, oldIndex, newIndex } = evt;
        if (oldIndex == null || newIndex == null || oldIndex === newIndex) return;

        // 1. Capture new order of IDs from the DOM before revert
        const ids = Array.from(from.children).map(c => c.dataset.id).filter(Boolean);

        // 2. Revert DOM mutation so React can cleanly reconcile without VDOM desync
        const item = evt.item;
        const targetNode = from.children[oldIndex > newIndex ? oldIndex + 1 : oldIndex];
        from.insertBefore(item, targetNode || null);

        // 3. Update React board state
        const currentArr = boardRef.current[listKey];
        const reordered = reorderSubset(currentArr, ids);
        updateBoard({ [listKey]: reordered });
      }
    };

    if (starredGroupRef.current) {
      sortablesRef.current.push(Sortable.create(starredGroupRef.current, opts));
    }
    if (othersGroupRef.current) {
      sortablesRef.current.push(Sortable.create(othersGroupRef.current, opts));
    }

    return () => {
      sortablesRef.current.forEach(s => s.destroy());
      sortablesRef.current = [];
    };
  }, [board.tab, board.lists, board.notes, updateBoard]);

  const handlePhotoUpload = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file || !file.type.startsWith('image/')) {
      showToast('Please choose an image file (JPG, PNG, WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 192;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const m = Math.min(img.width, img.height);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        savePhoto(dataUrl);
        showToast('Profile photo updated.');
        setUi(prev => ({ ...prev, menu: false }));
        if (e.target) e.target.value = '';
      };
      img.onerror = () => {
        showToast("Couldn't read image file.");
        if (e.target) e.target.value = '';
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const renderAvatar = (cls = "", withStatus = false) => {
    return (
      <span className="person-avatar-wrap" style={{ display: 'inline-flex', position: 'relative' }}>
        {photo ? (
          <span className={`avatar ${cls}`}>
            <img src={photo} alt="" />
          </span>
        ) : (
          <span className={`avatar ${cls}`}>
            {(session?.name || 'Y').trim().charAt(0).toUpperCase()}
          </span>
        )}
        {withStatus && (
          <span
            className={`status-indicator-dot ${isWsConnected ? 'online' : 'offline'}`}
            title={isWsConnected ? "Online now" : "Connecting…"}
          />
        )}
      </span>
    );
  };

  const renderItems = (items, kind) => {
    const starred = items.filter(x => x.starred);
    const others = items.filter(x => !x.starred);
    const isList = kind === 'list' || kind === 'lists';

    const renderItemRow = (item) => {
      const isActive = isList ? board.activeId === item.id : board.activeNoteId === item.id;
      const openCount = isList ? item.todos.filter(t => !t.done).length : 0;
      const label = isList ? item.name : (item.title || 'Untitled note');

      return (
        <div
          key={item.id}
          className={`list-row ${isActive ? 'active' : ''}`}
          data-id={item.id}
          onClick={() => {
            updateBoard({
              [isList ? 'activeId' : 'activeNoteId']: item.id,
              tab: isList ? 'lists' : 'notes'
            });
            setUi(prev => ({ ...prev, viewing: true, drawer: false, admin: false, confirm: false, sharing: false, publishing: false }));
            const path = isList ? getListPath(item, board.lists) : '/notes';
            // Keep modalView in history so mobile popstate sync doesn't instantly close the detail pane
            navigate(path, {
              replace: isList ? false : window.innerWidth > 960,
              state: window.innerWidth <= 960 ? { modalView: true } : undefined
            });
          }}
        >
          <span className="grip" aria-hidden="true" title="Drag to reorder"><GripIcon /></span>
          <button className="list-open" type="button">
            <span className={`list-name ${!isList && !item.title ? 'untitled' : ''}`}>
              {label}
            </span>
            {item.shared && (
              <span
                className="share-mark"
                title={item.shared.mode === 'view' && !item.shared.own ? 'Shared with you · view only' : item.shared.own ? 'Shared by you' : 'Shared with you'}
              >
                {item.shared.mode === 'view' && !item.shared.own ? <EyeIcon size={14} /> : <UsersIcon size={14} />}
              </span>
            )}
            {isList && openCount > 0 && <span className="count">{openCount}</span>}
          </button>
          <button
            className={`icon-btn star-btn ${item.starred ? 'on' : ''}`}
            onClick={(e) => toggleStar(e, item, kind)}
            type="button"
            aria-label={item.starred ? 'Unstar' : 'Star'}
          >
            <StarIcon filled={item.starred} />
          </button>
        </div>
      );
    };

    return (
      <>
        {starred.length > 0 && <div className="sec-label">Starred</div>}
        {starred.length > 0 && (
          <div className="group" ref={starredGroupRef}>
            {starred.map(item => renderItemRow(item))}
          </div>
        )}
        {starred.length > 0 && others.length > 0 && (
          <div className="sec-label">{isList ? 'Lists' : 'Notes'}</div>
        )}
        {others.length > 0 && (
          <div className="group" ref={othersGroupRef}>
            {others.map(item => renderItemRow(item))}
          </div>
        )}
        {items.length === 0 && (
          <p className="side-empty">
            {isList
              ? 'No lists yet. Tap the new-list icon above.'
              : 'No notes yet. Tap the new-note icon above to write your first one.'}
          </p>
        )}
      </>
    );
  };

  const menuDropdown = ui.menu && (
    <div className="menu" id="menu" ref={menuRef} role="menu">
      <div className="menu-profile">
        <label className="photo-pick" htmlFor="sidebarPhotoInput" title="Change profile photo">
          {renderAvatar('lg')}
          <span className="cam"><CameraIcon /></span>
        </label>
        <div className="me-text">
          <span className="me-name">{session?.name || 'You'}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginTop: '2px' }}>
            {session?.username && (
              <span style={{ fontSize: '.8rem', color: 'var(--muted)' }}>@{session.username}</span>
            )}
            {isAdmin ? (
              <button
                type="button"
                className="presence-banner-pill"
                onClick={() => setUi(prev => ({ ...prev, menu: false, onlineModal: true }))}
                title="Click to view who is online"
                style={{ cursor: 'pointer', border: 'none' }}
              >
                <span className={`live-pulse-dot ${isWsConnected ? 'online' : 'offline'}`} />
                {isWsConnected ? 'Online' : 'Connecting…'}
              </button>
            ) : (
              <span
                className="presence-banner-pill"
                title={isWsConnected ? 'Connected' : 'Connecting…'}
                style={{ cursor: 'default' }}
              >
                <span className={`live-pulse-dot ${isWsConnected ? 'online' : 'offline'}`} />
                {isWsConnected ? 'Online' : 'Connecting…'}
              </span>
            )}
          </div>
          <span className="photo-actions">
            <label className="text-btn" htmlFor="sidebarPhotoInput">
              {photo ? 'Change photo' : 'Add photo'}
            </label>
            {photo && (
              <button
                type="button"
                className="text-btn muted"
                onClick={() => { removePhoto(); setUi(prev => ({ ...prev, menu: false })); }}
              >
                Remove
              </button>
            )}
          </span>
        </div>
        <input
          type="file"
          id="sidebarPhotoInput"
          ref={fileInputRef}
          accept="image/*"
          hidden
          onChange={handlePhotoUpload}
        />
      </div>

      {/* Recovery Email Box */}
      <div style={{ padding: '8px 12px 10px', background: 'var(--soft)', borderRadius: '12px', margin: '4px 10px 8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '4px' }}>
          <span style={{ fontSize: '.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <MailIcon size={13} /> Recovery Email
          </span>
          {!editingEmail && (
            <button
              type="button"
              className="text-btn"
              style={{ fontSize: '.8rem' }}
              onClick={() => {
                setEditingEmail(true);
                setEmailStep('input');
                setEmailError('');
                setEmailOtp('');
                setEmailInput(session?.email || '');
              }}
            >
              {session?.email ? 'Change' : 'Add'}
            </button>
          )}
        </div>
        {editingEmail ? (
          emailStep === 'input' ? (
            <form onSubmit={handleRequestEmailOtp} style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
              <input
                type="email"
                className="input"
                style={{ fontSize: '.88rem', padding: '6px 10px' }}
                placeholder="new@email.com"
                value={emailInput}
                onChange={e => { setEmailInput(e.target.value); setEmailError(''); }}
                autoFocus
                disabled={savingEmail}
              />
              {emailError && <div style={{ fontSize: '.76rem', color: '#ef4444', marginTop: '1px' }}>{emailError}</div>}
              <div style={{ display: 'flex', gap: '6px', marginTop: '2px' }}>
                <button
                  type="submit"
                  className="pill ink"
                  style={{ fontSize: '.78rem', padding: '3px 9px' }}
                  disabled={savingEmail}
                >
                  {savingEmail ? 'Sending code…' : 'Send OTP'}
                </button>
                <button
                  type="button"
                  className="pill plain"
                  style={{ fontSize: '.78rem', padding: '3px 8px' }}
                  onClick={handleCancelEmailEdit}
                  disabled={savingEmail}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleVerifyEmailOtp} style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
              <div style={{ fontSize: '.78rem', color: 'var(--muted)' }}>
                Enter 6-digit code sent to <b style={{ color: 'var(--ink)' }}>{emailInput}</b>:
              </div>
              <input
                type="text"
                className="input mono"
                style={{ fontSize: '.95rem', padding: '6px 10px', letterSpacing: '4px', textAlign: 'center', fontWeight: 'bold' }}
                placeholder="123456"
                maxLength={6}
                inputMode="numeric"
                value={emailOtp}
                onChange={e => { setEmailOtp(e.target.value.replace(/\D/g, '').slice(0, 6)); setEmailError(''); }}
                autoFocus
                disabled={savingEmail}
              />
              {emailError && <div style={{ fontSize: '.76rem', color: '#ef4444', marginTop: '1px' }}>{emailError}</div>}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginTop: '2px' }}>
                <button
                  type="submit"
                  className="pill ink"
                  style={{ fontSize: '.78rem', padding: '3px 9px' }}
                  disabled={savingEmail || emailOtp.length < 6}
                >
                  {savingEmail ? 'Verifying…' : 'Verify & Save'}
                </button>
                {emailResendTimer > 0 ? (
                  <span style={{ fontSize: '.74rem', color: 'var(--muted)' }}>
                    Resend in {emailResendTimer}s
                  </span>
                ) : (
                  <button
                    type="button"
                    className="text-btn"
                    style={{ fontSize: '.76rem' }}
                    onClick={handleRequestEmailOtp}
                    disabled={savingEmail}
                  >
                    Resend
                  </button>
                )}
                <button
                  type="button"
                  className="pill plain"
                  style={{ fontSize: '.78rem', padding: '3px 8px' }}
                  onClick={() => setEmailStep('input')}
                  disabled={savingEmail}
                >
                  Edit
                </button>
              </div>
            </form>
          )
        ) : (
          <div style={{ fontSize: '.88rem', color: session?.email ? 'var(--ink)' : 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={session?.email || ''}>
            {session?.email || 'None (needed for OTP reset)'}
          </div>
        )}
      </div>

      <div className="menu-sep"></div>
      <div className="menu-label">Theme colour</div>
      <div className="accent-row">
        {Object.entries(ACCENTS).map(([k, a]) => (
          <button
            key={k}
            type="button"
            className={`accent-sw ${k === accent ? 'on' : ''}`}
            title={a.name}
            aria-label={a.name}
            style={{ '--sw-l': a.l, '--sw-d': a.d }}
            onClick={() => setAccent(k)}
          />
        ))}
      </div>

      <div className="menu-label">Appearance</div>
      <div className="seg">
        <button
          type="button"
          className={theme === 'auto' ? 'on' : ''}
          title="Match device"
          aria-label="Match device theme"
          onClick={() => setTheme('auto')}
        >
          <MonitorIcon />
        </button>
        <button
          type="button"
          className={theme === 'light' ? 'on' : ''}
          title="Light"
          aria-label="Light theme"
          onClick={() => setTheme('light')}
        >
          <SunIcon />
        </button>
        <button
          type="button"
          className={theme === 'dark' ? 'on' : ''}
          title="Dark"
          aria-label="Dark theme"
          onClick={() => setTheme('dark')}
        >
          <MoonIcon />
        </button>
      </div>

      {isAdmin && (
        <>
          <div className="menu-sep"></div>
          {/* <button
            type="button"
            className="menu-item"
            onClick={() => {
              setUi(prev => ({ ...prev, menu: false, onlineModal: true }));
            }}
          >
            <UsersIcon /> Who's Online
            <span className="online-badge-count">
              <span className="live-pulse-dot" style={{ width: 6, height: 6 }} />
              {onlineUsers.size || 1} online
            </span>
          </button> */}
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              setUi(prev => ({ ...prev, menu: false, admin: true, viewing: true }));
              navigate('/admin');
            }}
          >
            <ShieldIcon /> Admin · People
          </button>
        </>
      )}
      <button
        type="button"
        className="menu-item"
        onClick={() => {
          setUi(prev => ({ ...prev, menu: false }));
          setCredentialModalType('password');
          setCurrentPw('');
          setNewPw('');
          setConfirmNewPw('');
          setChangePwError('');
          setShowChangePwModal(true);
        }}
      >
        <KeyIcon /> Change Password
      </button>
      <button
        type="button"
        className="menu-item"
        onClick={() => {
          setUi(prev => ({ ...prev, menu: false }));
          setCredentialModalType('pin');
          setCurrentPw('');
          setNewPw('');
          setConfirmNewPw('');
          setChangePwError('');
          setShowChangePwModal(true);
        }}
      >
        <PinIcon /> {session?.hasPin || session?.authType === 'pin' ? 'Change 4-Digit PIN' : 'Add 4-Digit PIN'}
      </button>
      <button
        type="button"
        className="menu-item"
        onClick={() => {
          setUi(prev => ({ ...prev, menu: false }));
          setShowSessionsModal(true);
          loadSessions();
        }}
      >
        <DevicesIcon /> Active Devices & Sessions
        {sessionsList.length > 1 && (
          <span className="online-badge-count" style={{ background: 'color-mix(in srgb, var(--accent) 15%, transparent)', color: 'var(--accent)' }}>
            {sessionsList.length} active
          </span>
        )}
      </button>
      <button
        type="button"
        className="menu-item"
        onClick={() => {
          setUi(prev => ({ ...prev, menu: false }));
          openPrivacyPolicy('view');
        }}
      >
        <ShieldIcon /> Privacy Policy (DPDP)
      </button>
      <button
        type="button"
        className="menu-item"
        onClick={() => {
          setUi(prev => ({ ...prev, menu: false }));
          signOut();
        }}
      >
        <LogoutIcon /> Sign out
      </button>
    </div>
  );

  const renderCrmSide = () => {
    const all = crmMembers || [];
    const count = fl => all.filter(m => crmMatches(m, fl)).length;

    const row = (fl, label, n, warn, sub) => {
      const on = crmFilter.kind === fl.kind &&
        (fl.kind !== "plan" || crmFilter.plan === fl.plan) &&
        (fl.kind !== "label" || crmFilter.label === fl.label);

      return (
        <button
          key={fl.kind + (fl.plan || '') + (fl.label || '')}
          type="button"
          className={`crm-filter ${on ? 'active' : ''} ${fl.label && fl.label !== 'none' ? `lf lbl-${fl.label}` : ''}`}
          onClick={() => {
            if (fl.kind === 'plan') {
              setCrmFilter({ kind: 'plan', plan: fl.plan });
            } else if (fl.kind === 'label') {
              setCrmFilter({ kind: 'label', label: fl.label });
            } else {
              setCrmFilter({ kind: fl.kind });
            }
            setUi(prev => ({ ...prev, viewing: true, drawer: false }));
            if (window.innerWidth <= 960) {
              navigate('/crm', { state: { modalView: true } });
            }
          }}
        >
          {fl.label && fl.label !== 'none' && LABELS[fl.label] && (
            <span className="lf-ic">
              <ArchetypeIcon label={fl.label} size={18} />
            </span>
          )}
          <span className="list-name">
            {label}
            {sub && <small className="lf-sub">{sub}</small>}
          </span>
          <span className={`count ${warn && n ? 'warn' : ''}`}>{n}</span>
        </button>
      );
    };

    return (
      <>
        {row({ kind: 'all' }, 'All members', all.length)}
        {row({ kind: 'expiring' }, 'Expiring in 30 days', count({ kind: 'expiring' }), true)}
        {row({ kind: 'due' }, 'Follow-ups due', count({ kind: 'due' }), true)}
        {row({ kind: 'expired' }, 'Expired', count({ kind: 'expired' }), true)}
        <div className="sec-label">Labels</div>
        {Object.entries(LABELS).map(([k, L]) =>
          row({ kind: 'label', label: k }, L.avatar, count({ kind: 'label', label: k }), false, `${L.name} · ${L.stage}`)
        )}
        {row({ kind: 'label', label: 'none' }, 'No label', count({ kind: 'label', label: 'none' }))}
        <div className="sec-label">Plans</div>
        {PLANS.map(p => row({ kind: 'plan', plan: p }, p, count({ kind: 'plan', plan: p })))}
      </>
    );
  };

  const renderJournalSide = () => {
    const t = today0();
    const curYear = t.getFullYear();
    const curYearEntries = journalYears[curYear]?.entries || {};
    const prefix = mmdd(t).slice(0, 2);
    const monthCount = Object.entries(curYearEntries).filter(([k, v]) => k.startsWith(prefix) && jHas(v)).length;
    const yearCount = Object.values(curYearEntries).filter(jHas).length;

    // Calculate streak
    let streak = 0;
    const checkDate = today0();
    const getE = (d) => {
      const y = d.getFullYear();
      const k = mmdd(d);
      return journalYears[y]?.entries?.[k];
    };
    if (!jHas(getE(checkDate))) {
      checkDate.setDate(checkDate.getDate() - 1);
    }
    while (streak < 3660 && jHas(getE(checkDate))) {
      streak++;
      checkDate.setDate(checkDate.getDate() - 1);
    }

    // Last year same day
    const lastYear = curYear - 1;
    const todayKey = mmdd(t);
    const ly = journalYears[lastYear]?.entries?.[todayKey] || { t: '', img: '', mood: '' };

    return (
      <>
        <button
          type="button"
          className={`crm-filter ${journalViewMode === 'range' ? 'active' : ''}`}
          onClick={() => {
            setJournalViewMode('range');
            setJournalCenter(null);
            setUi(prev => ({ ...prev, viewing: true, drawer: false }));
          }}
        >
          <span className="list-name">Around today</span>
        </button>
        <button
          type="button"
          className={`crm-filter ${journalViewMode === 'month' ? 'active' : ''}`}
          onClick={() => {
            setJournalViewMode('month');
            setJournalMonth(null);
            setUi(prev => ({ ...prev, viewing: true, drawer: false }));
          }}
        >
          <span className="list-name">This month</span>
        </button>

        <div className="sec-label">At a glance</div>
        <div className="j-stats">
          <div>
            <b>{streak}</b>
            <span>day streak</span>
          </div>
          <div>
            <b>{monthCount}</b>
            <span>this month</span>
          </div>
          <div>
            <b>{yearCount}</b>
            <span>this year</span>
          </div>
        </div>

        <div className="sec-label">On this day, {lastYear}</div>
        <div className={`j-otd ${jHas(ly) ? '' : 'muted'}`}>
          {ly.img && (
            <div className="j-otd-img">
              <img src={ly.img} alt="" />
            </div>
          )}
          <p>
            {ly.mood && (
              <span className="j-otd-mood" title={moodName(ly.mood)}>
                {ly.mood}
              </span>
            )}{' '}
            {jHas(ly) ? (ly.t || '') : 'Nothing written on this day last year.'}
          </p>
        </div>
      </>
    );
  };

  // ----------------------------------------------------
  // BOOKMARKS SIDEBAR
  // ----------------------------------------------------
  const [newBmPageName, setNewBmPageName] = useState('');
  const bmSideGroupRef = useRef(null);

  useEffect(() => {
    if (board.tab !== 'bookmarks' || !bmSideGroupRef.current) return;
    const sortable = Sortable.create(bmSideGroupRef.current, {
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

        saveBookmarks(prev => {
          const ownPages = (prev.pages || []).filter(p => !p.ref);
          const others = (prev.pages || []).filter(p => p.ref);
          const reorderedOwn = reorderSubset(ownPages, ids);
          return {
            ...prev,
            pages: [...reorderedOwn, ...others]
          };
        });
      }
    });
    return () => {
      sortable.destroy();
    };
  }, [board.tab, bookmarks?.pages, saveBookmarks]);

  const handleCreateBmPage = (e) => {
    e.preventDefault();
    const name = newBmPageName.trim();
    if (!name) return;
    createBookmarkPage(name);
    setNewBmPageName('');
    setUi(prev => ({ ...prev, viewing: true, drawer: false }));
    navigate('/bookmarks', {
      replace: window.innerWidth > 960,
      state: window.innerWidth <= 960 ? { modalView: true } : undefined
    });
  };

  const renderBookmarksSide = () => {
    const pages = bookmarks?.pages || [];
    const activePageId = bookmarks?.active;
    const sharedMap = bookmarks?.shared || {};

    const ownPages = pages.filter(p => !p.ref);
    const sharedPages = pages.filter(p => p.ref);

    const renderPageRow = (p, canDrag) => {
      const isActive = p.id === activePageId;
      const sh = p.ref ? sharedMap[p.ref] : null;
      const widgets = p.widgets || (sh ? sh.widgets : []);
      const linkCount = (widgets || []).reduce((sum, w) => sum + (w.links || []).length, 0);
      const displayName = p.name || (sh ? sh.name : 'Untitled');

      return (
        <div
          key={p.id}
          className={`list-row ${isActive ? 'active' : ''}`}
          data-id={p.id}
          onClick={() => {
            saveBookmarks(prev => ({ ...prev, active: p.id }));
            setUi(prev => ({ ...prev, viewing: true, drawer: false }));
            navigate('/bookmarks', {
              replace: window.innerWidth > 960,
              state: window.innerWidth <= 960 ? { modalView: true } : undefined
            });
          }}
        >
          {canDrag ? (
            <span className="grip" aria-hidden="true" title="Drag to reorder"><GripIcon /></span>
          ) : (
            <span className="grip" aria-hidden="true" style={{ visibility: 'hidden' }}><GripIcon /></span>
          )}
          <button className="list-open" type="button">
            <span className="list-name">{displayName}</span>
            {p.ref && <span className="share-mark" title="Shared"><UsersIcon size={14} /></span>}
            <span className="count">{linkCount}</span>
          </button>
        </div>
      );
    };

    return (
      <>
        <div className="sec-label">Pages</div>
        <div className="group" id="bmSidePages" ref={bmSideGroupRef}>
          {ownPages.map(p => renderPageRow(p, true))}
        </div>
        <form className="bm-newpage" onSubmit={handleCreateBmPage} autoComplete="off">
          <input
            className="input"
            id="bmNewPageName"
            placeholder="New page"
            maxLength={60}
            value={newBmPageName}
            onChange={e => setNewBmPageName(e.target.value)}
            aria-label="New page name"
          />
          <button className="send" type="submit" aria-label="Add page">
            <PlusIcon />
          </button>
        </form>
        {sharedPages.length > 0 && (
          <>
            <div className="sec-label">Shared with you</div>
            <div className="group">
              {sharedPages.map(p => renderPageRow(p, false))}
            </div>
          </>
        )}
      </>
    );
  };

  // ----------------------------------------------------
  // HABITS SIDEBAR
  // ----------------------------------------------------
  const [newSideHabitName, setNewSideHabitName] = useState('');
  const hbSideListRef = useRef(null);
  const hbSideInputRef = useRef(null);

  useEffect(() => {
    if (board.tab !== 'habits' || !hbSideListRef.current || (habitsData?.habits?.length || 0) <= 1) return;
    const sortable = Sortable.create(hbSideListRef.current, {
      animation: 160,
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
        reorderHabits(ids);
      }
    });
    return () => {
      try { sortable.destroy(); } catch {}
    };
  }, [board.tab, habitsData?.habits?.length, reorderHabits]);

  const handleCreateSideHabit = (e) => {
    e.preventDefault();
    if (!addHabit(newSideHabitName)) {
      hbSideInputRef.current?.focus();
      return;
    }
    setNewSideHabitName('');
    hbSideInputRef.current?.focus();
  };

  const renderHabitsSide = () => {
    if (!habitsData) {
      return <p className="side-empty">Loading your habits…</p>;
    }
    const m = hbMonday(0);
    const t = today0();
    const st = hbStats(habitsData, m);
    const habits = habitsData.habits || [];

    return (
      <>
        <button
          type="button"
          className="crm-filter active"
          onClick={() => {
            setUi(prev => ({ ...prev, viewing: true, drawer: false }));
            if (window.innerWidth <= 960) {
              navigate('/habits', { state: { modalView: true } });
            }
          }}
        >
          <span className="hb-em"><HabitIcon /></span>
          <span className="list-name">Weekly dashboard</span>
          <span className="count">{st.pct == null ? '' : `${st.pct}%`}</span>
        </button>

        <div className="sec-label">Habits</div>
        <div className="group" id="hbSideList" ref={hbSideListRef}>
          {habits.length > 0 ? habits.map((h) => {
            const s = hbStreak(habitsData, h);
            let dueWk = 0;
            let doneWk = 0;
            for (let i = 0; i < 7; i++) {
              const d = hbAdd(m, i);
              if (d <= t && hbDue(h, d)) {
                dueWk++;
                if (hbDone(habitsData, h, ymd(d))) doneWk++;
              }
            }
            return (
              <div key={h.id} className="list-row hb-side-row" data-id={h.id}>
                <span className="grip" aria-hidden="true" title="Drag to reorder">
                  <GripIcon />
                </span>
                <button
                  type="button"
                  className="list-open"
                  title="Edit habit"
                  onClick={() => {
                    if (window.matchMedia('(max-width:760px)').matches) {
                      setUi(prev => ({ ...prev, viewing: true, drawer: false }));
                      navigate('/habits', { state: { modalView: true } });
                    } else {
                      setHabitEditId(h.id);
                    }
                  }}
                >
                  <span className="hb-em">{h.emoji}</span>
                  <span className="list-name">{h.name}</span>
                  <span className="count">
                    {s > 1 && (
                      <>
                        <span className="hb-streak" title={`${s}-day streak`}>🔥{s}</span>{' '}
                      </>
                    )}
                    {doneWk}/{dueWk}
                  </span>
                </button>
              </div>
            );
          }) : (
            <p className="side-empty">No habits yet. Add your first one below.</p>
          )}
        </div>

        <form className="bm-newpage" id="hbNewSide" onSubmit={handleCreateSideHabit} autoComplete="off">
          <input
            ref={hbSideInputRef}
            className="input"
            id="hbNewSideName"
            placeholder="New habit"
            maxLength={60}
            aria-label="New habit name"
            value={newSideHabitName}
            onChange={(e) => setNewSideHabitName(e.target.value)}
          />
          <button className="send" type="submit" aria-label="Add habit">
            <PlusIcon />
          </button>
        </form>
      </>
    );
  };

  // Collapsed rail view (not used on dual-screen Surface Duo, where Screen 1 is dedicated to sidebar)
  if (collapsed && foldMode !== 'dual-vertical') {
    return (
      <aside className="side rail">
        <button
          type="button"
          className="hbtn"
          id="collapse"
          title="Expand sidebar"
          aria-label="Expand sidebar"
          onClick={() => setCollapsed(false)}
        >
          <PanelIcon />
        </button>
        <button
          type="button"
          className="hbtn add"
          title="New list"
          aria-label="New list"
          onClick={() => {
            setCollapsed(false);
            setUi(prev => ({ ...prev, adding: true, admin: false }));
          }}
        >
          <ListPlusIcon />
        </button>
        <button
          type="button"
          className="hbtn add"
          title="New note"
          aria-label="New note"
          onClick={handleAddNote}
        >
          <NotePlusIcon />
        </button>
        <span className="rail-sep"></span>
        <button
          type="button"
          className={`hbtn ${board.tab === 'lists' && !ui.admin ? 'on' : ''}`}
          title="Lists"
          aria-label="Lists"
          onClick={() => {
            updateBoard({ tab: 'lists' });
            setUi(prev => ({ ...prev, admin: false }));
            const activeListObj = board.lists.find(l => l.id === board.activeId) || board.lists[0];
            const listPath = (window.innerWidth > 960 && activeListObj) ? getListPath(activeListObj, board.lists) : '/lists';
            navigate(listPath, { replace: true });
          }}
        >
          <ListsIcon />
        </button>
        <button
          type="button"
          className={`hbtn ${board.tab === 'notes' && !ui.admin ? 'on' : ''}`}
          title="Notes"
          aria-label="Notes"
          onClick={() => {
            updateBoard({ tab: 'notes' });
            setUi(prev => ({ ...prev, admin: false }));
            navigate('/notes', { replace: true });
          }}
        >
          <NotesIcon />
        </button>
        <button
          type="button"
          className={`hbtn ${board.tab === 'journal' && !ui.admin ? 'on' : ''}`}
          title="Journal"
          aria-label="Journal"
          onClick={() => {
            updateBoard({ tab: 'journal' });
            setUi(prev => ({ ...prev, admin: false }));
            navigate('/journal', { replace: true });
          }}
        >
          <JournalIcon />
        </button>
        <button
          type="button"
          className={`hbtn ${board.tab === 'habits' && !ui.admin ? 'on' : ''}`}
          title="Habits"
          aria-label="Habits"
          onClick={() => {
            updateBoard({ tab: 'habits' });
            setUi(prev => ({ ...prev, admin: false }));
            navigate('/habits', { replace: true });
          }}
        >
          <HabitIcon />
        </button>
        <button
          type="button"
          className={`hbtn ${board.tab === 'bookmarks' && !ui.admin ? 'on' : ''}`}
          title="Bookmarks"
          aria-label="Bookmarks"
          onClick={() => {
            updateBoard({ tab: 'bookmarks' });
            setUi(prev => ({ ...prev, admin: false }));
            navigate('/bookmarks', { replace: true });
          }}
        >
          <BookmarkIcon />
        </button>
        {isCrmAllowed && (
          <button
            type="button"
            className={`hbtn ${board.tab === 'crm' && !ui.admin ? 'on' : ''}`}
            title="CRM"
            aria-label="CRM"
            onClick={() => {
              updateBoard({ tab: 'crm' });
              setUi(prev => ({ ...prev, admin: false }));
              navigate('/crm', { replace: true });
            }}
          >
            <CrmIcon />
          </button>
        )}
        {isAdmin && (
          <button
            type="button"
            className={`hbtn ${ui.admin ? 'on' : ''}`}
            title="Admin · People"
            aria-label="Admin page"
            onClick={() => {
              setUi(prev => ({ ...prev, admin: true, viewing: true }));
              navigate('/admin');
            }}
          >
            <ShieldIcon />
          </button>
        )}
        <NotificationNavButton className="hbtn notif-rail-btn" iconSize={20} id="railNotifBtn" />
        <span className="rail-spacer"></span>
        <button
          type="button"
          className="me"
          id="meBtn"
          title={`${session?.name || 'You'} · Settings`}
          aria-label="Profile and settings"
          onClick={() => setUi(prev => ({ ...prev, menu: !prev.menu }))}
        >
          {renderAvatar()}
        </button>
        {menuDropdown}
        <div
          className="side-resizer"
          onPointerDown={handleRailPointerDown}
          title="Drag right to expand sidebar"
          aria-label="Expand sidebar"
          role="separator"
          aria-orientation="vertical"
        />
      </aside>
    );
  }

  // Expanded sidebar view
  return (
    <aside className="side">
      <div className="side-head">
        <div className="side-top">
          <div className="side-brand">My<span>Deepwork</span></div>
          <div className="hdr">
            <button
              type="button"
              className="hbtn add"
              id="addList"
              title="New list"
              aria-label="New list"
              onClick={() => {
                updateBoard({ tab: 'lists' });
                setUi(prev => ({ ...prev, adding: !prev.adding, admin: false }));
                const activeListObj = board.lists.find(l => l.id === board.activeId) || board.lists[0];
                const listPath = (window.innerWidth > 960 && activeListObj) ? getListPath(activeListObj, board.lists) : '/lists';
                navigate(listPath, { replace: true });
              }}
            >
              <ListPlusIcon />
            </button>
            <button
              type="button"
              className="hbtn add"
              id="addNote"
              title="New note"
              aria-label="New note"
              onClick={handleAddNote}
            >
              <NotePlusIcon />
            </button>
            {isAdmin && (
              <button
                type="button"
                className={`hbtn ${ui.admin ? 'on' : ''}`}
                title="Admin · People"
                aria-label="Admin page"
                onClick={() => {
                  setUi(prev => ({ ...prev, admin: true, viewing: true }));
                  navigate('/admin');
                }}
              >
                <ShieldIcon />
              </button>
            )}
            <NotificationNavButton className="hbtn notif-header-btn" iconSize={18} id="hdrNotifBtn" />
            <button
              type="button"
              className="hbtn collapse-btn"
              id="collapse"
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              onClick={() => {
                setCollapsed(true);
                setUi(prev => ({ ...prev, viewing: true, drawer: false }));
              }}
            >
              <PanelIcon />
            </button>
          </div>
        </div>

        {ui.adding && (
          <form className="new-list" id="newListForm" onSubmit={handleAddList} autoComplete="off">
            <input
              className="input"
              id="newListName"
              placeholder="List name"
              maxLength={60}
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              autoFocus
              onBlur={() => {
                if (!newListName.trim()) {
                  setTimeout(() => setUi(prev => ({ ...prev, adding: false })), 150);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setUi(prev => ({ ...prev, adding: false }));
              }}
            />
            <button className="send" type="submit" aria-label="Create list">
              <PlusIcon />
            </button>
          </form>
        )}

        <div
          className={`tabs ${isCrmAllowed ? 'five six' : 'five'}`}
          role="tablist"
          style={{ gridTemplateColumns: `repeat(${isCrmAllowed ? 6 : 5}, minmax(0, 1fr))` }}
        >
          <button
            type="button"
            className={`tab ${board.tab === 'lists' && !ui.admin ? 'on' : ''}`}
            role="tab"
            aria-selected={board.tab === 'lists' && !ui.admin}
            title="Lists"
            aria-label="Lists"
            onClick={() => {
              updateBoard({ tab: 'lists' });
              setUi(prev => ({ ...prev, admin: false, adding: false }));
              const activeListObj = board.lists.find(l => l.id === board.activeId) || board.lists[0];
              const listPath = (window.innerWidth > 960 && activeListObj) ? getListPath(activeListObj, board.lists) : '/lists';
              navigate(listPath, { replace: true });
            }}
          >
            <ListsIcon />
            <span className="n">{board.lists.length}</span>
          </button>
          <button
            type="button"
            className={`tab ${board.tab === 'notes' && !ui.admin ? 'on' : ''}`}
            role="tab"
            aria-selected={board.tab === 'notes' && !ui.admin}
            title="Notes"
            aria-label="Notes"
            onClick={() => {
              updateBoard({ tab: 'notes' });
              setUi(prev => ({ ...prev, admin: false, adding: false }));
              navigate('/notes', { replace: true });
            }}
          >
            <NotesIcon />
            <span className="n">{board.notes.length}</span>
          </button>
          <button
            type="button"
            className={`tab ${board.tab === 'journal' && !ui.admin ? 'on' : ''}`}
            role="tab"
            aria-selected={board.tab === 'journal' && !ui.admin}
            onClick={() => {
              updateBoard({ tab: 'journal' });
              setUi(prev => ({ ...prev, admin: false, adding: false }));
              navigate('/journal', { replace: true });
            }}
            title="Journal"
            aria-label="Journal"
          >
            <JournalIcon />
          </button>
          <button
            type="button"
            className={`tab ${board.tab === 'habits' && !ui.admin ? 'on' : ''}`}
            role="tab"
            aria-selected={board.tab === 'habits' && !ui.admin}
            onClick={() => {
              updateBoard({ tab: 'habits' });
              setUi(prev => ({ ...prev, admin: false, adding: false }));
              navigate('/habits', { replace: true });
            }}
            title="Habits"
            aria-label="Habits"
          >
            <HabitIcon />
          </button>
          <button
            type="button"
            className={`tab ${board.tab === 'bookmarks' && !ui.admin ? 'on' : ''}`}
            role="tab"
            aria-selected={board.tab === 'bookmarks' && !ui.admin}
            onClick={() => {
              updateBoard({ tab: 'bookmarks' });
              setUi(prev => ({ ...prev, admin: false, adding: false }));
              navigate('/bookmarks', { replace: true });
            }}
            title="Bookmarks"
            aria-label="Bookmarks"
          >
            <BookmarkIcon />
            <span className="n">{(bookmarks?.pages || []).reduce((acc, p) => acc + (p.widgets || []).reduce((wacc, w) => wacc + (w.links || []).length, 0), 0)}</span>
          </button>
          {isCrmAllowed && (
            <button
              type="button"
              className={`tab ${board.tab === 'crm' && !ui.admin ? 'on' : ''}`}
              role="tab"
              aria-selected={board.tab === 'crm' && !ui.admin}
              title="CRM"
              aria-label="CRM"
              onClick={() => {
                updateBoard({ tab: 'crm' });
                setUi(prev => ({ ...prev, admin: false, adding: false }));
                navigate('/crm', { replace: true });
              }}
            >
              <CrmIcon />
              <span className="n">{crmMembers.length}</span>
            </button>
          )}
        </div>
      </div>

      <div className="lists">
        {board.tab === 'crm'
          ? renderCrmSide()
          : board.tab === 'journal'
          ? renderJournalSide()
          : board.tab === 'habits'
          ? renderHabitsSide()
          : board.tab === 'bookmarks'
          ? renderBookmarksSide()
          : board.tab === 'lists'
          ? renderItems(board.lists, 'lists')
          : renderItems(board.notes, 'notes')}
      </div>

      <div className="side-foot">
        <button
          type="button"
          className="me"
          id="meBtn"
          aria-label="Profile and settings"
          onClick={() => setUi(prev => ({ ...prev, menu: !prev.menu }))}
        >
          {renderAvatar('', false)}
          <span className="me-text">
            <span className="me-name">{session?.name || 'You'}</span>
            <span className="me-sub">{session?.username ? `@${session.username}` : 'Saved locally'}</span>
          </span>
        </button>
        <button
          type="button"
          className="hbtn"
          id="settingsBtn"
          title="Settings"
          aria-label="Settings"
          onClick={() => setUi(prev => ({ ...prev, menu: !prev.menu }))}
        >
          <GearIcon />
        </button>
      </div>

      {menuDropdown}

      {/* Active Sessions & Devices Modal */}
      {showSessionsModal && (
        <div
          className="modal-back"
          onClick={() => setShowSessionsModal(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="modal"
            style={{ maxWidth: '520px', width: '100%' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="modal-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'color-mix(in srgb, var(--accent) 15%, transparent)', color: 'var(--accent)', border: '1px solid color-mix(in srgb, var(--accent) 30%, transparent)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <DevicesIcon size={20} />
                </div>
                <div>
                  <h2 style={{ fontSize: '1.25rem', margin: 0, fontWeight: 700 }}>Active Devices & Sessions</h2>
                  <div style={{ fontSize: '.78rem', color: 'var(--muted)', marginTop: '2px' }}>
                    Manage signed-in devices and terminate remote sessions
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowSessionsModal(false)}
                aria-label="Close"
              >
                <XIcon />
              </button>
            </div>

            <div className="modal-body" style={{ padding: '16px 22px' }}>
              {/* Top Action Bar */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
                <div style={{ fontSize: '.88rem', color: 'var(--muted)' }}>
                  {sessionsLoading ? 'Checking active devices…' : (
                    <span>
                      You have <b style={{ color: 'var(--ink)' }}>{sessionsList.length} active session{sessionsList.length === 1 ? '' : 's'}</b>
                    </span>
                  )}
                </div>

                {sessionsList.some(s => !s.isCurrent) && (
                  <button
                    type="button"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '.82rem',
                      fontWeight: 600,
                      padding: '6px 14px',
                      background: 'rgba(239, 68, 68, 0.1)',
                      color: '#ef4444',
                      border: '1px solid rgba(239, 68, 68, 0.28)',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      transition: 'all .15s'
                    }}
                    disabled={terminatingSessionId === 'all'}
                    onClick={handleTerminateOtherSessions}
                  >
                    {terminatingSessionId === 'all' ? (
                      <>
                        <SpinnerIcon size={14} />
                        <span>Terminating…</span>
                      </>
                    ) : 'Log Out Other Devices'}
                  </button>
                )}
              </div>

              {/* Sessions List */}
              {sessionsLoading ? (
                <SessionsSkeleton count={2} />
              ) : sessionsList.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '28px 0', color: 'var(--muted)', fontSize: '.9rem' }}>
                  No active sessions found.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '380px', overflowY: 'auto' }}>
                  {sessionsList.map(s => {
                    const isMobile = s.device?.deviceType === 'mobile' || s.device?.deviceType === 'tablet';
                    return (
                      <div
                        key={s.sessionId || s.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '14px',
                          padding: '12px 16px',
                          borderRadius: '12px',
                          background: s.isCurrent ? 'color-mix(in srgb, var(--accent) 7%, var(--soft))' : 'var(--soft)',
                          border: s.isCurrent ? '1.5px solid color-mix(in srgb, var(--accent) 35%, transparent)' : '1px solid var(--border)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
                          <div style={{
                            width: '40px',
                            height: '40px',
                            borderRadius: '10px',
                            background: s.isCurrent ? 'color-mix(in srgb, var(--accent) 18%, transparent)' : 'var(--panel)',
                            color: s.isCurrent ? 'var(--accent)' : 'var(--muted)',
                            border: s.isCurrent ? '1px solid color-mix(in srgb, var(--accent) 30%, transparent)' : '1px solid var(--border)',
                            display: 'grid',
                            placeItems: 'center',
                            flexShrink: 0
                          }}>
                            {isMobile ? <SmartphoneIcon size={20} /> : <MonitorIcon size={20} />}
                          </div>

                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span style={{ fontWeight: 600, fontSize: '.92rem', color: 'var(--ink)' }}>
                                {s.device?.label || 'Web Device'}
                              </span>
                              {s.isCurrent && (
                                <span
                                  style={{
                                    fontSize: '.72rem',
                                    fontWeight: 700,
                                    letterSpacing: '.03em',
                                    padding: '2px 8px',
                                    borderRadius: '999px',
                                    background: 'color-mix(in srgb, var(--accent) 20%, transparent)',
                                    color: 'var(--accent)',
                                    border: '1px solid color-mix(in srgb, var(--accent) 35%, transparent)',
                                    display: 'inline-flex',
                                    alignItems: 'center'
                                  }}
                                >
                                  This Device
                                </span>
                              )}
                              {s.isOnline && !s.isCurrent && (
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    fontSize: '.72rem',
                                    fontWeight: 600,
                                    padding: '2px 8px',
                                    borderRadius: '999px',
                                    background: 'rgba(16, 185, 129, 0.12)',
                                    color: '#10b981',
                                    border: '1px solid rgba(16, 185, 129, 0.28)'
                                  }}
                                >
                                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981' }} /> Online
                                </span>
                              )}
                            </div>

                            <div style={{ fontSize: '.78rem', color: 'var(--muted)', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span>{formatSessionIp(s)}</span>
                              <span style={{ opacity: 0.5 }}>•</span>
                              <span style={{ color: s.isCurrent ? 'var(--accent)' : 'var(--muted)' }}>
                                {s.isCurrent ? 'Active now' : `Last active ${timeAgo(s.lastActive || s.createdAt)}`}
                              </span>
                            </div>
                          </div>
                        </div>

                        {!s.isCurrent && (
                          <button
                            type="button"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              padding: '6px 14px',
                              borderRadius: '8px',
                              fontSize: '.8rem',
                              fontWeight: 600,
                              color: '#ef4444',
                              background: 'rgba(239, 68, 68, 0.1)',
                              border: '1px solid rgba(239, 68, 68, 0.28)',
                              cursor: 'pointer',
                              flexShrink: 0,
                              whiteSpace: 'nowrap',
                              width: 'auto',
                              transition: 'all .15s'
                            }}
                            disabled={terminatingSessionId === s.sessionId}
                            onClick={() => handleTerminateSession(s.sessionId)}
                          >
                            {terminatingSessionId === s.sessionId ? (
                              <>
                                <SpinnerIcon size={12} />
                                <span style={{ marginLeft: '4px' }}>Logging out…</span>
                              </>
                            ) : 'Log Out'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div style={{ marginTop: '16px', fontSize: '.78rem', color: 'var(--muted)', lineHeight: 1.45, borderTop: '1px solid var(--border)', paddingTop: '12px' }}>
                🛡️ Logging out a device terminates its session immediately. That device will need to sign in again.
              </div>
            </div>
          </div>
        </div>
      )}
      {showChangePwModal && (
        <div
          className="modal-back"
          onClick={() => !changePwLoading && setShowChangePwModal(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="modal"
            style={{ maxWidth: '440px' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="modal-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'color-mix(in srgb, var(--accent) 15%, transparent)', color: 'var(--accent)', display: 'grid', placeItems: 'center' }}>
                  {credentialModalType === 'pin' ? <PinIcon size={20} /> : <KeyIcon size={20} />}
                </div>
                <h2 style={{ fontSize: '1.2rem', margin: 0 }}>
                  {credentialModalType === 'pin'
                    ? (session?.hasPin || session?.authType === 'pin' ? 'Change 4-Digit PIN' : 'Set 4-Digit PIN')
                    : 'Change Password'}
                </h2>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => !changePwLoading && setShowChangePwModal(false)}
                aria-label="Close"
              >
                <XIcon />
              </button>
            </div>

            <div className="modal-body" style={{ padding: '16px 22px' }}>
              <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {/* Security warning requirement */}
                <div style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '9px',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: 'color-mix(in srgb, var(--accent) 8%, transparent)',
                  border: '1px solid color-mix(in srgb, var(--accent) 25%, transparent)',
                  fontSize: '.83rem',
                  lineHeight: 1.45,
                  color: 'var(--ink)'
                }}>
                  <span style={{ fontSize: '1rem', flexShrink: 0 }} aria-hidden="true">🛡️</span>
                  <div>
                    <strong>Security Notice:</strong> Updating your {credentialModalType === 'pin' ? 'PIN' : 'password'} will automatically terminate all your other active sessions across other devices and browsers.
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="currPw">Current Password or PIN <span className="req-star" aria-hidden="true">*</span></label>
                  <div className="pw-wrap">
                    <input
                      className="input"
                      id="currPw"
                      required
                      type={showCurrentPw ? 'text' : 'password'}
                      placeholder={session?.authType === 'pin' ? 'Current 4-digit PIN' : 'Current password'}
                      value={currentPw}
                      onChange={e => setCurrentPw(e.target.value)}
                      autoFocus
                      disabled={changePwLoading}
                    />
                    <button
                      type="button"
                      className="pw-eye"
                      aria-label="Toggle password visibility"
                      onClick={() => setShowCurrentPw(!showCurrentPw)}
                    >
                      <EyeIcon />
                    </button>
                  </div>
                </div>

                {credentialModalType === 'pin' ? (
                  <>
                    <div className="field">
                      <label htmlFor="newPinField">New 4-Digit PIN <span className="req-star" aria-hidden="true">*</span></label>
                      <div className="pw-wrap">
                        <input
                          className="input mono"
                          id="newPinField"
                          required
                          type={showNewPw ? 'text' : 'password'}
                          maxLength={4}
                          pattern="[0-9]{4}"
                          inputMode="numeric"
                          placeholder="••••"
                          style={{ fontSize: '1.2rem', letterSpacing: '4px' }}
                          value={newPw}
                          onChange={e => setNewPw(e.target.value.replace(/\D/g, '').slice(0, 4))}
                          disabled={changePwLoading}
                        />
                        <button
                          type="button"
                          className="pw-eye"
                          aria-label="Toggle PIN visibility"
                          onClick={() => setShowNewPw(!showNewPw)}
                        >
                          <EyeIcon />
                        </button>
                      </div>
                    </div>

                    <div className="field">
                      <label htmlFor="confNewPinField">Confirm New 4-Digit PIN <span className="req-star" aria-hidden="true">*</span></label>
                      <div className="pw-wrap">
                        <input
                          className="input mono"
                          id="confNewPinField"
                          required
                          type={showNewPw ? 'text' : 'password'}
                          maxLength={4}
                          pattern="[0-9]{4}"
                          inputMode="numeric"
                          placeholder="••••"
                          style={{ fontSize: '1.2rem', letterSpacing: '4px' }}
                          value={confirmNewPw}
                          onChange={e => setConfirmNewPw(e.target.value.replace(/\D/g, '').slice(0, 4))}
                          disabled={changePwLoading}
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="field">
                      <label htmlFor="newPw">New Password <span className="req-star" aria-hidden="true">*</span></label>
                      <div className="pw-wrap">
                        <input
                          className="input"
                          id="newPw"
                          required
                          type={showNewPw ? 'text' : 'password'}
                          minLength={8}
                          autoComplete="new-password"
                          placeholder="At least 8 characters"
                          value={newPw}
                          onChange={e => setNewPw(e.target.value)}
                          disabled={changePwLoading}
                        />
                        <button
                          type="button"
                          className="pw-eye"
                          aria-label="Toggle password visibility"
                          onClick={() => setShowNewPw(!showNewPw)}
                        >
                          <EyeIcon />
                        </button>
                      </div>
                    </div>

                    <div className="field">
                      <label htmlFor="confNewPw">Confirm New Password <span className="req-star" aria-hidden="true">*</span></label>
                      <div className="pw-wrap">
                        <input
                          className="input"
                          id="confNewPw"
                          required
                          type={showNewPw ? 'text' : 'password'}
                          minLength={8}
                          autoComplete="new-password"
                          placeholder="Confirm new password"
                          value={confirmNewPw}
                          onChange={e => setConfirmNewPw(e.target.value)}
                          disabled={changePwLoading}
                        />
                      </div>
                    </div>
                  </>
                )}

                {changePwError && <div className="err">{changePwError}</div>}

                <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '8px' }}>
                  <button
                    type="button"
                    className="btn secondary"
                    style={{ flex: '0 0 auto', padding: '12px 20px', borderRadius: '12px', fontSize: '1rem' }}
                    onClick={() => setShowChangePwModal(false)}
                    disabled={changePwLoading}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn"
                    style={{ flex: '1', padding: '12px 20px', borderRadius: '12px', fontSize: '1rem' }}
                    disabled={changePwLoading}
                  >
                    {changePwLoading
                      ? 'Saving…'
                      : (credentialModalType === 'pin'
                          ? (session?.hasPin || session?.authType === 'pin' ? 'Update PIN' : 'Set PIN')
                          : 'Update Password')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      <div
        className={`side-resizer ${isDragging ? 'dragging' : ''}`}
        onPointerDown={handlePointerDown}
        onDoubleClick={handleDoubleClick}
        title="Drag to resize sidebar (Double-click to reset)"
        aria-label="Resize sidebar"
        role="separator"
        aria-orientation="vertical"
      />
    </aside>
  );
};
