import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ScrollView,
  Platform,
  KeyboardAvoidingView,
  RefreshControl,
  Alert,
  Share as NativeShare,
  ActivityIndicator,
  Animated,
  Image,
  Keyboard,
  PanResponder,
  useWindowDimensions
} from 'react-native';
import { Haptics } from '../utils/haptics';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system/legacy';
import {
  NativeAudioRecorder,
  createPlaybackPlayer,
  isAudioSupported
} from '../services/audioService';
import {
  Plus,
  Check,
  Star,
  Trash2,
  FolderPlus,
  Circle,
  Share2,
  Users,
  AudioWaveform,
  Play,
  Pause,
  X,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit3,
  Eye,
  Pencil,
  Search,
  MessageSquare
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboard } from '../hooks/useKeyboard';
import { useApp } from '../context/AppContext';
import { sharesAPI, audioAPI, authAPI, commentsAPI, API_BASE } from '../services/api';
import { uid, resolvePhotoUrl } from '../utils/constants';
import { Avatar } from '../components/Avatar';

export const ListsScreen = () => {
  const {
    colors,
    session,
    board,
    boardLoading,
    fetchBoard,
    selectList,
    createList,
    updateListName,
    deleteList,
    addTodo,
    editTodo,
    toggleTodo,
    starTodo,
    deleteTodo,
    setActiveTab,
    showToast,
    onlineUsers: globalOnlineUsers,
    presenceUsers: globalPresenceUsers,
    subscribeCommentEvents
  } = useApp();

  const insets = useSafeAreaInsets();
  const { keyboardHeight, isKeyboardVisible } = useKeyboard();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const scrollViewRef = useRef(null);

  const [newTodoText, setNewTodoText] = useState('');
  const [showAddListModal, setShowAddListModal] = useState(false);
  const [newListName, setNewListName] = useState('');

  // List rename modal state
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renameText, setRenameText] = useState('');

  // Task edit state
  const [editingTodoId, setEditingTodoId] = useState(null);
  const [editingTodoText, setEditingTodoText] = useState('');

  // Done section collapsed state
  const [doneCollapsed, setDoneCollapsed] = useState(false);

  // Sharing states
  const [showShareModal, setShowShareModal] = useState(false);
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [shareMode, setShareMode] = useState('edit'); // 'edit' | 'view'
  const [shareLoading, setShareLoading] = useState(false);
  const [liveMembers, setLiveMembers] = useState(null);

  // Online Presence Modal states
  const [showOnlineModal, setShowOnlineModal] = useState(false);
  const [onlineFilter, setOnlineFilter] = useState('online'); // 'online' | 'all'
  const [onlineSearch, setOnlineSearch] = useState('');
  const [presenceUsers, setPresenceUsers] = useState([]);
  const [onlineUsernames, setOnlineUsernames] = useState(new Set());
  const [loadingPresence, setLoadingPresence] = useState(false);

  // Voice note recording states
  const [recording, setRecording] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [isSavingAudio, setIsSavingAudio] = useState(false);
  const recordingTimerRef = useRef(null);
  const recordingStartTimeRef = useRef(0);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  // Audio player states for tasks
  const [sound, setSound] = useState(null);
  const [playingTodoId, setPlayingTodoId] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackTime, setPlaybackTime] = useState(0);

  const lists = board.lists || [];
  const activeList = lists.find(l => l.id === board.activeId) || lists[0] || null;

  const isShared = !!activeList?.shared;
  const isOwn = activeList?.shared ? !!activeList.shared.own : true;
  const canEdit = isOwn || (activeList?.shared?.mode === 'edit');
  const shareSid = activeList?.shared?.sid || '';

  // Clean up audio & recording on unmount
  useEffect(() => {
    return () => {
      if (sound) {
        try {
          sound.pause?.();
          sound.remove?.();
        } catch {}
      }
      if (recording) {
        try {
          recording.stop?.().catch(() => {});
        } catch {}
      }
    };
  }, [sound, recording]);

  // Live recording timer effect
  useEffect(() => {
    if (!isRecording) {
      setRecordingDuration(0);
      return;
    }

    const startTime = Date.now();
    recordingStartTimeRef.current = startTime;
    setRecordingDuration(0);

    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      setRecordingDuration(elapsed);
    }, 250);

    return () => {
      clearInterval(timer);
    };
  }, [isRecording]);

  // Pulse animation for recording dot
  useEffect(() => {
    if (isRecording) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 0.3,
            duration: 500,
            useNativeDriver: true
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 500,
            useNativeDriver: true
          })
        ])
      ).start();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isRecording]);

  // Load live collaborators if active list is shared
  useEffect(() => {
    if (!shareSid) {
      setLiveMembers(null);
      return;
    }
    sharesAPI.getShareMembers(shareSid)
      .then(res => {
        if (res?.members && Array.isArray(res.members)) {
          setLiveMembers(res.members);
        }
      })
      .catch(() => {});
  }, [shareSid]);

  // Compute associated members
  const associatedMembers = useMemo(() => {
    if (!isShared) return [];
    const ownerPhoto = activeList?.shared?.ownerPhoto || null;
    const userPhoto = session?.photo || null;

    const source = liveMembers || activeList?.shared?.members || [];
    if (source.length > 0) {
      return source.map(m => {
        const isSelf = String(m.id) === String(session?._id) || m.username === session?.username || m.name === session?.name;
        const photo = m.photo || (isSelf ? userPhoto : (m.isOwner ? ownerPhoto : null));
        return {
          ...m,
          photo,
          isSelf
        };
      });
    }

    const fallback = [];
    if (isOwn) {
      fallback.push({
        id: session?._id || 'self',
        name: session?.name || 'You',
        username: session?.username || '',
        photo: userPhoto,
        isOwner: true,
        isSelf: true,
        role: 'owner'
      });
    } else {
      fallback.push({
        id: 'owner',
        name: activeList?.shared?.ownerName || 'Owner',
        username: '',
        photo: ownerPhoto,
        isOwner: true,
        isSelf: false,
        role: 'owner'
      });
      if (session) {
        fallback.push({
          id: session._id || 'self',
          name: session.name || 'You',
          username: session.username || '',
          photo: userPhoto,
          isOwner: false,
          isSelf: true,
          role: activeList?.shared?.mode === 'edit' ? 'editor' : 'viewer'
        });
      }
    }
    return fallback;
  }, [isShared, liveMembers, isOwn, session, activeList?.shared]);

  // Format seconds to M:SS
  const fmtDur = (s) => {
    s = Math.max(0, Math.round(s || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  // Open Online Presence Modal and fetch who is online
  const openOnlinePresenceModal = async () => {
    setShowOnlineModal(true);
    setLoadingPresence(true);
    try {
      Haptics.selectionAsync();
    } catch {}

    const selfUser = (session?.username || '').toLowerCase();

    try {
      const res = await authAPI.getPresence();
      if (res && Array.isArray(res.users)) {
        const set = new Set((res.onlineUsers || []).map(u => String(u).toLowerCase()));
        if (globalOnlineUsers) {
          for (const u of globalOnlineUsers) set.add(String(u).toLowerCase());
        }
        if (selfUser) {
          set.add(selfUser);
        }
        setOnlineUsernames(set);

        let foundSelf = false;
        const mapped = res.users.map(u => {
          const uLower = (u.u || u.username || '').toLowerCase();
          if (selfUser && uLower === selfUser) {
            foundSelf = true;
            return {
              ...u,
              name: session?.name || u.name,
              photo: session?.photo || u.photo || null,
              isOnline: true
            };
          }
          return u;
        });

        if (!foundSelf && session?.username) {
          mapped.unshift({
            u: session.username,
            name: session.name || session.username,
            photo: session.photo || null,
            role: session.role || 'Admin',
            isOnline: true,
            lastSeen: new Date().toISOString()
          });
        }

        // Current user ("You") on top
        mapped.sort((a, b) => {
          const aSelf = selfUser && (a.u || a.username || '').toLowerCase() === selfUser;
          const bSelf = selfUser && (b.u || b.username || '').toLowerCase() === selfUser;
          if (aSelf) return -1;
          if (bSelf) return 1;
          return 0;
        });

        setPresenceUsers(mapped);
        return;
      }
    } catch {
      // Non-admin or direct endpoint fallback: build clean presence from current team & collaborators
      const list = [];
      const seen = new Set();

      // Current user
      if (session) {
        seen.add(selfUser);
        list.push({
          u: session.username || 'you',
          name: session.name || 'You',
          photo: session.photo || null,
          role: session.role || 'Member',
          isOnline: true,
          lastSeen: new Date().toISOString()
        });
      }

      // Add collaborators from active list and lists
      for (const m of associatedMembers) {
        const u = (m.username || m.name || '').toLowerCase();
        if (u && !seen.has(u)) {
          seen.add(u);
          list.push({
            u: m.username || u,
            name: m.name,
            photo: m.photo || null,
            role: m.isOwner ? 'Owner' : (m.role || 'Collaborator'),
            isOnline: true,
            lastSeen: new Date().toISOString()
          });
        }
      }

      setPresenceUsers(list);
      setOnlineUsernames(seen);
    } finally {
      setLoadingPresence(false);
    }
  };

  // Filtered presence members
  const filteredPresenceUsers = useMemo(() => {
    const q = (onlineSearch || '').trim().toLowerCase();
    const selfUser = (session?.username || '').toLowerCase();

    const filtered = (presenceUsers || []).filter(u => {
      const uName = (u.name || '').toLowerCase();
      const uUser = (u.u || u.username || '').toLowerCase();
      const matchesSearch = !q || uName.includes(q) || uUser.includes(q);
      if (!matchesSearch) return false;

      const isSelf = selfUser && uUser === selfUser;
      const isOnline = isSelf || (u.isOnline ?? onlineUsernames.has(uUser));
      if (onlineFilter === 'online') return isOnline;
      return true;
    });

    return filtered.sort((a, b) => {
      const aUser = (a.u || a.username || '').toLowerCase();
      const bUser = (b.u || b.username || '').toLowerCase();
      const aSelf = selfUser && aUser === selfUser;
      const bSelf = selfUser && bUser === selfUser;
      if (aSelf) return -1;
      if (bSelf) return 1;

      const aOnline = a.isOnline ?? onlineUsernames.has(aUser);
      const bOnline = b.isOnline ?? onlineUsernames.has(bUser);
      if (aOnline && !bOnline) return -1;
      if (!aOnline && bOnline) return 1;
      return (a.name || a.u || '').localeCompare(b.name || b.u || '');
    });
  }, [presenceUsers, onlineUsernames, onlineFilter, onlineSearch, session]);

  const onlineMemberCount = useMemo(() => {
    const selfUser = (session?.username || '').toLowerCase();
    return (presenceUsers || []).filter(u => {
      const uUser = (u.u || u.username || '').toLowerCase();
      const isSelf = selfUser && uUser === selfUser;
      return isSelf || (u.isOnline ?? onlineUsernames.has(uUser));
    }).length;
  }, [presenceUsers, onlineUsernames, session]);

  // Handle Add Todo
  const handleAddTodo = () => {
    if (!newTodoText.trim() || !activeList) return;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    addTodo(activeList.id, newTodoText.trim());
    setNewTodoText('');
  };

  // Handle Create List
  const handleCreateList = () => {
    if (!newListName.trim()) return;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
    createList(newListName.trim());
    setNewListName('');
    setShowAddListModal(false);
  };

  // Handle Rename List
  const handleRenameList = () => {
    if (!renameText.trim() || !activeList) return;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    updateListName(activeList.id, renameText.trim());
    setShowRenameModal(false);
  };

  // Open Rename Modal
  const openRenameModal = () => {
    if (!activeList || !canEdit) return;
    setRenameText(activeList.name);
    setShowRenameModal(true);
  };

  // Handle Delete List Confirmation
  const confirmDeleteList = () => {
    if (!activeList) return;

    if (isShared && !isOwn) {
      Alert.alert(
        'Remove List',
        `Remove "${activeList.name}" from your lists? The owner keeps it.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Remove',
            style: 'destructive',
            onPress: async () => {
              try {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              } catch {}
              await deleteList(activeList.id);
            }
          }
        ]
      );
    } else {
      const count = (activeList.todos || []).length;
      Alert.alert(
        'Delete List',
        `Delete "${activeList.name}" and its ${count} task${count === 1 ? '' : 's'}?${
          isShared ? ' It will disappear for everyone it is shared with.' : ''
        }`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: async () => {
              try {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              } catch {}
              if (shareSid && isOwn) {
                sharesAPI.deleteShare(shareSid).catch(() => {});
              }
              await deleteList(activeList.id);
            }
          }
        ]
      );
    }
  };

  // Handle Open Share Modal
  const handleOpenShare = async () => {
    setShowShareModal(true);
    if (!shareSid && activeList) {
      setShareLoading(true);
      try {
        const res = await sharesAPI.createShare({
          itemId: activeList.id,
          kind: 'list',
          mode: shareMode,
          content: { name: activeList.name, todos: activeList.todos },
          ownerName: session?.name || 'You'
        });
        if (res?.sid) {
          await fetchBoard();
        }
      } catch (err) {
        console.warn('Share creation error:', err);
      } finally {
        setShareLoading(false);
      }
    }
  };

  const shareUrl = shareSid ? `https://mydeepwork.in/s/${shareSid}` : '';

  const copyShareLink = async () => {
    if (!shareUrl) return;
    await Clipboard.setStringAsync(shareUrl);
    showToast('Share link copied to clipboard');
  };

  const shareViaSystem = async () => {
    if (!shareUrl) return;
    try {
      await NativeShare.share({
        message: `Check out this list on MyDeepWork: ${shareUrl}`,
        url: shareUrl
      });
    } catch {}
  };

  const changeShareMode = async (newMode) => {
    setShareMode(newMode);
    if (shareSid) {
      try {
        await sharesAPI.updateShare(shareSid, { mode: newMode });
        showToast(newMode === 'edit' ? 'Collaborators can now edit.' : 'Collaborators can view only.');
      } catch {}
    }
  };

  const stopSharing = async () => {
    if (shareSid) {
      try {
        await sharesAPI.deleteShare(shareSid);
        showToast('List is now private.');
        fetchBoard();
      } catch {}
    }
    setShowShareModal(false);
  };

  // Voice Note Recording (Soundwave button)
  const startVoiceRecording = async () => {
    try {
      if (!isAudioSupported()) {
        showToast('Voice recording is not supported on this device/runtime.');
        return;
      }

      const rec = new NativeAudioRecorder();
      await rec.start();

      setRecording(rec);
      setIsRecording(true);

      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } catch {}
    } catch (err) {
      console.warn('Failed to start recording', err);
      showToast(err?.message || 'Could not access microphone.');
    }
  };

  const stopVoiceRecording = async (shouldSave = true) => {
    const currentRec = recording;
    setIsRecording(false);

    if (!currentRec) {
      setRecordingDuration(0);
      recordingStartTimeRef.current = 0;
      return;
    }

    const elapsedSec = Math.max(
      1,
      Math.floor((Date.now() - (recordingStartTimeRef.current || Date.now())) / 1000)
    );

    try {
      const uri = await currentRec.stop();

      if (shouldSave && uri) {
        setIsSavingAudio(true);
        showToast('Saving audio note…');

        let base64Data = null;
        try {
          base64Data = await FileSystem.readAsStringAsync(uri, {
            encoding: 'base64'
          });
        } catch (fsErr) {
          console.warn('FileSystem read error, retrying without file prefix:', fsErr);
          const cleanUri = uri.startsWith('file://') ? uri.replace('file://', '') : uri;
          base64Data = await FileSystem.readAsStringAsync(cleanUri, {
            encoding: 'base64'
          });
        }

        if (!base64Data) {
          throw new Error('Failed to read audio file.');
        }

        const res = await audioAPI.uploadAudio({
          data: base64Data,
          dur: elapsedSec,
          type: 'audio/m4a',
          name: `voice-${Date.now()}.m4a`
        });

        if (res && res.src) {
          const audioMeta = {
            src: res.src,
            dur: res.dur || elapsedSec,
            type: 'audio/m4a'
          };
          const taskTitle = newTodoText.trim() || 'Audio note';
          await addTodo(activeList.id, taskTitle, audioMeta);
          setNewTodoText('');
          showToast('Audio note added to list!');
        } else {
          showToast('Could not save audio note.');
        }
      }
    } catch (err) {
      console.warn('Failed to save audio', err);
      showToast('Failed to save audio note: ' + (err?.message || 'Error'));
    } finally {
      setIsSavingAudio(false);
      setRecording(null);
      setRecordingDuration(0);
      recordingStartTimeRef.current = 0;
    }
  };

  // Play In-line Audio Note on Task
  const togglePlayAudio = async (todo) => {
    if (!todo?.audio?.src) return;

    if (playingTodoId === todo.id && isPlaying) {
      if (sound) {
        try {
          sound.pause?.();
        } catch {}
        setIsPlaying(false);
      }
      return;
    }

    try {
      if (sound) {
        try {
          sound.pause?.();
          sound.remove?.();
        } catch {}
      }

      const audioUrl = todo.audio.src.startsWith('http')
        ? todo.audio.src
        : `${API_BASE.replace(/\/api$/, '')}${todo.audio.src.startsWith('/') ? '' : '/'}${todo.audio.src}`;

      const player = createPlaybackPlayer(audioUrl, (status) => {
        if (status) {
          setPlaybackTime(Math.round(status.currentTime || 0));
          if (
            status.didJustFinish ||
            status.playbackEnded ||
            (!status.playing && status.currentTime > 0 && todo.audio.dur && status.currentTime >= todo.audio.dur)
          ) {
            setIsPlaying(false);
            setPlayingTodoId(null);
            setPlaybackTime(0);
          }
        }
      });

      if (!player) {
        showToast('Audio playback not available on this device.');
        return;
      }

      player.play?.();
      setSound(player);
      setPlayingTodoId(todo.id);
      setIsPlaying(true);
      setPlaybackTime(0);
    } catch (err) {
      console.warn('Audio play error:', err);
      showToast("Could not play audio note.");
      setIsPlaying(false);
      setPlayingTodoId(null);
      setPlaybackTime(0);
    }
  };

  // Handle Task Edit Save
  const handleSaveTodoEdit = () => {
    if (!editingTodoId || !editingTodoText.trim() || !activeList) {
      setEditingTodoId(null);
      return;
    }
    editTodo(activeList.id, editingTodoId, editingTodoText.trim());
    setEditingTodoId(null);
    setEditingTodoText('');
  };

  // Live comments state
  const [showCommentsModal, setShowCommentsModal] = useState(false);
  const [comments, setComments] = useState([]);
  const [commentCounts, setCommentCounts] = useState({});
  const [unseenCommentCounts, setUnseenCommentCounts] = useState({});
  const [commentText, setCommentText] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);
  const [postingComment, setPostingComment] = useState(false);
  const commentsScrollRef = useRef(null);

  // Unseen comments count for floating badge display (0 means badge is hidden)
  const activeUnseenCount = activeList ? (unseenCommentCounts[activeList.id] || 0) : 0;
  const activeCommentCount = activeList ? (commentCounts[activeList.id] ?? comments.length) : 0;

  // Format relative timestamp
  const formatCommentTime = (dateStr) => {
    if (!dateStr) return 'Just now';
    const d = new Date(dateStr);
    const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diffSec < 60) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  // Fetch comments when activeList changes or modal opens
  const loadCommentsForActiveList = useCallback(async (listId) => {
    if (!listId) return;
    try {
      setLoadingComments(true);
      const res = await commentsAPI.getListComments(listId);
      if (res?.comments) {
        setComments(res.comments);
        setCommentCounts(prev => ({ ...prev, [listId]: res.comments.length }));
      }
    } catch (err) {
      console.warn('Failed to load list comments:', err);
    } finally {
      setLoadingComments(false);
    }
  }, []);

  // Fetch comment counts for all lists on mount
  useEffect(() => {
    commentsAPI.getCommentCounts()
      .then(res => {
        if (res?.counts) {
          setCommentCounts(res.counts);
        }
        if (res?.unseenCounts) {
          setUnseenCommentCounts(res.unseenCounts);
        }
      })
      .catch(() => {});
  }, [lists.length]);

  // Load comments when active list changes
  useEffect(() => {
    if (activeList?.id) {
      loadCommentsForActiveList(activeList.id);
    } else {
      setComments([]);
    }
  }, [activeList?.id, loadCommentsForActiveList]);

  // Automatically mark comments as read when modal is open
  useEffect(() => {
    if (showCommentsModal && activeList?.id) {
      setUnseenCommentCounts(prev => ({ ...prev, [activeList.id]: 0 }));
      commentsAPI.markCommentsAsRead(activeList.id).catch(() => {});
    }
  }, [showCommentsModal, activeList?.id]);

  // Real-time live comments WebSocket subscription
  useEffect(() => {
    if (!subscribeCommentEvents) return;
    const unsubscribe = subscribeCommentEvents((evt) => {
      if (!evt) return;
      const targetListId = evt.listId;
      const targetSid = evt.sid;
      const matchesActive = activeList && (
        activeList.id === targetListId ||
        (targetSid && activeList.shared?.sid === targetSid)
      );

      if (evt.type === 'list:comment:new' && evt.comment) {
        const isSelf = evt.comment.isSelf ||
          String(evt.comment.userId) === String(session?._id) ||
          evt.comment.authorUsername === session?.username;

        if (matchesActive) {
          setComments(prev => {
            const exists = prev.some(c => (c.id || c._id) === (evt.comment.id || evt.comment._id));
            if (exists) return prev;
            return [...prev, evt.comment];
          });
          setTimeout(() => {
            commentsScrollRef.current?.scrollToEnd({ animated: true });
          }, 100);

          if (showCommentsModal) {
            commentsAPI.markCommentsAsRead(targetListId).catch(() => {});
          }
        }
        if (targetListId) {
          setCommentCounts(prev => ({
            ...prev,
            [targetListId]: (prev[targetListId] || 0) + 1
          }));

          // Only increment unseen count if NOT self and modal is not actively open on this list
          if (!isSelf && (!matchesActive || !showCommentsModal)) {
            setUnseenCommentCounts(prev => ({
              ...prev,
              [targetListId]: (prev[targetListId] || 0) + 1
            }));
          }
        }
      } else if (evt.type === 'list:comment:delete' && evt.commentId) {
        if (matchesActive) {
          setComments(prev => prev.filter(c => (c.id || c._id) !== evt.commentId));
        }
        if (targetListId) {
          setCommentCounts(prev => ({
            ...prev,
            [targetListId]: Math.max(0, (prev[targetListId] || 1) - 1)
          }));
          setUnseenCommentCounts(prev => ({
            ...prev,
            [targetListId]: Math.max(0, (prev[targetListId] || 1) - 1)
          }));
        }
      }
    });

    return unsubscribe;
  }, [subscribeCommentEvents, activeList, showCommentsModal, session]);

  const handleAddComment = async () => {
    const text = commentText.trim();
    if (!text || !activeList || postingComment) return;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    setPostingComment(true);
    setCommentText('');

    try {
      const res = await commentsAPI.addListComment(activeList.id, text);
      if (res?.comment) {
        setComments(prev => {
          const exists = prev.some(c => (c.id || c._id) === (res.comment.id || res.comment._id));
          if (exists) return prev;
          return [...prev, res.comment];
        });
        setCommentCounts(prev => ({
          ...prev,
          [activeList.id]: (prev[activeList.id] || 0) + 1
        }));
        setUnseenCommentCounts(prev => ({
          ...prev,
          [activeList.id]: 0
        }));
        setTimeout(() => {
          commentsScrollRef.current?.scrollToEnd({ animated: true });
        }, 100);
      }
    } catch (err) {
      console.warn('Failed to add comment:', err);
      showToast('Could not post comment.');
      setCommentText(text);
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteComment = (commentId) => {
    if (!commentId || !activeList) return;
    Alert.alert(
      'Delete Comment',
      'Are you sure you want to delete this comment?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            } catch {}
            setComments(prev => prev.filter(c => (c.id || c._id) !== commentId));
            setCommentCounts(prev => ({
              ...prev,
              [activeList.id]: Math.max(0, (prev[activeList.id] || 1) - 1)
            }));
            await commentsAPI.deleteListComment(activeList.id, commentId).catch(() => {});
          }
        }
      ]
    );
  };

  // Categorize todos into open vs done
  const todos = activeList ? (activeList.todos || []) : [];
  const openTodos = todos.filter(t => !t.done);
  const doneTodos = todos.filter(t => t.done);

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Top Main Header */}
      <View style={[styles.mainHead, { backgroundColor: colors.panel, borderBottomColor: colors.line }]}>
        <TouchableOpacity
          style={styles.headLeft}
          onPress={openRenameModal}
          activeOpacity={0.8}
        >
          <View style={styles.titleRow}>
            <Text style={[styles.listTitleText, { color: colors.ink }]} numberOfLines={1}>
              {activeList ? activeList.name : 'Lists'}
            </Text>
            {activeList && canEdit && (
              <Pencil size={14} color={colors.muted} style={{ marginLeft: 6, opacity: 0.6 }} />
            )}
          </View>
          <Text style={[styles.listSubtitleText, { color: colors.muted }]}>
            {activeList ? `${openTodos.length} open · ${doneTodos.length} done` : `${lists.length} lists`}
          </Text>
        </TouchableOpacity>

        <View style={styles.headActions}>
          {/* Clickable Online status pill showing who is online */}
          <TouchableOpacity
            style={[styles.onlinePill, { backgroundColor: colors.soft }]}
            onPress={openOnlinePresenceModal}
            activeOpacity={0.7}
          >
            <View style={styles.greenDot} />
            <Text style={[styles.onlineText, { color: colors.ink }]}>Online</Text>
          </TouchableOpacity>

          {/* Share Button */}
          {activeList && (
            <TouchableOpacity
              style={[
                styles.headIconBtn,
                { backgroundColor: isShared ? `${colors.accent}25` : colors.soft },
              ]}
              onPress={handleOpenShare}
              activeOpacity={0.7}
            >
              <Share2 size={18} color={isShared ? colors.accent : colors.ink} />
            </TouchableOpacity>
          )}

          {/* Delete List Button */}
          {activeList && (
            <TouchableOpacity
              style={[styles.headIconBtn, { backgroundColor: colors.soft }]}
              onPress={confirmDeleteList}
              activeOpacity={0.7}
            >
              <Trash2 size={18} color={colors.ink} />
            </TouchableOpacity>
          )}

          {/* User Profile Avatar in Header */}
          <TouchableOpacity
            style={{ marginLeft: 2 }}
            onPress={() => setActiveTab('settings')}
            activeOpacity={0.7}
          >
            <Avatar
              photo={session?.photo}
              name={session?.name || 'User'}
              size={34}
              backgroundColor={colors.accent}
              textColor={colors.accentInk}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Shared Persons / Collaborators Byline */}
      {isShared && (
        <TouchableOpacity
          style={[styles.sharedByline, { backgroundColor: colors.panel, borderBottomColor: colors.line }]}
          onPress={() => setShowMembersModal(true)}
          activeOpacity={0.8}
        >
          {/* Avatar stack */}
          <View style={styles.avatarStack}>
            {associatedMembers.slice(0, 3).map((m, idx) => {
              const photoUrl = resolvePhotoUrl(m.photo || (m.isSelf ? session?.photo : (m.isOwner ? activeList?.shared?.ownerPhoto : null)));
              return (
                <Avatar
                  key={m.id || idx}
                  photo={photoUrl}
                  name={m.name || (m.isSelf ? session?.name : 'User')}
                  size={26}
                  backgroundColor={colors.accent}
                  textColor={colors.accentInk}
                  isOwner={m.isOwner}
                  ownerBorderColor={colors.accent}
                  borderColor={colors.panel}
                  borderWidth={1.5}
                  style={{
                    marginLeft: idx > 0 ? -8 : 0,
                    zIndex: 10 - idx
                  }}
                />
              );
            })}
            {associatedMembers.length > 3 && (
              <View
                style={[
                  styles.stackAvatar,
                  {
                    backgroundColor: colors.soft,
                    borderColor: colors.panel,
                    marginLeft: -8,
                    zIndex: 1
                  }
                ]}
              >
                <Text style={[styles.stackAvatarText, { color: colors.muted }]}>
                  +{associatedMembers.length - 3}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.bylineTextWrap}>
            <Text style={[styles.bylineSummary, { color: colors.ink }]} numberOfLines={1}>
              {isOwn ? (
                <>
                  <Text style={{ fontWeight: '700' }}>You</Text> (Owner)
                  {associatedMembers.length > 1
                    ? ` & ${associatedMembers.find(m => !m.isSelf)?.name || `${associatedMembers.length - 1} other`}`
                    : ''}
                </>
              ) : (
                <>
                  <Text style={{ fontWeight: '700' }}>{activeList?.shared?.ownerName || 'Someone'}</Text> (Owner) & <Text style={{ fontWeight: '700' }}>You</Text>
                </>
              )}
            </Text>
          </View>

          <View style={[styles.peopleBadge, { backgroundColor: `${colors.accent}20` }]}>
            <Text style={[styles.peopleBadgeText, { color: colors.accent }]}>
              👥 {associatedMembers.length} {associatedMembers.length === 1 ? 'person' : 'people'}
            </Text>
          </View>

          <Text style={[styles.permText, { color: colors.muted }]}>
            • {canEdit ? 'You can edit' : 'View only'}
          </Text>
        </TouchableOpacity>
      )}

      {/* Lists Horizontal Selector */}
      <View style={[styles.listsBar, { backgroundColor: colors.panel, borderBottomColor: colors.line }]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.listsScroll}
        >
          {lists.map(list => {
            const isSelected = activeList && list.id === activeList.id;
            const count = (list.todos || []).filter(t => !t.done).length;
            return (
              <TouchableOpacity
                key={list.id}
                style={[
                  styles.listPill,
                  {
                    backgroundColor: isSelected ? colors.soft : 'transparent',
                    borderColor: isSelected ? colors.accent : colors.line,
                  },
                ]}
                onPress={() => {
                  try {
                    Haptics.selectionAsync();
                  } catch {}
                  selectList(list.id);
                }}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.listPillText,
                    { color: isSelected ? colors.ink : colors.muted },
                    isSelected && { fontWeight: '700' },
                  ]}
                >
                  {list.name}
                </Text>
                {count > 0 && (
                  <View style={[styles.pillBadge, { backgroundColor: isSelected ? colors.accent : colors.soft }]}>
                    <Text
                      style={[
                        styles.pillBadgeText,
                        { color: isSelected ? colors.accentInk : colors.muted },
                      ]}
                    >
                      {count}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}

          <TouchableOpacity
            style={[styles.addListBtn, { borderColor: colors.line, backgroundColor: colors.soft }]}
            onPress={() => setShowAddListModal(true)}
            activeOpacity={0.7}
          >
            <FolderPlus size={16} color={colors.accent} />
            <Text style={[styles.addListText, { color: colors.accent }]}>New List</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Todo List Content */}
      {lists.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={[styles.emptyTitle, { color: colors.ink }]}>No lists in your account</Text>
          <Text style={[styles.emptySubtitle, { color: colors.muted }]}>
            Create your first list above or pull down to refresh.
          </Text>
          <TouchableOpacity
            style={[styles.createFirstBtn, { backgroundColor: colors.accent }]}
            onPress={() => setShowAddListModal(true)}
          >
            <Text style={{ color: colors.accentInk, fontWeight: '700' }}>Create a List</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={styles.todosContainer}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={boardLoading}
              onRefresh={fetchBoard}
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
        >
          {/* Open Todos */}
          {openTodos.map(item => renderTodoRow(item))}

          {/* Collapsible Done Section (Exact Match: "v DONE • 1") */}
          {doneTodos.length > 0 && (
            <View style={styles.doneSection}>
              <TouchableOpacity
                style={styles.doneHeader}
                onPress={() => setDoneCollapsed(!doneCollapsed)}
                activeOpacity={0.7}
              >
                {doneCollapsed ? (
                  <ChevronRight size={16} color={colors.muted} />
                ) : (
                  <ChevronDown size={16} color={colors.muted} />
                )}
                <Text style={[styles.doneHeaderText, { color: colors.muted }]}>
                  DONE • {doneTodos.length}
                </Text>
              </TouchableOpacity>

              {!doneCollapsed && doneTodos.map(item => renderTodoRow(item))}
            </View>
          )}
        </ScrollView>
      )}

      {/* Active Recording Bar Overlay */}
      {isRecording && (
        <View style={[styles.recordingBar, { backgroundColor: colors.panel, borderTopColor: colors.line }]}>
          <View style={styles.recordingLeft}>
            <Animated.View style={[styles.recordPulseDot, { opacity: pulseAnim }]} />
            <Text style={[styles.recordingTimerText, { color: colors.ink }]}>
              Recording audio note: {fmtDur(recordingDuration)}
            </Text>
          </View>
          <View style={styles.recordingRight}>
            <TouchableOpacity
              style={[styles.recCancelBtn, { backgroundColor: colors.soft }]}
              onPress={() => stopVoiceRecording(false)}
            >
              <Text style={{ color: colors.danger, fontWeight: '600' }}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.recSaveBtn, { backgroundColor: colors.accent }]}
              onPress={() => stopVoiceRecording(true)}
            >
              <Text style={{ color: colors.accentInk, fontWeight: '700' }}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Add Task, Mic & Comment Composer Bar */}
      {activeList && (
        <View
          style={[
            styles.inputBar,
            {
              backgroundColor: colors.panel,
              borderTopColor: colors.line,
              paddingBottom: isKeyboardVisible
                ? 10
                : Math.max(insets.bottom, 10),
            }
          ]}
        >
          <TextInput
            style={[styles.textInput, { backgroundColor: colors.soft, color: colors.ink }]}
            placeholder="Add todo"
            placeholderTextColor={colors.muted}
            value={newTodoText}
            onChangeText={setNewTodoText}
            onSubmitEditing={handleAddTodo}
            returnKeyType="done"
            onFocus={() => {
              setTimeout(() => {
                scrollViewRef.current?.scrollToEnd({ animated: true });
              }, 120);
            }}
          />

          {/* Plus Button (Add Task) - First */}
          <TouchableOpacity
            style={[
              styles.addBtn,
              { backgroundColor: newTodoText.trim() ? colors.accent : colors.soft },
            ]}
            onPress={handleAddTodo}
            disabled={!newTodoText.trim() || isSavingAudio}
            activeOpacity={0.8}
            aria-label="Add task"
          >
            {isSavingAudio ? (
              <ActivityIndicator size="small" color={colors.ink} />
            ) : (
              <Plus size={20} color={newTodoText.trim() ? colors.accentInk : colors.muted} />
            )}
          </TouchableOpacity>

          {/* Voice Note Button - Second */}
          <TouchableOpacity
            style={[
              styles.composerIconBtn,
              { backgroundColor: isRecording ? colors.danger : colors.soft },
            ]}
            onPress={isRecording ? () => stopVoiceRecording(true) : startVoiceRecording}
            disabled={isSavingAudio}
            activeOpacity={0.8}
            aria-label="Voice note"
          >
            <AudioWaveform
              size={18}
              color={isRecording ? '#FFF' : colors.ink}
            />
          </TouchableOpacity>

          {/* Comments Button - Third */}
          <TouchableOpacity
            style={[
              styles.composerIconBtn,
              { backgroundColor: showCommentsModal ? colors.accent : colors.soft },
            ]}
            onPress={() => {
              try { Haptics.selectionAsync(); } catch {}
              if (activeList?.id) {
                setUnseenCommentCounts(c => ({ ...c, [activeList.id]: 0 }));
                commentsAPI.markCommentsAsRead(activeList.id).catch(() => {});
              }
              setShowCommentsModal(true);
            }}
            activeOpacity={0.8}
            aria-label="List comments"
          >
            <MessageSquare
              size={18}
              color={showCommentsModal ? colors.accentInk : colors.ink}
            />
            {activeUnseenCount > 0 && (
              <View style={[styles.inlineCommentBadge, { backgroundColor: colors.accent, borderColor: colors.panel }]}>
                <Text style={[styles.inlineCommentBadgeText, { color: colors.accentInk }]}>
                  {activeUnseenCount > 99 ? '99+' : activeUnseenCount}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* "Who's Online" Modal */}
      <Modal
        visible={showOnlineModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowOnlineModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.onlineModalCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            <View style={styles.shareModalHeader}>
              <View style={styles.modalTitleBox}>
                <View style={styles.greenDotLg} />
                <View style={{ marginLeft: 8 }}>
                  <Text style={[styles.shareModalTitle, { color: colors.ink }]}>Who's Online</Text>
                  <Text style={[styles.memberSubText, { color: colors.muted }]}>
                    {onlineMemberCount} {onlineMemberCount === 1 ? 'teammate' : 'teammates'} online now
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setShowOnlineModal(false)}>
                <X size={20} color={colors.muted} />
              </TouchableOpacity>
            </View>

            {/* Filter Tabs: Online vs All Team */}
            <View style={[styles.onlineTabsRow, { backgroundColor: colors.soft }]}>
              <TouchableOpacity
                style={[
                  styles.onlineTabBtn,
                  onlineFilter === 'online' && [styles.onlineTabBtnOn, { backgroundColor: colors.panel }]
                ]}
                onPress={() => setOnlineFilter('online')}
              >
                <View style={[styles.greenDotSm, { marginRight: 5 }]} />
                <Text style={[styles.onlineTabText, { color: colors.ink }]}>Online ({onlineMemberCount})</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.onlineTabBtn,
                  onlineFilter === 'all' && [styles.onlineTabBtnOn, { backgroundColor: colors.panel }]
                ]}
                onPress={() => setOnlineFilter('all')}
              >
                <Text style={[styles.onlineTabText, { color: colors.ink }]}>All Team ({presenceUsers.length})</Text>
              </TouchableOpacity>
            </View>

            {/* Search Input */}
            <View style={[styles.onlineSearchWrap, { backgroundColor: colors.soft }]}>
              <Search size={14} color={colors.muted} style={{ marginLeft: 10 }} />
              <TextInput
                style={[styles.onlineSearchInput, { color: colors.ink }]}
                placeholder="Search teammates…"
                placeholderTextColor={colors.muted}
                value={onlineSearch}
                onChangeText={setOnlineSearch}
              />
            </View>

            {/* Members List */}
            {loadingPresence ? (
              <ActivityIndicator color={colors.accent} style={{ padding: 30 }} />
            ) : (
              <ScrollView style={{ maxHeight: 280, marginTop: 10 }}>
                {filteredPresenceUsers.length === 0 ? (
                  <View style={{ padding: 25, alignItems: 'center' }}>
                    <Text style={{ color: colors.muted, fontSize: 13 }}>No teammates found.</Text>
                  </View>
                ) : (
                  filteredPresenceUsers.map((u, idx) => {
                    const uUser = (u.u || u.username || '').toLowerCase();
                    const isSelf = session?.username && uUser === session.username.toLowerCase();
                    const isOnline = isSelf || (u.isOnline ?? onlineUsernames.has(uUser));
                    const photoUrl = resolvePhotoUrl((isSelf ? session?.photo : null) || u.photo);

                    return (
                      <View key={u.u || idx} style={[styles.presenceRow, { borderBottomColor: colors.line }]}>
                        <View style={styles.presenceAvatarWrap}>
                          <Avatar
                            photo={photoUrl}
                            name={isSelf ? (session?.name || u.name) : (u.name || u.u || 'User')}
                            size={36}
                            backgroundColor={colors.accent}
                            textColor={colors.accentInk}
                          />
                          <View style={[styles.avatarStatusBadge, { backgroundColor: isOnline ? '#10B981' : colors.muted }]} />
                        </View>

                        <View style={styles.memberInfo}>
                          <View style={styles.memberNameLine}>
                            <Text style={[styles.memberNameText, { color: colors.ink }]}>
                              {isSelf ? (session?.name || u.name || u.u) : (u.name || u.u)}
                            </Text>
                            {isSelf && (
                              <View style={[styles.youTag, { backgroundColor: colors.soft }]}>
                                <Text style={[styles.youTagText, { color: colors.accent }]}>You</Text>
                              </View>
                            )}
                          </View>
                          <Text style={[styles.memberRoleText, { color: colors.muted }]}>
                            @{u.u || u.username || ''} • {u.role || 'Member'}
                          </Text>
                        </View>

                        <View style={[styles.rolePill, { backgroundColor: isOnline ? '#10B98120' : colors.soft }]}>
                          <Text style={[styles.rolePillText, { color: isOnline ? '#10B981' : colors.muted }]}>
                            {isOnline ? 'Online' : 'Offline'}
                          </Text>
                        </View>
                      </View>
                    );
                  })
                )}
              </ScrollView>
            )}

            <TouchableOpacity
              style={[styles.onlineCloseBtn, { backgroundColor: colors.soft }]}
              onPress={() => setShowOnlineModal(false)}
            >
              <Text style={{ color: colors.ink, fontWeight: '600' }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Share List Modal */}
      <Modal
        visible={showShareModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowShareModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.shareModalCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            <View style={styles.shareModalHeader}>
              <Text style={[styles.shareModalTitle, { color: colors.ink }]}>Share List</Text>
              <TouchableOpacity onPress={() => setShowShareModal(false)}>
                <X size={20} color={colors.muted} />
              </TouchableOpacity>
            </View>

            {shareLoading ? (
              <ActivityIndicator color={colors.accent} style={{ padding: 25 }} />
            ) : (
              <>
                <Text style={[styles.shareModalDesc, { color: colors.muted }]}>
                  Anyone with this link can collaborate on "{activeList?.name}".
                </Text>

                {/* Mode Selector */}
                <View style={[styles.shareModeBox, { backgroundColor: colors.soft }]}>
                  <TouchableOpacity
                    style={[
                      styles.shareModeBtn,
                      shareMode === 'edit' && [styles.shareModeBtnOn, { backgroundColor: colors.panel }],
                    ]}
                    onPress={() => changeShareMode('edit')}
                  >
                    <Edit3 size={15} color={shareMode === 'edit' ? colors.accent : colors.muted} />
                    <Text style={[styles.shareModeText, { color: colors.ink }]}>Can edit</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.shareModeBtn,
                      shareMode === 'view' && [styles.shareModeBtnOn, { backgroundColor: colors.panel }],
                    ]}
                    onPress={() => changeShareMode('view')}
                  >
                    <Eye size={15} color={shareMode === 'view' ? colors.accent : colors.muted} />
                    <Text style={[styles.shareModeText, { color: colors.ink }]}>View only</Text>
                  </TouchableOpacity>
                </View>

                {/* Copy Link & System Share */}
                <View style={styles.shareActionsCol}>
                  <TouchableOpacity
                    style={[styles.shareActionBtn, { backgroundColor: colors.accent }]}
                    onPress={copyShareLink}
                  >
                    <Copy size={16} color={colors.accentInk} />
                    <Text style={[styles.shareActionBtnText, { color: colors.accentInk }]}>
                      Copy Share Link
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.shareActionBtnSec, { backgroundColor: colors.soft }]}
                    onPress={shareViaSystem}
                  >
                    <Share2 size={16} color={colors.ink} />
                    <Text style={[styles.shareActionBtnTextSec, { color: colors.ink }]}>
                      Share via Apps…
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* People associated in share sheet */}
                {associatedMembers.length > 0 && (
                  <View style={[styles.shareSheetMembers, { borderTopColor: colors.line }]}>
                    <Text style={[styles.shareSheetMembersTitle, { color: colors.muted }]}>
                      👥 People associated ({associatedMembers.length})
                    </Text>
                    <ScrollView style={{ maxHeight: 120 }}>
                      {associatedMembers.map((m, idx) => {
                        const photoUrl = resolvePhotoUrl(m.photo || (m.isSelf ? session?.photo : (m.isOwner ? activeList?.shared?.ownerPhoto : null)));
                        return (
                          <View key={m.id || idx} style={styles.shareSheetMemberRow}>
                            <Avatar
                              photo={photoUrl}
                              name={m.name || 'User'}
                              size={24}
                              backgroundColor={colors.accent}
                              textColor={colors.accentInk}
                              isOwner={m.isOwner}
                              ownerBorderColor={colors.accent}
                              style={{ marginRight: 8 }}
                            />
                            <Text style={[styles.smMemberName, { color: colors.ink }]} numberOfLines={1}>
                              {m.name} {m.isSelf ? '(You)' : ''}
                            </Text>
                            <Text style={[styles.smMemberRole, { color: colors.muted }]}>
                              {m.isOwner ? 'Owner' : (m.role === 'editor' ? 'Editor' : 'Viewer')}
                            </Text>
                          </View>
                        );
                      })}
                    </ScrollView>
                  </View>
                )}

                {isShared && isOwn && (
                  <TouchableOpacity
                    style={styles.stopSharingBtn}
                    onPress={stopSharing}
                  >
                    <Text style={{ color: colors.danger, fontWeight: '600', fontSize: 13 }}>
                      Stop Sharing (Make Private)
                    </Text>
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Collaborators / Shared Members Modal */}
      <Modal
        visible={showMembersModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMembersModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.membersModalCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            <View style={styles.shareModalHeader}>
              <View style={styles.modalTitleBox}>
                <Text style={{ fontSize: 20 }}>👥</Text>
                <View style={{ marginLeft: 8 }}>
                  <Text style={[styles.shareModalTitle, { color: colors.ink }]}>Associated with this file</Text>
                  <Text style={[styles.memberSubText, { color: colors.muted }]}>
                    {associatedMembers.length} {associatedMembers.length === 1 ? 'person is' : 'people are'} associated with "{activeList?.name}"
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setShowMembersModal(false)}>
                <X size={20} color={colors.muted} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 320, marginTop: 14 }}>
              {associatedMembers.map((m, idx) => {
                const photoUrl = resolvePhotoUrl(m.photo || (m.isSelf ? session?.photo : (m.isOwner ? activeList?.shared?.ownerPhoto : null)));
                return (
                  <View key={m.id || idx} style={[styles.memberRow, { borderBottomColor: colors.line }]}>
                    <Avatar
                      photo={photoUrl}
                      name={m.name || 'User'}
                      size={36}
                      backgroundColor={colors.accent}
                      textColor={colors.accentInk}
                      isOwner={m.isOwner}
                      ownerBorderColor={colors.star}
                      style={{ marginRight: 12 }}
                    />
                  <View style={styles.memberInfo}>
                    <View style={styles.memberNameLine}>
                      <Text style={[styles.memberNameText, { color: colors.ink }]}>
                        {m.name}
                      </Text>
                      {m.isSelf && (
                        <View style={[styles.youTag, { backgroundColor: colors.soft }]}>
                          <Text style={[styles.youTagText, { color: colors.accent }]}>You</Text>
                        </View>
                      )}
                    </View>
                    <Text style={[styles.memberRoleText, { color: colors.muted }]}>
                      {m.username ? `@${m.username} • ` : ''}
                      {m.isOwner ? 'Owner' : (canEdit ? 'Can edit' : 'View only')}
                    </Text>
                  </View>
                  <View style={[styles.rolePill, { backgroundColor: m.isOwner ? `${colors.star}25` : colors.soft }]}>
                    <Text style={[styles.rolePillText, { color: m.isOwner ? colors.star : colors.ink }]}>
                      {m.isOwner ? 'Owner' : (m.role === 'editor' ? 'Editor' : 'Viewer')}
                    </Text>
                  </View>
                </View>
              );
            })}
            </ScrollView>

            <View style={styles.membersFoot}>
              <TouchableOpacity
                style={[styles.footShareBtn, { backgroundColor: colors.accent }]}
                onPress={() => {
                  setShowMembersModal(false);
                  handleOpenShare();
                }}
              >
                <Share2 size={15} color={colors.accentInk} />
                <Text style={{ color: colors.accentInk, fontWeight: '700', marginLeft: 6 }}>Share</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.footCloseBtn, { backgroundColor: colors.soft }]}
                onPress={() => setShowMembersModal(false)}
              >
                <Text style={{ color: colors.ink, fontWeight: '600' }}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Rename List Modal */}
      <Modal
        visible={showRenameModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowRenameModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[
            styles.modalOverlay,
            Platform.OS === 'android' && isKeyboardVisible && keyboardHeight > 0 && {
              justifyContent: 'flex-end',
              paddingBottom: keyboardHeight + 16,
            }
          ]}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            <Text style={[styles.modalTitle, { color: colors.ink }]}>Rename List</Text>
            <TextInput
              style={[styles.modalInput, { backgroundColor: colors.soft, color: colors.ink, borderColor: colors.line }]}
              placeholder="List name"
              placeholderTextColor={colors.muted}
              value={renameText}
              onChangeText={setRenameText}
              autoFocus
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={[styles.modalBtnCancel, { backgroundColor: colors.soft }]}
                onPress={() => setShowRenameModal(false)}
              >
                <Text style={{ color: colors.ink, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtnConfirm, { backgroundColor: colors.accent }]}
                onPress={handleRenameList}
              >
                <Text style={{ color: colors.accentInk, fontWeight: '700' }}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Create List Modal */}
      <Modal
        visible={showAddListModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAddListModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[
            styles.modalOverlay,
            Platform.OS === 'android' && isKeyboardVisible && keyboardHeight > 0 && {
              justifyContent: 'flex-end',
              paddingBottom: keyboardHeight + 16,
            }
          ]}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            <Text style={[styles.modalTitle, { color: colors.ink }]}>Create New List</Text>
            <TextInput
              style={[styles.modalInput, { backgroundColor: colors.soft, color: colors.ink, borderColor: colors.line }]}
              placeholder="e.g. Work, Ideas, Client Sprint"
              placeholderTextColor={colors.muted}
              value={newListName}
              onChangeText={setNewListName}
              autoFocus
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={[styles.modalBtnCancel, { backgroundColor: colors.soft }]}
                onPress={() => setShowAddListModal(false)}
              >
                <Text style={{ color: colors.ink, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtnConfirm, { backgroundColor: colors.accent }]}
                onPress={handleCreateList}
              >
                <Text style={{ color: colors.accentInk, fontWeight: '700' }}>Create</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Live Comments Modal (Half / Pop Up screen with corner cross icon) */}
      <Modal
        visible={showCommentsModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCommentsModal(false)}
      >
        <KeyboardAvoidingView
          style={[
            styles.modalOverlay,
            isKeyboardVisible && {
              justifyContent: 'flex-end',
              paddingBottom: Platform.OS === 'android' ? (keyboardHeight > 0 ? keyboardHeight + 8 : 16) : 16,
            }
          ]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setShowCommentsModal(false)}
          />
          <View
            style={[
              styles.commentPopupCard,
              {
                backgroundColor: colors.panel,
                borderColor: colors.line,
                maxHeight: isKeyboardVisible
                  ? Math.max(240, windowHeight - (keyboardHeight || 300) - (Platform.OS === 'android' ? 65 : 85))
                  : '82%',
              }
            ]}
          >
            {/* Header with Title and Corner Cross Icon */}
            <View style={[styles.commentModalHeader, { borderBottomColor: colors.line }]}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <MessageSquare size={17} color={colors.accent} style={{ marginRight: 6 }} />
                  <Text style={[styles.commentModalTitle, { color: colors.ink }]} numberOfLines={1}>
                    Comments
                  </Text>
                  <View style={[styles.commentCountPill, { backgroundColor: colors.soft }]}>
                    <Text style={[styles.commentCountPillText, { color: colors.accent }]}>
                      {comments.length}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.commentModalSubtitle, { color: colors.muted }]} numberOfLines={1}>
                  {activeList?.name || 'List'} · Live discussion
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.closeIconBtn, { backgroundColor: colors.soft }]}
                onPress={() => setShowCommentsModal(false)}
                activeOpacity={0.7}
              >
                <X size={18} color={colors.ink} />
              </TouchableOpacity>
            </View>

            {/* Comments List */}
            <ScrollView
              ref={commentsScrollRef}
              style={styles.commentsList}
              contentContainerStyle={comments.length === 0 ? styles.commentsEmptyScroll : styles.commentsContent}
              keyboardShouldPersistTaps="handled"
            >
              {loadingComments ? (
                <View style={styles.commentsLoadingWrap}>
                  <ActivityIndicator size="small" color={colors.accent} />
                  <Text style={[styles.commentsMutedText, { color: colors.muted, marginTop: 8 }]}>
                    Loading comments…
                  </Text>
                </View>
              ) : comments.length === 0 ? (
                <View style={styles.commentsEmptyWrap}>
                  <MessageSquare size={36} color={colors.muted} style={{ opacity: 0.4, marginBottom: 8 }} />
                  <Text style={[styles.commentsEmptyTitle, { color: colors.ink }]}>
                    No comments yet
                  </Text>
                  <Text style={[styles.commentsMutedText, { color: colors.muted }]}>
                    Start the discussion on "{activeList?.name}".
                  </Text>
                </View>
              ) : (
                comments.map((c) => {
                  const isOwn = c.isSelf || String(c.userId) === String(session?._id) || c.authorUsername === session?.username;
                  const canDelete = isOwn || session?.role === 'admin';
                  return (
                    <View
                      key={c.id || c._id}
                      style={[styles.commentItem, { backgroundColor: colors.soft, borderColor: colors.line }]}
                    >
                      <View style={styles.commentItemHead}>
                        <Avatar
                          photo={resolvePhotoUrl(c.authorPhoto || (isOwn ? session?.photo : null))}
                          name={c.authorName || 'User'}
                          size={28}
                          backgroundColor={colors.accent}
                          textColor={colors.accentInk}
                        />
                        <View style={styles.commentAuthorMeta}>
                          <Text style={[styles.commentAuthorName, { color: colors.ink }]} numberOfLines={1}>
                            {c.authorName || c.authorUsername}
                            {isOwn ? <Text style={{ color: colors.accent, fontWeight: '700' }}> (You)</Text> : ''}
                          </Text>
                          <Text style={[styles.commentTimeText, { color: colors.muted }]}>
                            @{c.authorUsername} · {formatCommentTime(c.createdAt)}
                          </Text>
                        </View>

                        {canDelete && (
                          <TouchableOpacity
                            style={styles.commentDeleteBtn}
                            onPress={() => handleDeleteComment(c.id || c._id)}
                            activeOpacity={0.7}
                          >
                            <Trash2 size={14} color={colors.danger} />
                          </TouchableOpacity>
                        )}
                      </View>

                      <Text style={[styles.commentBodyText, { color: colors.ink }]}>
                        {c.text}
                      </Text>
                    </View>
                  );
                })
              )}
            </ScrollView>

            {/* Comment Composer Input */}
            <View style={[styles.commentInputRow, { backgroundColor: colors.panel, borderTopColor: colors.line }]}>
              <TextInput
                style={[styles.commentTextInput, { backgroundColor: colors.soft, color: colors.ink }]}
                placeholder="Write a comment…"
                placeholderTextColor={colors.muted}
                value={commentText}
                onChangeText={setCommentText}
                onSubmitEditing={handleAddComment}
                returnKeyType="send"
                maxLength={2000}
                onFocus={() => {
                  setTimeout(() => {
                    commentsScrollRef.current?.scrollToEnd({ animated: true });
                  }, 120);
                }}
              />
              <TouchableOpacity
                style={[
                  styles.commentSendBtn,
                  { backgroundColor: commentText.trim() ? colors.accent : colors.soft }
                ]}
                onPress={handleAddComment}
                disabled={!commentText.trim() || postingComment}
                activeOpacity={0.8}
              >
                {postingComment ? (
                  <ActivityIndicator size="small" color={colors.accentInk} />
                ) : (
                  <Plus size={18} color={commentText.trim() ? colors.accentInk : colors.muted} />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );

  // Todo row renderer
  function renderTodoRow(item) {
    const hasAudio = !!item.audio?.src;
    const isThisPlaying = playingTodoId === item.id && isPlaying;
    const isEditing = editingTodoId === item.id;

    return (
      <View
        key={item.id}
        style={[
          styles.todoItem,
          {
            backgroundColor: colors.panel,
            borderColor: colors.line,
          },
          item.done && { opacity: 0.75 },
        ]}
      >
        {/* Checkbox button */}
        <TouchableOpacity
          style={styles.checkBtn}
          onPress={() => {
            try {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            } catch {}
            toggleTodo(activeList.id, item.id);
          }}
          activeOpacity={0.7}
        >
          {item.done ? (
            <View style={[styles.checkedBox, { backgroundColor: colors.accent }]}>
              <Check size={14} color={colors.accentInk} strokeWidth={3} />
            </View>
          ) : (
            <Circle size={22} color={colors.muted} strokeWidth={1.8} />
          )}
        </TouchableOpacity>

        {/* Task text & Voice Note player */}
        <View style={styles.todoMain}>
          {isEditing ? (
            <TextInput
              style={[styles.inlineEditInput, { color: colors.ink, borderBottomColor: colors.accent }]}
              value={editingTodoText}
              onChangeText={setEditingTodoText}
              onBlur={handleSaveTodoEdit}
              onSubmitEditing={handleSaveTodoEdit}
              autoFocus
            />
          ) : (
            <TouchableOpacity
              onPress={() => {
                if (!item.done && canEdit) {
                  setEditingTodoId(item.id);
                  setEditingTodoText(item.text);
                }
              }}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.todoText,
                  { color: colors.ink },
                  item.done && [styles.todoTextDone, { color: colors.muted }],
                ]}
              >
                {item.text}
              </Text>
            </TouchableOpacity>
          )}

          {/* Interactive Voice Note Audio Player */}
          {hasAudio && (
            <TouchableOpacity
              style={[
                styles.audioPlayerPill,
                { backgroundColor: isThisPlaying ? `${colors.accent}25` : colors.soft },
              ]}
              onPress={() => togglePlayAudio(item)}
              activeOpacity={0.8}
            >
              <View style={styles.playIconBox}>
                {isThisPlaying ? (
                  <Pause size={13} color={colors.accent} />
                ) : (
                  <Play size={13} color={colors.accent} />
                )}
              </View>
              <Text style={[styles.audioWaveText, { color: colors.accent }]}>
                {isThisPlaying ? '● ● ●' : 'ılılı'}
              </Text>
              <Text style={[styles.audioTimeText, { color: colors.muted }]}>
                {isThisPlaying && playbackTime > 0
                  ? `${fmtDur(playbackTime)} / ${fmtDur(item.audio.dur)}`
                  : fmtDur(item.audio.dur)}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Star & Delete actions */}
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => {
              try {
                Haptics.selectionAsync();
              } catch {}
              starTodo(activeList.id, item.id);
            }}
          >
            <Star
              size={18}
              color={item.starred ? colors.star : colors.muted}
              fill={item.starred ? colors.star : 'transparent'}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => {
              try {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              } catch {}
              deleteTodo(activeList.id, item.id);
            }}
          >
            <X size={17} color={colors.muted} />
          </TouchableOpacity>
        </View>
      </View>
    );
  }
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  mainHead: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  headLeft: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  listTitleText: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  listSubtitleText: {
    fontSize: 13,
    marginTop: 2,
  },
  headActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  onlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 14,
  },
  greenDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  greenDotSm: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },
  greenDotLg: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#10B981',
  },
  onlineText: {
    fontSize: 12,
    fontWeight: '600',
  },
  headIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sharedByline: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderBottomWidth: 1,
    gap: 8,
  },
  avatarStack: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stackAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  stackAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 13,
  },
  stackAvatarText: {
    fontSize: 10,
    fontWeight: '700',
  },
  bylineTextWrap: {
    flexShrink: 1,
  },
  bylineSummary: {
    fontSize: 12,
  },
  peopleBadge: {
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  peopleBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  permText: {
    fontSize: 11,
  },
  listsBar: {
    borderBottomWidth: 1,
    paddingVertical: 8,
  },
  listsScroll: {
    paddingHorizontal: 16,
    gap: 8,
    alignItems: 'center',
  },
  listPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
  },
  listPillText: {
    fontSize: 13,
  },
  pillBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
  },
  pillBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  addListBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    gap: 5,
  },
  addListText: {
    fontSize: 13,
    fontWeight: '600',
  },
  todosContainer: {
    padding: 16,
    paddingBottom: 110,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 30,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    marginTop: 14,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
  },
  createFirstBtn: {
    marginTop: 18,
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: 14,
  },
  todoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 9,
    gap: 12,
  },
  checkBtn: {
    padding: 2,
  },
  checkedBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todoMain: {
    flex: 1,
  },
  todoText: {
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: '500',
  },
  todoTextDone: {
    textDecorationLine: 'line-through',
  },
  inlineEditInput: {
    fontSize: 14.5,
    lineHeight: 20,
    borderBottomWidth: 1.5,
    paddingVertical: 2,
  },
  audioPlayerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 14,
    marginTop: 6,
  },
  playIconBox: {
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioWaveText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  audioTimeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionBtn: {
    padding: 6,
  },
  doneSection: {
    marginTop: 16,
  },
  doneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 6,
    marginBottom: 6,
  },
  doneHeaderText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  recordingBar: {
    position: 'absolute',
    bottom: 74,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  recordingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  recordPulseDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#EF4444',
  },
  recordingTimerText: {
    fontSize: 13,
    fontWeight: '600',
  },
  recordingRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  recCancelBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  recSaveBtn: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    gap: 8,
  },
  textInput: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  composerIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  inlineCommentBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
  },
  inlineCommentBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  onlineModalCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
  },
  onlineTabsRow: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 4,
    marginTop: 12,
    marginBottom: 10,
  },
  onlineTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: 9,
  },
  onlineTabBtnOn: {
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  onlineTabText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  onlineSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    height: 38,
    marginBottom: 8,
  },
  onlineSearchInput: {
    flex: 1,
    height: 38,
    paddingHorizontal: 8,
    fontSize: 13,
  },
  presenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  presenceAvatarWrap: {
    position: 'relative',
  },
  avatarStatusBadge: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#FFF',
  },
  onlineCloseBtn: {
    marginTop: 14,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 12,
  },
  shareModalCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
  },
  shareModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  modalTitleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  shareModalTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  memberSubText: {
    fontSize: 12,
    marginTop: 2,
  },
  shareModalDesc: {
    fontSize: 13,
    marginBottom: 16,
    lineHeight: 18,
  },
  shareModeBox: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  shareModeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 10,
  },
  shareModeBtnOn: {
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  shareModeText: {
    fontSize: 13,
    fontWeight: '600',
  },
  shareActionsCol: {
    gap: 10,
  },
  shareActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
  },
  shareActionBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  shareActionBtnSec: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
  },
  shareActionBtnTextSec: {
    fontSize: 14,
    fontWeight: '600',
  },
  shareSheetMembers: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  shareSheetMembersTitle: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
  },
  shareSheetMemberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    gap: 8,
  },
  smMemberAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  smMemberAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
  },
  smMemberAvatarText: {
    fontSize: 9,
    fontWeight: '700',
  },
  smMemberName: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
  },
  smMemberRole: {
    fontSize: 11,
  },
  stopSharingBtn: {
    marginTop: 16,
    alignItems: 'center',
    paddingVertical: 6,
  },
  membersModalCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  memberAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  memberAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 19,
  },
  ownerBorder: {
    borderWidth: 2,
    borderColor: '#E2A21A',
  },
  memberAvatarText: {
    fontSize: 14,
    fontWeight: '700',
  },
  memberInfo: {
    flex: 1,
  },
  memberNameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  memberNameText: {
    fontSize: 14,
    fontWeight: '600',
  },
  youTag: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
  },
  youTagText: {
    fontSize: 10,
    fontWeight: '700',
  },
  memberRoleText: {
    fontSize: 12,
    marginTop: 2,
  },
  rolePill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  rolePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  membersFoot: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  footShareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
  },
  footCloseBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
  },
  modalCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 14,
  },
  modalInput: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14,
    marginBottom: 16,
  },
  modalBtns: {
    flexDirection: 'row',
    gap: 10,
  },
  modalBtnCancel: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 12,
  },
  modalBtnConfirm: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 12,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  floatingCommentBtn: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 6,
    zIndex: 999,
  },
  floatingBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  floatingBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  commentPopupCard: {
    width: '92%',
    maxWidth: 480,
    maxHeight: '82%',
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    zIndex: 10,
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
  },
  commentModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  commentModalTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  commentCountPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
    marginLeft: 6,
  },
  commentCountPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  commentModalSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  closeIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentsList: {
    flexGrow: 1,
    minHeight: 180,
    maxHeight: 380,
  },
  commentsContent: {
    padding: 14,
    gap: 10,
  },
  commentsEmptyScroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 30,
  },
  commentsEmptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentsEmptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 4,
  },
  commentsMutedText: {
    fontSize: 13,
    textAlign: 'center',
  },
  commentsLoadingWrap: {
    padding: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentItem: {
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
  },
  commentItemHead: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  commentAuthorMeta: {
    flex: 1,
    marginLeft: 10,
  },
  commentAuthorName: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  commentTimeText: {
    fontSize: 11,
    marginTop: 1,
  },
  commentDeleteBtn: {
    padding: 6,
  },
  commentBodyText: {
    fontSize: 14,
    lineHeight: 20,
  },
  commentInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    gap: 8,
  },
  commentTextInput: {
    flex: 1,
    height: 40,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  commentSendBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
