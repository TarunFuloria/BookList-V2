import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useColorScheme, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  API_BASE,
  authAPI,
  boardAPI,
  notesAPI,
  journalAPI,
  crmAPI,
  sharesAPI,
  bookmarksAPI,
  notificationAPI,
  setToken,
  getToken,
  getStoredSession,
  setStoredSession,
  setUnauthorizedListener
} from '../services/api';
import { getThemeColors, ACCENTS } from '../theme/colors';
import { uid, starterBoard, today0, ymd } from '../utils/constants';
import { starterBookmarks, normBookmarks, BM_COLORS, parseLinks, normUrl, autoTitle } from '../utils/bookmarks';
import { Haptics } from '../utils/haptics';
import { initNotifications, presentDeviceNotification } from '../services/notificationService';

const AppContext = createContext(null);

const STORAGE_THEME = 'mydeepwork:theme';
const STORAGE_ACCENT = 'mydeepwork:accent';

export const AppProvider = ({ children }) => {
  const systemColorScheme = useColorScheme();
  const [themeMode, setThemeMode] = useState('auto');
  const [accentKey, setAccentKey] = useState('green');
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Board state (Live from production MongoDB)
  const [board, setBoard] = useState(starterBoard());
  const [boardLoading, setBoardLoading] = useState(false);
  // Screen & Tab navigation state with instantaneous loading feedback
  const [activeTab, setActiveTab] = useState('lists'); // 'notes' | 'lists' | 'journal' | 'bookmarks' | 'crm' | 'settings'
  const [isTabSwitching, setIsTabSwitching] = useState(false);
  const [switchingToTab, setSwitchingToTab] = useState(null);

  const switchTab = useCallback((nextTab) => {
    if (nextTab === activeTab) return;
    try { Haptics.selectionAsync(); } catch {}
    setIsTabSwitching(true);
    setSwitchingToTab(nextTab);
    setTimeout(() => {
      setActiveTab(nextTab);
      setTimeout(() => {
        setIsTabSwitching(false);
        setSwitchingToTab(null);
      }, 160);
    }, 25);
  }, [activeTab]);

  // Bookmarks state (start.me style multi-page topic widgets)
  const [bookmarks, setBookmarksState] = useState(starterBookmarks());
  const [bookmarksLoading, setBookmarksLoading] = useState(false);
  const [bookmarksStatus, setBookmarksStatus] = useState('Saved');
  const bmSaveTimerRef = useRef(null);

  // Journal state
  const [journalYears, setJournalYears] = useState({});
  const [journalLoading, setJournalLoading] = useState(false);

  // CRM state
  const [crmMembers, setCrmMembers] = useState([]);
  const [crmLoading, setCrmLoading] = useState(false);

  // Notifications state
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifModalVisible, setNotifModalVisible] = useState(false);
  const seenNotifIdsRef = useRef(new Set());
  const isInitialNotifLoadRef = useRef(true);

  // Toast / Feedback state
  const [toastMessage, setToastMessage] = useState(null);
  const toastTimeoutRef = useRef(null);

  const showToast = useCallback((msg) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToastMessage(msg);
    toastTimeoutRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3200);
  }, []);

  // Compute active colors
  const colors = getThemeColors(themeMode, accentKey, systemColorScheme === 'dark');

  // Load preferences & session on mount
  useEffect(() => {
    const init = async () => {
      try {
        const [savedTheme, savedAccent, savedSession, token] = await Promise.all([
          AsyncStorage.getItem(STORAGE_THEME),
          AsyncStorage.getItem(STORAGE_ACCENT),
          getStoredSession(),
          getToken()
        ]);

        if (savedTheme) setThemeMode(savedTheme);
        if (savedAccent && ACCENTS[savedAccent]) setAccentKey(savedAccent);

        if (token && savedSession) {
          setSession(savedSession);
          // Try loading cached board if available
          const boardCacheKey = `mydeepwork:board:${savedSession.username || savedSession._id || 'default'}`;
          try {
            const cachedBoard = await AsyncStorage.getItem(boardCacheKey);
            if (cachedBoard) {
              setBoard(JSON.parse(cachedBoard));
            }
          } catch {}

          // Try loading cached bookmarks if available
          const bmCacheKey = `mydeepwork:bookmarks:${savedSession.username || savedSession._id || 'default'}`;
          try {
            const cachedBm = await AsyncStorage.getItem(bmCacheKey);
            if (cachedBm) {
              setBookmarksState(normBookmarks(JSON.parse(cachedBm)));
            }
          } catch {}

          // verify session & refresh freshest profile from backend
          authAPI.getMe()
            .then(res => {
              if (res?.user) {
                setSession(res.user);
                setStoredSession(res.user);
              }
            })
            .catch(() => {});
        }
      } catch (err) {
        console.warn('Init error', err);
      } finally {
        setAuthLoading(false);
      }
    };

    init();

    setUnauthorizedListener(() => {
      setSession(null);
      setStoredSession(null);
      setToken(null);
      setBoard(starterBoard());
      setBookmarksState(starterBookmarks());
      showToast('Session expired. Please sign in again.');
    });
  }, [showToast]);

  // Real-time WebSocket connection for active presence & live session management
  const wsRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);
  const [isWsConnected, setIsWsConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState(new Set());
  const [presenceUsers, setPresenceUsers] = useState([]);
  const adminSubscribersRef = useRef(new Set());
  const commentSubscribersRef = useRef(new Set());
  const fetchBoardRef = useRef(null);
  const fetchBookmarksRef = useRef(null);
  const fetchCrmRef = useRef(null);
  const fetchJournalRef = useRef(null);

  const subscribeAdminEvents = useCallback((cb) => {
    adminSubscribersRef.current.add(cb);
    return () => {
      adminSubscribersRef.current.delete(cb);
    };
  }, []);

  const subscribeCommentEvents = useCallback((cb) => {
    commentSubscribersRef.current.add(cb);
    return () => {
      commentSubscribersRef.current.delete(cb);
    };
  }, []);

  useEffect(() => {
    let isDisposed = false;

    if (!session) {
      if (wsRef.current) {
        try { wsRef.current.close(); } catch {}
        wsRef.current = null;
      }
      setIsWsConnected(false);
      setOnlineUsers(new Set());
      setPresenceUsers([]);
      return;
    }

    const connectWebSocket = async () => {
      if (isDisposed) return;
      if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
        return;
      }

      const token = await getToken();
      if (!token) return;

      try {
        const wsProto = API_BASE.startsWith('https:') ? 'wss:' : 'ws:';
        const wsHost = API_BASE.replace(/^https?:\/\//, '').replace(/\/api\/?$/, '');
        const wsUrl = `${wsProto}//${wsHost}/api/ws?token=${encodeURIComponent(token)}`;

        const socket = new WebSocket(wsUrl);
        wsRef.current = socket;

        socket.onopen = () => {
          if (isDisposed) {
            socket.close();
            return;
          }
          setIsWsConnected(true);
        };

        socket.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === 'session:terminated') {
              signOut();
              showToast(data.message || 'Session ended.');
              return;
            }
            if (data.type === 'notification:new' && data.notification) {
              const notif = data.notification;
              const notifId = String(notif._id || notif.id || Date.now());

              if (!seenNotifIdsRef.current.has(notifId)) {
                seenNotifIdsRef.current.add(notifId);

                // Exclude self actions
                let isSelfAction = false;
                if (session) {
                  const aId = notif.data?.actorId;
                  const aName = notif.data?.actorName;
                  if (aId && session._id && String(aId) === String(session._id)) isSelfAction = true;
                  if (aName && session.name && aName.toLowerCase() === session.name.toLowerCase()) isSelfAction = true;
                }

                if (!isSelfAction) {
                  setNotifications(prev => [notif, ...prev.filter(n => String(n._id || n.id) !== notifId)]);
                  setUnreadCount(prev => prev + 1);

                  // Show in-app banner toast with haptic feedback (remote FCM push handles device tray)
                  showToast(`${notif.title}\n${notif.body}`);
                  try {
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  } catch {}
                }
              }

              // Update data on the spot when notifications arrive!
              const ent = notif.data?.entity || '';
              if (ent === 'lists' || ent === 'notes' || ent === 'shared' || ent === 'board') {
                fetchBoardRef.current?.();
              } else if (ent === 'bookmarks') {
                fetchBookmarksRef.current?.();
              } else if (ent === 'crm') {
                fetchCrmRef.current?.();
              } else if (ent === 'journal') {
                fetchJournalRef.current?.();
              }
              return;
            }

            if (data.type === 'share:update') {
              // Real-time collaborative update from WebSocket (on the spot)
              fetchBoardRef.current?.();
              return;
            }

            if (data.type === 'board:reload') {
              fetchBoardRef.current?.();
              return;
            }

            if (data.type === 'bookmarks:reload') {
              fetchBookmarksRef.current?.();
              return;
            }

            if (data.type?.startsWith('admin:')) {
              for (const cb of adminSubscribersRef.current) {
                try { cb(data); } catch {}
              }
              return;
            }

            if (data.type === 'list:comment:new' || data.type === 'list:comment:delete') {
              for (const cb of commentSubscribersRef.current) {
                try { cb(data); } catch {}
              }
              return;
            }
            if (data.type === 'presence:init') {
              if (Array.isArray(data.onlineUsers)) {
                const set = new Set(data.onlineUsers.map(u => String(u).toLowerCase()));
                if (session?.username) {
                  set.add(session.username.toLowerCase());
                }
                setOnlineUsers(set);
              }
              if (Array.isArray(data.users)) {
                setPresenceUsers(data.users);
              }
            } else if (data.type === 'presence:change') {
              const uLower = (data.username || '').toLowerCase();
              setOnlineUsers(prev => {
                const next = new Set(prev);
                if (data.isOnline) {
                  next.add(uLower);
                } else {
                  next.delete(uLower);
                }
                if (session?.username) {
                  next.add(session.username.toLowerCase());
                }
                return next;
              });

              setPresenceUsers(prev => {
                const existingIndex = prev.findIndex(item => (item.u || item.username || '').toLowerCase() === uLower);
                if (existingIndex >= 0) {
                  const updated = [...prev];
                  updated[existingIndex] = {
                    ...updated[existingIndex],
                    isOnline: data.isOnline,
                    lastSeen: data.lastSeen || new Date().toISOString()
                  };
                  return updated;
                }
                return [...prev, {
                  u: data.username,
                  name: data.name || data.username,
                  photo: data.photo || null,
                  role: data.role || 'Member',
                  isOnline: data.isOnline,
                  lastSeen: data.lastSeen || new Date().toISOString()
                }];
              });
            }
          } catch (err) {
            console.warn('[Native WS] Parse error:', err);
          }
        };

        socket.onclose = (event) => {
          setIsWsConnected(false);
          wsRef.current = null;
          if (event?.code === 4001) {
            signOut();
            return;
          }
          if (!isDisposed && session) {
            reconnectTimeoutRef.current = setTimeout(connectWebSocket, 4000);
          }
        };

        socket.onerror = (err) => {
          console.warn('[Native WS] Error:', err?.message || err);
        };
      } catch (err) {
        console.warn('[Native WS] Exception:', err);
        if (!isDisposed && session) {
          reconnectTimeoutRef.current = setTimeout(connectWebSocket, 5000);
        }
      }
    };

    connectWebSocket();

    // REST fallback / preload for ALL authenticated users (not admin-only)
    authAPI.getPresence().then(res => {
      if (res?.onlineUsers && Array.isArray(res.onlineUsers)) {
        const set = new Set(res.onlineUsers.map(u => String(u).toLowerCase()));
        if (session?.username) set.add(session.username.toLowerCase());
        setOnlineUsers(set);
      }
      if (res?.users && Array.isArray(res.users)) {
        setPresenceUsers(res.users);
      }
    }).catch(() => {});

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        connectWebSocket();

    // REST fallback / preload for ALL authenticated users (not admin-only)
    authAPI.getPresence().then(res => {
      if (res?.onlineUsers && Array.isArray(res.onlineUsers)) {
        const set = new Set(res.onlineUsers.map(u => String(u).toLowerCase()));
        if (session?.username) set.add(session.username.toLowerCase());
        setOnlineUsers(set);
      }
      if (res?.users && Array.isArray(res.users)) {
        setPresenceUsers(res.users);
      }
    }).catch(() => {});
      }
    });

    return () => {
      isDisposed = true;
      appStateSub?.remove?.();
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (wsRef.current) {
        try { wsRef.current.close(); } catch {}
        wsRef.current = null;
      }
    };
  }, [session]);

  // Update theme setting
  const changeTheme = async (mode) => {
    setThemeMode(mode);
    await AsyncStorage.setItem(STORAGE_THEME, mode);
  };

  // Update accent color
  const changeAccent = async (acc) => {
    if (ACCENTS[acc]) {
      setAccentKey(acc);
      await AsyncStorage.setItem(STORAGE_ACCENT, acc);
    }
  };

  // Fetch Board from Production API: GET /api/board
  const fetchBoard = useCallback(async () => {
    const token = await getToken();
    if (!token) return;
    setBoardLoading(true);
    try {
      const res = await boardAPI.getBoard();
      // Production API returns { lists: [...], notes: [...], activeId, activeNoteId, tab, prefs }
      if (res && Array.isArray(res.lists)) {
        const lists = res.lists;
        const notes = Array.isArray(res.notes) ? res.notes : [];
        const nextBoard = {
          lists,
          notes,
          activeId: res.activeId || (lists[0] ? lists[0].id : null),
          activeNoteId: res.activeNoteId || (notes[0] ? notes[0].id : null),
          tab: res.tab || 'lists',
          updatedAt: Date.now()
        };
        setBoard(nextBoard);

        // Cache board for instant reload
        const cacheKey = `mydeepwork:board:${session?.username || session?._id || 'default'}`;
        AsyncStorage.setItem(cacheKey, JSON.stringify(nextBoard)).catch(() => {});
      }
    } catch (err) {
      console.warn('Failed to fetch board from production API:', err);
    } finally {
      setBoardLoading(false);
    }
  }, [session]);

  // Fetch CRM Members from Production API: GET /api/crm/members
  const fetchCrm = useCallback(async () => {
    const token = await getToken();
    if (!token) return;
    setCrmLoading(true);
    try {
      const res = await crmAPI.getMembers();
      if (res && Array.isArray(res.members)) {
        setCrmMembers(res.members);
      }
    } catch (err) {
      console.warn('Failed to fetch CRM members from production API:', err);
    } finally {
      setCrmLoading(false);
    }
  }, []);

  // Save CRM Member (Create or Update)
  const saveCrmMember = useCallback(async (memberData) => {
    try {
      let res;
      if (memberData.id && crmMembers.some(m => m.id === memberData.id)) {
        res = await crmAPI.updateMember(memberData.id, memberData);
      } else {
        res = await crmAPI.createMember(memberData);
      }
      const saved = res.member;
      if (saved) {
        setCrmMembers(prev => {
          const idx = prev.findIndex(m => m.id === saved.id);
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = saved;
            return next;
          }
          return [...prev, saved];
        });
        showToast(`Member ${saved.name} saved!`);
        return saved;
      }
      return null;
    } catch (err) {
      console.warn('saveCrmMember error:', err);
      showToast(err.message || "Couldn't save member.");
      return null;
    }
  }, [crmMembers, showToast]);

  // Delete CRM Member
  const deleteCrmMember = useCallback(async (memberId) => {
    try {
      await crmAPI.deleteMember(memberId);
      setCrmMembers(prev => prev.filter(m => m.id !== memberId));
      showToast('Member removed.');
      return true;
    } catch (err) {
      console.warn('deleteCrmMember error:', err);
      showToast(err.message || "Couldn't delete member.");
      return false;
    }
  }, [showToast]);

  // Save CRM Session (Add or Update)
  const saveCrmSession = useCallback(async (memberId, sessData) => {
    try {
      let res;
      if (sessData.id) {
        res = await crmAPI.updateSession(memberId, sessData.id, sessData);
      } else {
        res = await crmAPI.addSession(memberId, sessData);
      }
      if (res && res.member) {
        setCrmMembers(prev => prev.map(m => m.id === memberId ? res.member : m));
        showToast('Session note saved!');
        return res.member;
      }
      return null;
    } catch (err) {
      console.warn('saveCrmSession error:', err);
      showToast(err.message || "Couldn't save session note.");
      return null;
    }
  }, [showToast]);

  // Delete CRM Session
  const deleteCrmSession = useCallback(async (memberId, sessionId) => {
    try {
      const res = await crmAPI.deleteSession(memberId, sessionId);
      if (res && res.member) {
        setCrmMembers(prev => prev.map(m => m.id === memberId ? res.member : m));
        showToast('Session note deleted.');
        return res.member;
      }
      return null;
    } catch (err) {
      console.warn('deleteCrmSession error:', err);
      showToast(err.message || "Couldn't delete session note.");
      return null;
    }
  }, [showToast]);

  // Follow-up operations
  const saveCrmFollowUp = useCallback(async (memberId, followUpData) => {
    const member = crmMembers.find(m => m.id === memberId);
    if (!member) return null;
    const currentFollowUps = Array.isArray(member.followUps) ? [...member.followUps] : [];
    if (followUpData.id) {
      const idx = currentFollowUps.findIndex(f => f.id === followUpData.id);
      if (idx >= 0) currentFollowUps[idx] = followUpData;
      else currentFollowUps.push(followUpData);
    } else {
      currentFollowUps.push({
        id: uid(),
        date: followUpData.date || '',
        note: followUpData.note || '',
        done: false,
        by: session?._id || '',
        byName: session?.name || ''
      });
    }
    return saveCrmMember({ ...member, followUps: currentFollowUps });
  }, [crmMembers, saveCrmMember, session]);

  const toggleCrmFollowUp = useCallback(async (memberId, followUpId) => {
    const member = crmMembers.find(m => m.id === memberId);
    if (!member) return null;
    const updatedFollowUps = (member.followUps || []).map(f =>
      f.id === followUpId ? { ...f, done: !f.done } : f
    );
    return saveCrmMember({ ...member, followUps: updatedFollowUps });
  }, [crmMembers, saveCrmMember]);

  const deleteCrmFollowUp = useCallback(async (memberId, followUpId) => {
    const member = crmMembers.find(m => m.id === memberId);
    if (!member) return null;
    const updatedFollowUps = (member.followUps || []).filter(f => f.id !== followUpId);
    return saveCrmMember({ ...member, followUps: updatedFollowUps });
  }, [crmMembers, saveCrmMember]);

  // Load Journal Years from Production API
  const loadJournalYears = useCallback(async (yearsToLoad = []) => {
    const token = await getToken();
    if (!token) return;
    const missing = yearsToLoad.filter(y => !journalYears[y]);
    if (!missing.length) return;

    setJournalLoading(true);
    try {
      const res = await journalAPI.getYears(missing);
      if (res && res.years) {
        setJournalYears(prev => {
          const next = { ...prev };
          for (const [y, data] of Object.entries(res.years)) {
            next[y] = data.entries || {};
          }
          missing.forEach(y => {
            if (!next[y]) next[y] = {};
          });
          return next;
        });
      } else {
        await Promise.all(missing.map(async y => {
          try {
            const singleRes = await journalAPI.getYear(y);
            if (singleRes && singleRes.entries) {
              setJournalYears(prev => ({ ...prev, [y]: singleRes.entries }));
            }
          } catch {}
        }));
      }
    } catch (err) {
      console.warn('loadJournalYears error, falling back:', err);
      await Promise.all(missing.map(async y => {
        try {
          const singleRes = await journalAPI.getYear(y);
          if (singleRes && singleRes.entries) {
            setJournalYears(prev => ({ ...prev, [y]: singleRes.entries }));
          }
        } catch {}
      }));
    } finally {
      setJournalLoading(false);
    }
  }, [journalYears]);

  // Fetch Journal from Production API: GET /api/journal/:year (loads current and previous year)
  const fetchJournal = useCallback(async (year = new Date().getFullYear()) => {
    const token = await getToken();
    if (!token) return;
    setJournalLoading(true);
    try {
      const [resCur, resLast] = await Promise.allSettled([
        journalAPI.getYear(year),
        journalAPI.getYear(year - 1)
      ]);
      setJournalYears(prev => {
        const next = { ...prev };
        if (resCur.status === 'fulfilled' && resCur.value?.entries) {
          next[year] = resCur.value.entries;
        }
        if (resLast.status === 'fulfilled' && resLast.value?.entries) {
          next[year - 1] = resLast.value.entries;
        }
        return next;
      });
    } catch (err) {
      console.warn('Failed to fetch journal from production API:', err);
    } finally {
      setJournalLoading(false);
    }
  }, []);

  // Fetch Notifications (filter out any self-activity)
  const fetchNotifications = useCallback(async () => {
    const token = await getToken();
    if (!token) return;
    try {
      const res = await notificationAPI.getNotifications(30);
      if (res && Array.isArray(res.notifications)) {
        const filtered = res.notifications.filter(n => {
          if (session) {
            const aId = n.data?.actorId;
            const aName = n.data?.actorName;
            if (aId && session._id && String(aId) === String(session._id)) return false;
            if (aName && session.name && aName.toLowerCase() === session.name.toLowerCase()) return false;
          }
          return true;
        });

        // Detect newly arrived notifications
        if (isInitialNotifLoadRef.current) {
          isInitialNotifLoadRef.current = false;
          filtered.forEach(n => {
            const id = String(n._id || n.id);
            if (id) seenNotifIdsRef.current.add(id);
          });
        } else {
          const freshUnread = filtered.filter(n => !n.read && !seenNotifIdsRef.current.has(String(n._id || n.id)));
          if (freshUnread.length > 0) {
            freshUnread.forEach(n => seenNotifIdsRef.current.add(String(n._id || n.id)));
            const newest = freshUnread[0];
            showToast(`${newest.title}\n${newest.body}`);
            try {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            } catch {}
          }
        }

        setNotifications(filtered);
        const unread = filtered.filter(n => !n.read).length;
        setUnreadCount(unread);
      }
    } catch {}
  }, [session, showToast]);

  const markNotificationRead = async (id) => {
    try {
      await notificationAPI.markAsRead(id);
      setNotifications(prev => prev.map(n => n._id === id ? { ...n, read: true } : n));
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch {}
  };

  const markAllNotificationsRead = async () => {
    try {
      await notificationAPI.markAllAsRead();
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {}
  };

  const clearAllNotifications = async () => {
    try {
      await notificationAPI.clearAll();
      setNotifications([]);
      setUnreadCount(0);
    } catch {}
  };

  // ----------------------------------------------------
  // BOOKMARKS (start.me style multi-page topic widgets)
  // ----------------------------------------------------
  const saveBookmarks = useCallback((dataOrUpdater) => {
    setBookmarksState(prev => {
      const updated = typeof dataOrUpdater === 'function' ? dataOrUpdater(prev) : dataOrUpdater;
      const normalized = normBookmarks(updated);

      const cacheKey = `mydeepwork:bookmarks:${session?.username || session?._id || 'default'}`;
      AsyncStorage.setItem(cacheKey, JSON.stringify({
        pages: normalized.pages,
        active: normalized.active
      })).catch(() => {});

      setBookmarksStatus('Saving…');
      if (bmSaveTimerRef.current) clearTimeout(bmSaveTimerRef.current);
      bmSaveTimerRef.current = setTimeout(async () => {
        try {
          const token = await getToken();
          if (!token) return;
          await bookmarksAPI.saveBookmarks({
            pages: normalized.pages,
            active: normalized.active
          });
          setBookmarksStatus('Saved');
        } catch (err) {
          console.warn('Failed to save bookmarks to server:', err);
          setBookmarksStatus('Saved locally');
        }
      }, 600);

      return normalized;
    });
  }, [session]);

  const fetchBookmarks = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) return;
      setBookmarksLoading(true);
      const res = await bookmarksAPI.getBookmarks();
      if (res && res.data) {
        const normalized = normBookmarks(res.data);
        setBookmarksState(normalized);
        const cacheKey = `mydeepwork:bookmarks:${session?.username || session?._id || 'default'}`;
        AsyncStorage.setItem(cacheKey, JSON.stringify({
          pages: normalized.pages,
          active: normalized.active
        })).catch(() => {});
        setBookmarksStatus('Saved');
      }
    } catch (err) {
      console.warn('Failed to fetch bookmarks from server:', err);
    } finally {
      setBookmarksLoading(false);
    }
  }, [session]);

  const createBookmarkPage = useCallback((name) => {
    const newPage = {
      id: 'p_' + Math.random().toString(36).slice(2, 10),
      name: String(name || 'New page').slice(0, 60),
      widgets: [{
        id: 'w_' + Math.random().toString(36).slice(2, 10),
        title: 'Quick links',
        color: '',
        collapsed: false,
        links: []
      }]
    };
    saveBookmarks(prev => ({
      ...prev,
      pages: [...prev.pages, newPage],
      active: newPage.id
    }));
    return newPage;
  }, [saveBookmarks]);

  const updateBookmarkPage = useCallback((pageId, updates) => {
    saveBookmarks(prev => ({
      ...prev,
      pages: prev.pages.map(p => p.id === pageId ? { ...p, ...updates } : p)
    }));
  }, [saveBookmarks]);

  const deleteBookmarkPage = useCallback((pageId) => {
    saveBookmarks(prev => {
      const nextPages = prev.pages.filter(p => p.id !== pageId);
      if (!nextPages.length) return prev;
      return {
        ...prev,
        pages: nextPages,
        active: prev.active === pageId ? nextPages[0].id : prev.active
      };
    });
  }, [saveBookmarks]);

  const createBookmarkWidget = useCallback((pageId, title = 'New widget', color = '') => {
    const newWidget = {
      id: 'w_' + Math.random().toString(36).slice(2, 10),
      title: String(title || 'New widget').slice(0, 60),
      color: color || '',
      collapsed: false,
      links: []
    };
    saveBookmarks(prev => ({
      ...prev,
      pages: prev.pages.map(p => {
        if (p.id !== pageId) return p;
        return {
          ...p,
          widgets: [...(p.widgets || []), newWidget]
        };
      })
    }));
    return newWidget;
  }, [saveBookmarks]);

  const updateBookmarkWidget = useCallback((pageId, widgetId, updates) => {
    saveBookmarks(prev => ({
      ...prev,
      pages: prev.pages.map(p => {
        if (p.id !== pageId) return p;
        return {
          ...p,
          widgets: (p.widgets || []).map(w => w.id === widgetId ? { ...w, ...updates } : w)
        };
      })
    }));
  }, [saveBookmarks]);

  const deleteBookmarkWidget = useCallback((pageId, widgetId) => {
    saveBookmarks(prev => ({
      ...prev,
      pages: prev.pages.map(p => {
        if (p.id !== pageId) return p;
        return {
          ...p,
          widgets: (p.widgets || []).filter(w => w.id !== widgetId)
        };
      })
    }));
  }, [saveBookmarks]);

  const addBookmarkLinks = useCallback((pageId, widgetId, textOrLinks) => {
    const parsed = typeof textOrLinks === 'string' ? parseLinks(textOrLinks) : textOrLinks;
    if (!parsed || !parsed.length) return 0;
    saveBookmarks(prev => ({
      ...prev,
      pages: prev.pages.map(p => {
        if (p.id !== pageId) return p;
        return {
          ...p,
          widgets: (p.widgets || []).map(w => {
            if (w.id !== widgetId) return w;
            return {
              ...w,
              links: [...(w.links || []), ...parsed]
            };
          })
        };
      })
    }));
    return parsed.length;
  }, [saveBookmarks]);

  const deleteBookmarkLink = useCallback((pageId, widgetId, linkId) => {
    saveBookmarks(prev => ({
      ...prev,
      pages: prev.pages.map(p => {
        if (p.id !== pageId) return p;
        return {
          ...p,
          widgets: (p.widgets || []).map(w => {
            if (w.id !== widgetId) return w;
            return {
              ...w,
              links: (w.links || []).filter(l => l.id !== linkId)
            };
          })
        };
      })
    }));
  }, [saveBookmarks]);

  const updateBookmarkLink = useCallback((pageId, widgetId, linkId, updates) => {
    saveBookmarks(prev => ({
      ...prev,
      pages: prev.pages.map(p => {
        if (p.id !== pageId) return p;
        return {
          ...p,
          widgets: (p.widgets || []).map(w => {
            if (w.id !== widgetId) return w;
            return {
              ...w,
              links: (w.links || []).map(l => l.id === linkId ? { ...l, ...updates } : l)
            };
          })
        };
      })
    }));
  }, [saveBookmarks]);

  const moveBookmarkWidget = useCallback((fromPageId, toPageId, widgetId) => {
    saveBookmarks(prev => {
      const fromPage = prev.pages.find(p => p.id === fromPageId);
      if (!fromPage) return prev;
      const widget = (fromPage.widgets || []).find(w => w.id === widgetId);
      if (!widget) return prev;

      return {
        ...prev,
        pages: prev.pages.map(p => {
          if (p.id === fromPageId) {
            return { ...p, widgets: (p.widgets || []).filter(w => w.id !== widgetId) };
          }
          if (p.id === toPageId) {
            return { ...p, widgets: [...(p.widgets || []), widget] };
          }
          return p;
        })
      };
    });
  }, [saveBookmarks]);

  // Master reload function for pull-to-refresh
  const reloadAll = useCallback(async () => {
    await Promise.all([
      fetchBoard(),
      fetchJournal(),
      fetchBookmarks(),
      fetchCrm(),
      fetchNotifications()
    ]);
  }, [fetchBoard, fetchJournal, fetchBookmarks, fetchCrm, fetchNotifications]);

  useEffect(() => {
    fetchBoardRef.current = fetchBoard;
  }, [fetchBoard]);
  useEffect(() => {
    fetchBookmarksRef.current = fetchBookmarks;
  }, [fetchBookmarks]);
  useEffect(() => {
    fetchCrmRef.current = fetchCrm;
  }, [fetchCrm]);
  useEffect(() => {
    fetchJournalRef.current = fetchJournal;
  }, [fetchJournal]);

  useEffect(() => {
    if (session) {
      initNotifications().catch(() => {});
      fetchBoard();
      fetchJournal();
      fetchBookmarks();
      if (session.crm || session.role === 'admin') {
        fetchCrm();
      }
      fetchNotifications();

      // Periodic safety check every 15s so incoming notifications are never missed
      const interval = setInterval(() => {
        fetchNotifications();
      }, 15000);

      return () => clearInterval(interval);
    }
  }, [session, fetchBoard, fetchJournal, fetchBookmarks, fetchCrm, fetchNotifications]);

  // Sync board with server: PUT /api/board
  const syncBoardState = async (newBoard) => {
    setBoard(newBoard);
    // Cache immediately
    const cacheKey = `mydeepwork:board:${session?.username || session?._id || 'default'}`;
    AsyncStorage.setItem(cacheKey, JSON.stringify(newBoard)).catch(() => {});

    try {
      await boardAPI.syncBoard({
        lists: newBoard.lists,
        notes: newBoard.notes,
        tab: newBoard.tab,
        activeId: newBoard.activeId,
        activeNoteId: newBoard.activeNoteId
      });
    } catch (err) {
      console.warn('Board sync failed with production API:', err);
    }
  };

  // List actions
  const createList = async (name) => {
    const newList = {
      id: uid(),
      name: name.trim() || 'New List',
      starred: false,
      todos: []
    };
    const nextBoard = {
      ...board,
      lists: [...board.lists, newList],
      activeId: newList.id
    };
    await syncBoardState(nextBoard);
    showToast(`Created list "${newList.name}"`);
  };

  const updateListName = async (listId, newName) => {
    if (!newName || !newName.trim()) return;
    const targetName = newName.trim();
    const nextLists = board.lists.map(l => {
      if (l.id === listId) {
        return { ...l, name: targetName };
      }
      return l;
    });
    const targetList = board.lists.find(l => l.id === listId);
    if (targetList?.shared?.sid) {
      sharesAPI.updateShare(targetList.shared.sid, {
        content: { name: targetName, todos: targetList.todos || [] }
      }).catch(() => {});
    }
    await syncBoardState({ ...board, lists: nextLists });
    showToast(`Renamed to "${targetName}"`);
  };

  const toggleStarList = async (listId) => {
    const nextLists = board.lists.map(l => {
      if (l.id === listId) {
        return { ...l, starred: !l.starred };
      }
      return l;
    });
    await syncBoardState({ ...board, lists: nextLists });
  };

  const deleteList = async (listId) => {
    const listToDelete = board.lists.find(l => l.id === listId);
    if (!listToDelete) return;
    if (listToDelete.shared?.sid && listToDelete.shared?.own) {
      sharesAPI.deleteShare(listToDelete.shared.sid).catch(() => {});
    }
    const remaining = board.lists.filter(l => l.id !== listId);
    const nextBoard = {
      ...board,
      lists: remaining,
      activeId: remaining.length > 0 ? remaining[0].id : null
    };
    await syncBoardState(nextBoard);
    showToast(`Deleted list "${listToDelete.name}"`);
  };

  const selectList = (id) => {
    setBoard(prev => ({ ...prev, activeId: id }));
  };

  // Todo / Task actions
  const addTodo = async (listId, itemOrText, audioMeta = null) => {
    const targetId = listId || board.activeId || (board.lists[0] ? board.lists[0].id : null);
    if (!targetId) return;

    let newTodo;
    if (typeof itemOrText === 'object' && itemOrText !== null) {
      newTodo = {
        id: itemOrText.id || uid(),
        text: (itemOrText.text || '').trim() || (itemOrText.audio ? 'Voice note' : 'New task'),
        done: !!itemOrText.done,
        starred: !!itemOrText.starred,
        audio: itemOrText.audio || audioMeta || null
      };
    } else {
      const text = (itemOrText || '').trim();
      if (!text && !audioMeta) return;
      newTodo = {
        id: uid(),
        text: text || 'Voice note',
        done: false,
        starred: false,
        audio: audioMeta || null
      };
    }

    let updatedTodos = [];
    const nextLists = board.lists.map(l => {
      if (l.id === targetId) {
        updatedTodos = [newTodo, ...(l.todos || [])];
        return {
          ...l,
          todos: updatedTodos
        };
      }
      return l;
    });

    const targetList = board.lists.find(l => l.id === targetId);
    if (targetList?.shared?.sid) {
      sharesAPI.updateShare(targetList.shared.sid, {
        content: { name: targetList.name, todos: updatedTodos }
      }).catch(() => {});
    }

    await syncBoardState({ ...board, lists: nextLists });
    return newTodo;
  };

  const editTodo = async (listId, todoId, newText) => {
    if (!newText || !newText.trim()) return;
    let updatedTodos = [];
    const nextLists = board.lists.map(l => {
      if (l.id === listId) {
        updatedTodos = (l.todos || []).map(t => (t.id === todoId ? { ...t, text: newText.trim() } : t));
        return {
          ...l,
          todos: updatedTodos
        };
      }
      return l;
    });
    const targetList = board.lists.find(l => l.id === listId);
    if (targetList?.shared?.sid) {
      sharesAPI.updateShare(targetList.shared.sid, {
        content: { name: targetList.name, todos: updatedTodos }
      }).catch(() => {});
    }
    await syncBoardState({ ...board, lists: nextLists });
  };

  const toggleTodo = async (listId, todoId) => {
    let updatedTodos = [];
    const nextLists = board.lists.map(l => {
      if (l.id === listId) {
        updatedTodos = (l.todos || []).map(t => (t.id === todoId ? { ...t, done: !t.done } : t));
        return {
          ...l,
          todos: updatedTodos
        };
      }
      return l;
    });
    const targetList = board.lists.find(l => l.id === listId);
    if (targetList?.shared?.sid) {
      sharesAPI.updateShare(targetList.shared.sid, {
        content: { name: targetList.name, todos: updatedTodos }
      }).catch(() => {});
    }
    await syncBoardState({ ...board, lists: nextLists });
  };

  const starTodo = async (listId, todoId) => {
    let updatedTodos = [];
    const nextLists = board.lists.map(l => {
      if (l.id === listId) {
        updatedTodos = (l.todos || []).map(t => (t.id === todoId ? { ...t, starred: !t.starred } : t));
        return {
          ...l,
          todos: updatedTodos
        };
      }
      return l;
    });
    const targetList = board.lists.find(l => l.id === listId);
    if (targetList?.shared?.sid) {
      sharesAPI.updateShare(targetList.shared.sid, {
        content: { name: targetList.name, todos: updatedTodos }
      }).catch(() => {});
    }
    await syncBoardState({ ...board, lists: nextLists });
  };

  const deleteTodo = async (listId, todoId) => {
    let updatedTodos = [];
    const nextLists = board.lists.map(l => {
      if (l.id === listId) {
        updatedTodos = (l.todos || []).filter(t => t.id !== todoId);
        return {
          ...l,
          todos: updatedTodos
        };
      }
      return l;
    });
    const targetList = board.lists.find(l => l.id === listId);
    if (targetList?.shared?.sid) {
      sharesAPI.updateShare(targetList.shared.sid, {
        content: { name: targetList.name, todos: updatedTodos }
      }).catch(() => {});
    }
    await syncBoardState({ ...board, lists: nextLists });
    showToast('Task removed');
  };

  // Note actions
  const createNote = async (title = 'Untitled Note', initialContent = '') => {
    const noteId = uid();
    try {
      await notesAPI.createNote({
        id: noteId,
        title: title.trim() || 'Untitled Note',
        html: initialContent,
        starred: false
      });
    } catch {}

    const newNote = {
      id: noteId,
      title: title.trim() || 'Untitled Note',
      html: initialContent,
      starred: false,
      updatedAt: Date.now()
    };
    const nextBoard = {
      ...board,
      notes: [newNote, ...board.notes],
      activeNoteId: newNote.id
    };
    await syncBoardState(nextBoard);
    showToast('Note created');
    return newNote.id;
  };

  const updateNote = async (noteId, updates) => {
    try {
      await notesAPI.updateNote(noteId, updates);
    } catch {}

    const nextNotes = board.notes.map(n => {
      if (n.id === noteId) {
        return { ...n, ...updates, updatedAt: Date.now() };
      }
      return n;
    });
    await syncBoardState({ ...board, notes: nextNotes });
  };

  const deleteNote = async (noteId) => {
    try {
      await notesAPI.deleteNote(noteId);
    } catch {}

    const remaining = board.notes.filter(n => n.id !== noteId);
    const nextBoard = {
      ...board,
      notes: remaining,
      activeNoteId: remaining.length > 0 ? remaining[0].id : null
    };
    await syncBoardState(nextBoard);
    showToast('Note deleted');
  };

  const starNote = async (noteId) => {
    const note = board.notes.find(n => n.id === noteId);
    const nextStarred = !note?.starred;
    try {
      await notesAPI.updateNote(noteId, { starred: nextStarred });
    } catch {}

    const nextNotes = board.notes.map(n => (n.id === noteId ? { ...n, starred: nextStarred } : n));
    await syncBoardState({ ...board, notes: nextNotes });
  };

  // Journal actions
  const saveJournalEntry = async (year, dateKey, entryData) => {
    setJournalYears(prev => ({
      ...prev,
      [year]: {
        ...(prev[year] || {}),
        [dateKey]: {
          ...((prev[year] && prev[year][dateKey]) || {}),
          ...entryData
        }
      }
    }));

    try {
      await journalAPI.patchEntry(year, dateKey, entryData);
    } catch (err) {
      console.warn('Journal save failed with production API:', err);
    }
  };

  const uploadJournalPhoto = async (year, dateKey, base64Data) => {
    try {
      const res = await journalAPI.uploadPhoto(base64Data, `photo_${year}_${dateKey}.jpg`);
      if (res && res.src) {
        await saveJournalEntry(year, dateKey, { img: res.src });
        return res.src;
      }
    } catch (err) {
      console.warn('uploadJournalPhoto error, saving locally:', err);
      const fallbackUri = base64Data.startsWith('data:') ? base64Data : `data:image/jpeg;base64,${base64Data}`;
      await saveJournalEntry(year, dateKey, { img: fallbackUri });
      return fallbackUri;
    }
  };

  // Auth actions
  const pinLogin = async (name, pin) => {
    const res = await authAPI.pinLogin(name, pin);
    if (res?.token && res?.user) {
      await setToken(res.token);
      await setStoredSession(res.user);
      setSession(res.user);
      showToast(`Welcome, ${res.user.name}!`);
      // Immediately fetch user's live data
      setTimeout(() => {
        fetchBoard();
        fetchJournal();
        if (res.user.crm || res.user.role === 'admin') fetchCrm();
        fetchNotifications();
      }, 50);
      return true;
    }
    throw new Error(res?.message || 'Login failed');
  };

  const teamLogin = async (username, password) => {
    const res = await authAPI.teamLogin(username, password);
    if (res?.token && res?.user) {
      await setToken(res.token);
      await setStoredSession(res.user);
      setSession(res.user);
      showToast(`Welcome, ${res.user.name}!`);
      // Immediately fetch user's live data
      setTimeout(() => {
        fetchBoard();
        fetchJournal();
        if (res.user.crm || res.user.role === 'admin') fetchCrm();
        fetchNotifications();
      }, 50);
      return true;
    }
    throw new Error(res?.message || 'Login failed');
  };

  const signOut = async () => {
    await setToken(null);
    await setStoredSession(null);
    setSession(null);
    setBoard(starterBoard());
    setCrmMembers([]);
    setJournalYears({});
    showToast('Signed out');
  };

  const updateSessionUser = (updatedFields) => {
    setSession(prev => {
      const next = { ...prev, ...updatedFields };
      setStoredSession(next).catch(() => {});
      return next;
    });
  };

  const updateProfilePhoto = async (photoBase64) => {
    const res = await authAPI.updateProfile({ photo: photoBase64 });
    if (res?.user) {
      setSession(res.user);
      await setStoredSession(res.user);
    } else {
      updateSessionUser({ photo: photoBase64 });
    }
  };

  const removeProfilePhoto = async () => {
    const res = await authAPI.updateProfile({ photo: '' });
    if (res?.user) {
      setSession(res.user);
      await setStoredSession(res.user);
    } else {
      updateSessionUser({ photo: '' });
    }
  };

  return (
    <AppContext.Provider
      value={{
        session,
        authLoading,
        colors,
        themeMode,
        changeTheme,
        accentKey,
        changeAccent,
        board,
        boardLoading,
        activeTab,
        setActiveTab,
        isTabSwitching,
        switchingToTab,
        switchTab,
        bookmarks,
        bookmarksLoading,
        bookmarksStatus,
        fetchBookmarks,
        saveBookmarks,
        createBookmarkPage,
        updateBookmarkPage,
        deleteBookmarkPage,
        createBookmarkWidget,
        updateBookmarkWidget,
        deleteBookmarkWidget,
        addBookmarkLinks,
        deleteBookmarkLink,
        updateBookmarkLink,
        moveBookmarkWidget,
        fetchBoard,
        reloadAll,
        createList,
        updateListName,
        toggleStarList,
        deleteList,
        selectList,
        addTodo,
        editTodo,
        toggleTodo,
        starTodo,
        deleteTodo,
        createNote,
        updateNote,
        deleteNote,
        starNote,
        journalYears,
        journalLoading,
        fetchJournal,
        loadJournalYears,
        saveJournalEntry,
        uploadJournalPhoto,
        crmMembers,
        crmLoading,
        fetchCrm,
        saveCrmMember,
        deleteCrmMember,
        saveCrmSession,
        deleteCrmSession,
        saveCrmFollowUp,
        toggleCrmFollowUp,
        deleteCrmFollowUp,
        notifications,
        unreadCount,
        fetchNotifications,
        notifModalVisible,
        setNotifModalVisible,
        markNotificationRead,
        markAllNotificationsRead,
        clearAllNotifications,
        toastMessage,
        showToast,
        onlineUsers,
        presenceUsers,
        isWsConnected,
        isUserOnline: useCallback((username) => {
          if (!username) return false;
          return onlineUsers.has(String(username).toLowerCase());
        }, [onlineUsers]),
        pinLogin,
        teamLogin,
        signOut,
        setSession,
        updateSessionUser,
        updateProfilePhoto,
        removeProfilePhoto,
        subscribeAdminEvents,
        subscribeCommentEvents
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => useContext(AppContext);
