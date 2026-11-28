import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Modal,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ActivityIndicator,
  Share as NativeShare,
  Linking,
  Keyboard,
  Animated
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Haptics } from '../utils/haptics';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Plus,
  Search,
  Star,
  Trash2,
  FileText,
  ArrowLeft,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Heading1,
  Heading2,
  Heading3,
  Type,
  List,
  ListOrdered,
  ListTodo,
  Quote,
  Code,
  Minus,
  Link as LinkIcon,
  Image as ImageIcon,
  Table,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Indent,
  Outdent,
  RemoveFormatting,
  Mic,
  Globe,
  Share2,
  Copy,
  ExternalLink,
  Download,
  X,
  Check,
  Pencil,
  Eye,
  Users,
  Palette,
  Undo2,
  Redo2,
  RefreshCw,
  MoreVertical
} from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { AppHeader } from '../components/AppHeader';
import { Avatar } from '../components/Avatar';
import { notesAPI, sharesAPI, authAPI, journalAPI } from '../services/api';
import { resolvePhotoUrl } from '../utils/constants';
import { htmlToMarkdown, markdownToHtml } from '../utils/noteParser';
import { NotePreviewRenderer } from '../components/NotePreviewRenderer';

function timeAgo(date) {
  if (!date) return 'recently';
  const d = new Date(date);
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function cleanSnippet(htmlOrText = '') {
  if (!htmlOrText) return 'Empty note';
  const text = htmlOrText.replace(/<[^>]*>/g, ' ').replace(/[#*`>-]/g, '').trim();
  return text || 'Empty note';
}

function slugify(text) {
  return (text || 'note')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'note';
}

export const NotesScreen = () => {
  const {
    colors,
    session,
    board,
    boardLoading,
    fetchBoard,
    createNote,
    updateNote,
    deleteNote,
    starNote,
    showToast
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNote, setSelectedNote] = useState(null);
  const [editorTitle, setEditorTitle] = useState('');
  const [editorBody, setEditorBody] = useState('');
  const [noteContentLoading, setNoteContentLoading] = useState(false);
  const [onlyStarred, setOnlyStarred] = useState(false);

  // History for Undo/Redo
  const [history, setHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  // Text selection tracking
  const [selection, setSelection] = useState({ start: 0, end: 0 });

  // Sheets & Modals state
  const [showPublishSheet, setShowPublishSheet] = useState(false);
  const [showShareSheet, setShowShareSheet] = useState(false);
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showOnlineModal, setShowOnlineModal] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  // Subbars state
  const [showColorBar, setShowColorBar] = useState(false);
  const [showLinkBar, setShowLinkBar] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [showImageModal, setShowImageModal] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [editorMode, setEditorMode] = useState('edit'); // 'edit' | 'preview'
  const editorInputRef = useRef(null);
  const typingTimerRef = useRef(null);

  // Sharing states
  const [shareMode, setShareMode] = useState('edit'); // 'edit' | 'view'
  const [shareSid, setShareSid] = useState('');
  const [pubSid, setPubSid] = useState('');
  const [liveMembers, setLiveMembers] = useState(null);
  const [isPublishing, setIsPublishing] = useState(false);

  // Public options state
  const [gaId, setGaId] = useState('');
  const [pubAuthor, setPubAuthor] = useState(true);

  // Online Presence state
  const [presenceUsers, setPresenceUsers] = useState([]);
  const [onlineUsernames, setOnlineUsernames] = useState(new Set());
  const [onlineFilter, setOnlineFilter] = useState('online');
  const [onlineSearch, setOnlineSearch] = useState('');
  const [loadingPresence, setLoadingPresence] = useState(false);

  // Android Keyboard Offset
  const [androidKeyboardHeight, setAndroidKeyboardHeight] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      if (e?.endCoordinates?.height) {
        setAndroidKeyboardHeight(e.endCoordinates.height);
      }
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setAndroidKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Load GA ID & pubAuthor from storage
  useEffect(() => {
    AsyncStorage.getItem('mydeepwork:ga').then(v => { if (v) setGaId(v); });
    AsyncStorage.getItem('mydeepwork:pubAuthor').then(v => {
      if (v !== null) setPubAuthor(v === 'true');
    });
  }, []);

  const notes = board.notes || [];

  const filteredNotes = notes.filter(n => {
    if (onlyStarred && !n.starred) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (n.title && n.title.toLowerCase().includes(q)) ||
      (n.html && n.html.toLowerCase().includes(q))
    );
  });

  // Current active note permissions
  const isShared = !!selectedNote?.shared?.sid;
  const isOwn = selectedNote?.shared ? !!selectedNote.shared.own : true;
  const canEdit = isOwn || (selectedNote?.shared?.mode === 'edit');

  // Fetch live members for shared note
  useEffect(() => {
    const sid = selectedNote?.shared?.sid;
    if (!sid) {
      setLiveMembers(null);
      setShareSid('');
      setPubSid('');
      return;
    }
    setShareSid(sid);
    if (selectedNote?.shared?.isPublic) {
      setPubSid(sid);
    }
    if (selectedNote?.shared?.mode) {
      setShareMode(selectedNote.shared.mode);
    }
    sharesAPI.getShareMembers(sid)
      .then(res => {
        if (res?.members && Array.isArray(res.members)) {
          setLiveMembers(res.members);
        }
      })
      .catch(() => {});
  }, [selectedNote?.shared?.sid, selectedNote?.shared?.isPublic, selectedNote?.shared?.mode]);

  // Compute associated members
  const associatedMembers = useMemo(() => {
    if (!selectedNote?.shared) return [];
    const source = liveMembers || selectedNote.shared.members || [];
    const ownerPhoto = selectedNote?.shared?.ownerPhoto || null;
    const userPhoto = session?.photo || null;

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
        name: selectedNote?.shared?.ownerName || 'Owner',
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
          role: selectedNote?.shared?.mode === 'edit' ? 'editor' : 'viewer'
        });
      }
    }
    return fallback;
  }, [selectedNote?.shared, liveMembers, isOwn, session]);

  // Word count
  const wordCount = useMemo(() => {
    if (!editorBody.trim()) return 0;
    const clean = editorBody.replace(/<[^>]*>/g, ' ').replace(/[#*`>-]/g, ' ').trim();
    return clean ? clean.split(/\s+/).filter(Boolean).length : 0;
  }, [editorBody]);

  // Handle Note Open
  const handleOpenNote = async (note) => {
    try {
      Haptics.selectionAsync();
    } catch {}
    setSelectedNote(note);
    setEditorTitle(note.title || 'Untitled Note');
    const initialMd = htmlToMarkdown(note.html || '');
    setEditorBody(initialMd);
    setHistory([initialMd]);
    setHistoryIndex(0);
    setEditorMode('edit');
    setNoteContentLoading(true);

    try {
      const remote = await notesAPI.getNote(note.id);
      if (remote) {
        if (remote.title !== undefined) setEditorTitle(remote.title);
        if (remote.html !== undefined) {
          const remoteMd = htmlToMarkdown(remote.html);
          setEditorBody(remoteMd);
          setHistory([remoteMd]);
          setHistoryIndex(0);
        }
      }
    } catch (err) {
      console.warn('Failed to load note content:', err);
    } finally {
      setNoteContentLoading(false);
    }
  };

  // Handle Note Create
  const handleCreateNew = async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
    const newId = await createNote('Untitled Note', '');
    const created = {
      id: newId,
      title: 'Untitled Note',
      html: '',
      starred: false,
      updatedAt: Date.now()
    };
    setSelectedNote(created);
    setEditorTitle('Untitled Note');
    setEditorBody('');
    setHistory(['']);
    setHistoryIndex(0);
    setEditorMode('edit');
  };

  // Auto-save & close
  const handleSaveAndClose = () => {
    if (selectedNote) {
      const finalTitle = editorTitle.trim() || 'Untitled Note';
      const finalHtml = markdownToHtml(editorBody);
      updateNote(selectedNote.id, {
        title: finalTitle,
        html: finalHtml
      });
      if (selectedNote?.shared?.sid && canEdit) {
        sharesAPI.updateShare(selectedNote.shared.sid, {
          content: { title: finalTitle, html: finalHtml }
        }).catch(() => {});
      }
    }
    setSelectedNote(null);
    setShowPublishSheet(false);
    setShowShareSheet(false);
    setShowMembersModal(false);
    setShowDeleteConfirm(false);
    setShowColorBar(false);
    setShowLinkBar(false);
    setShowImageModal(false);
    setShowMoreMenu(false);
  };

  // Explicit Manual Save
  const handleManualSave = () => {
    if (!selectedNote) return;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
    const finalTitle = editorTitle.trim() || 'Untitled Note';
    const finalHtml = markdownToHtml(editorBody);
    updateNote(selectedNote.id, {
      title: finalTitle,
      html: finalHtml
    });
    if (selectedNote?.shared?.sid && canEdit) {
      sharesAPI.updateShare(selectedNote.shared.sid, {
        content: { title: finalTitle, html: finalHtml }
      }).catch(() => {});
    }
    showToast('Note saved');
  };

  // Debounced input change while user types
  const handleTextChange = (newText) => {
    setEditorBody(newText);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      setHistory(prev => {
        const next = prev.slice(0, historyIndex + 1);
        next.push(newText);
        if (next.length > 50) next.shift();
        return next;
      });
      setHistoryIndex(prev => Math.min(prev + 1, 49));
    }, 600);
  };

  // Immediate history push for toolbar actions
  const updateBodyWithHistory = (newBody) => {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    setEditorBody(newBody);
    setHistory(prev => {
      const next = prev.slice(0, historyIndex + 1);
      next.push(newBody);
      if (next.length > 50) next.shift();
      return next;
    });
    setHistoryIndex(prev => Math.min(prev + 1, 49));
  };

  // Undo / Redo
  const handleUndo = () => {
    if (historyIndex > 0) {
      try { Haptics.selectionAsync(); } catch {}
      const prev = history[historyIndex - 1];
      setHistoryIndex(historyIndex - 1);
      setEditorBody(prev);
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      try { Haptics.selectionAsync(); } catch {}
      const next = history[historyIndex + 1];
      setHistoryIndex(historyIndex + 1);
      setEditorBody(next);
    }
  };

  // Line / Block Formatting (T, H1, H2, H3, Quote, List, NumList, Checklist)
  const toggleBlockStyle = (targetPrefix) => {
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
    const text = editorBody;
    const start = selection.start || 0;
    const end = selection.end || 0;

    const lineStart = Math.max(0, text.lastIndexOf('\n', start - 1) + 1);
    let lineEnd = text.indexOf('\n', end);
    if (lineEnd === -1) lineEnd = text.length;

    const currentLine = text.slice(lineStart, lineEnd);
    const prefixRegex = /^(#{1,3}\s|>\s|- \[[ xX]\]\s|[-*]\s|\d+\.\s)/;
    const match = currentLine.match(prefixRegex);
    const existingPrefix = match ? match[0] : '';
    const lineWithoutPrefix = currentLine.replace(prefixRegex, '');

    let newLine = '';
    if (!targetPrefix) {
      // Body text (T): remove any existing prefix
      newLine = lineWithoutPrefix;
      showToast('Body text');
    } else if (existingPrefix.trim() === targetPrefix.trim()) {
      // Toggling the same prefix off -> becomes normal body text
      newLine = lineWithoutPrefix;
    } else {
      // Replacing or adding targetPrefix cleanly without stacking
      newLine = targetPrefix + lineWithoutPrefix;
    }

    const newBody = text.slice(0, lineStart) + newLine + text.slice(lineEnd);
    updateBodyWithHistory(newBody);

    const diff = newLine.length - currentLine.length;
    setSelection({
      start: Math.max(lineStart, start + diff),
      end: Math.max(lineStart, end + diff)
    });
  };

  // Numbered list with auto-increment
  const handleNumberedList = () => {
    const text = editorBody;
    const start = selection.start || 0;
    const lineStart = Math.max(0, text.lastIndexOf('\n', start - 1) + 1);

    let nextNum = 1;
    if (lineStart > 1) {
      const prevLineStart = Math.max(0, text.lastIndexOf('\n', lineStart - 2) + 1);
      const prevLine = text.slice(prevLineStart, lineStart - 1).trim();
      const prevNumMatch = prevLine.match(/^(\d+)\.\s/);
      if (prevNumMatch) {
        nextNum = parseInt(prevNumMatch[1], 10) + 1;
      }
    }
    toggleBlockStyle(`${nextNum}. `);
  };

  // Inline formatting (B, I, U, S) - Smart wrap/unwrap
  const toggleInlineStyle = (wrapperStart, wrapperEnd = wrapperStart) => {
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
    const text = editorBody;
    const start = selection.start || 0;
    const end = selection.end || 0;

    if (start !== end) {
      // Text IS selected
      const selected = text.slice(start, end);
      const wLenS = wrapperStart.length;
      const wLenE = wrapperEnd.length;

      // Check if selected text is already wrapped
      if (selected.startsWith(wrapperStart) && selected.endsWith(wrapperEnd) && selected.length >= wLenS + wLenE) {
        const unwrapped = selected.slice(wLenS, selected.length - wLenE);
        const newBody = text.slice(0, start) + unwrapped + text.slice(end);
        updateBodyWithHistory(newBody);
        setSelection({ start, end: start + unwrapped.length });
        return;
      }

      // Check if wrappers are immediately outside the selection
      const beforeSel = text.slice(Math.max(0, start - wLenS), start);
      const afterSel = text.slice(end, end + wLenE);
      if (beforeSel === wrapperStart && afterSel === wrapperEnd) {
        const newBody = text.slice(0, start - wLenS) + selected + text.slice(end + wLenE);
        updateBodyWithHistory(newBody);
        setSelection({ start: start - wLenS, end: end - wLenS });
        return;
      }

      // Wrap
      const wrapped = wrapperStart + selected + wrapperEnd;
      const newBody = text.slice(0, start) + wrapped + text.slice(end);
      updateBodyWithHistory(newBody);
      setSelection({ start: start + wLenS, end: end + wLenS });
    } else {
      // Cursor only: check if cursor is on/inside a word
      const before = text.slice(0, start);
      const after = text.slice(start);
      const wordStartMatch = before.match(/(\w+)$/);
      const wordEndMatch = after.match(/^(\w+)/);

      if (wordStartMatch || wordEndMatch) {
        const wStart = start - (wordStartMatch ? wordStartMatch[1].length : 0);
        const wEnd = start + (wordEndMatch ? wordEndMatch[1].length : 0);
        const word = text.slice(wStart, wEnd);

        const wLenS = wrapperStart.length;
        const wLenE = wrapperEnd.length;

        const beforeWord = text.slice(Math.max(0, wStart - wLenS), wStart);
        const afterWord = text.slice(wEnd, wEnd + wLenE);
        if (beforeWord === wrapperStart && afterWord === wrapperEnd) {
          // Unwrap word
          const newBody = text.slice(0, wStart - wLenS) + word + text.slice(wEnd + wLenE);
          updateBodyWithHistory(newBody);
          setSelection({ start: wStart - wLenS + word.length, end: wStart - wLenS + word.length });
          return;
        }

        // Wrap word
        const wrapped = wrapperStart + word + wrapperEnd;
        const newBody = text.slice(0, wStart) + wrapped + text.slice(wEnd);
        updateBodyWithHistory(newBody);
        setSelection({ start: wStart + wrapped.length, end: wStart + wrapped.length });
      } else {
        // Empty space: insert wrapper delimiters without dummy text, place cursor inside
        const newBody = text.slice(0, start) + wrapperStart + wrapperEnd + text.slice(start);
        updateBodyWithHistory(newBody);
        setSelection({ start: start + wrapperStart.length, end: start + wrapperStart.length });
      }
    }
  };

  // Code Block or Inline Code
  const toggleCode = () => {
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
    const start = selection.start || 0;
    const end = selection.end || 0;
    const text = editorBody;
    if (start !== end) {
      const selected = text.slice(start, end);
      if (selected.includes('\n')) {
        const wrapped = '```\n' + selected + '\n```';
        const newBody = text.slice(0, start) + wrapped + text.slice(end);
        updateBodyWithHistory(newBody);
      } else {
        toggleInlineStyle('`', '`');
      }
    } else {
      const block = '```\n\n```';
      const newBody = text.slice(0, start) + block + text.slice(start);
      updateBodyWithHistory(newBody);
      setSelection({ start: start + 4, end: start + 4 });
    }
  };

  // Divider (Horizontal Rule)
  const insertDivider = () => {
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
    const start = selection.start || editorBody.length;
    const before = editorBody.slice(0, start);
    const after = editorBody.slice(start);
    const prefix = before.endsWith('\n\n') ? '' : (before.endsWith('\n') ? '\n' : '\n\n');
    const suffix = after.startsWith('\n\n') ? '' : (after.startsWith('\n') ? '\n' : '\n\n');
    const newBody = before + prefix + '---' + suffix + after;
    updateBodyWithHistory(newBody);
    const newPos = (before + prefix + '---' + suffix).length;
    setSelection({ start: newPos, end: newPos });
  };

  // Insert Table Template
  const insertTable = () => {
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
    const table = '\n| Header 1 | Header 2 |\n| --- | --- |\n| Cell 1 | Cell 2 |\n';
    insertBlock(table);
  };

  // Alignment (left, center, right)
  const applyAlignment = (align) => {
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
    const start = selection.start || 0;
    const end = selection.end || 0;
    const text = editorBody;
    const lineStart = Math.max(0, text.lastIndexOf('\n', start - 1) + 1);
    let lineEnd = text.indexOf('\n', end);
    if (lineEnd === -1) lineEnd = text.length;
    const line = text.slice(lineStart, lineEnd);

    const alignRegex = /^<div align="(left|center|right)">(.*?)<\/div>$/;
    const match = line.match(alignRegex);
    let newLine = '';
    if (match) {
      if (match[1] === align) {
        newLine = match[2]; // toggle off
      } else {
        newLine = `<div align="${align}">${match[2]}</div>`;
      }
    } else {
      newLine = `<div align="${align}">${line}</div>`;
    }
    const newBody = text.slice(0, lineStart) + newLine + text.slice(lineEnd);
    updateBodyWithHistory(newBody);
  };

  // Indent & Outdent
  const handleIndent = () => {
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
    const text = editorBody;
    const start = selection.start || 0;
    const lineStart = Math.max(0, text.lastIndexOf('\n', start - 1) + 1);
    const newBody = text.slice(0, lineStart) + '  ' + text.slice(lineStart);
    updateBodyWithHistory(newBody);
  };

  const handleOutdent = () => {
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
    const text = editorBody;
    const start = selection.start || 0;
    const lineStart = Math.max(0, text.lastIndexOf('\n', start - 1) + 1);
    if (text.slice(lineStart, lineStart + 2) === '  ') {
      const newBody = text.slice(0, lineStart) + text.slice(lineStart + 2);
      updateBodyWithHistory(newBody);
    }
  };

  const insertBlock = (blockText) => {
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
    const start = selection.start || editorBody.length;
    const replaced = editorBody.slice(0, start) + '\n' + blockText + '\n' + editorBody.slice(start);
    updateBodyWithHistory(replaced);
  };

  // Color apply
  const applyColor = (color) => {
    if (!color || color === 'none') {
      setShowColorBar(false);
      return;
    }
    toggleInlineStyle(`<span style="color:${color}">`, '</span>');
    setShowColorBar(false);
  };

  const applyHighlight = (bg) => {
    if (!bg || bg === 'none') {
      setShowColorBar(false);
      return;
    }
    toggleInlineStyle(`<mark style="background:${bg}">`, '</mark>');
    setShowColorBar(false);
  };

  // Link apply
  const applyLink = () => {
    const url = linkUrlInput.trim();
    if (!url) return;
    const start = selection.start || 0;
    const end = selection.end || 0;
    const selected = editorBody.slice(start, end).trim() || 'link';
    const replaced = editorBody.slice(0, start) + `[${selected}](${url})` + editorBody.slice(end);
    updateBodyWithHistory(replaced);
    setLinkUrlInput('');
    setShowLinkBar(false);
    showToast('Link added');
  };

  // Image Upload from Gallery
  const pickImageForNote = async () => {
    try {
      setShowImageModal(false);
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        showToast('Permission to access photos was denied');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.7,
        base64: true
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        showToast('Adding image…');
        let finalUri = asset.uri;
        if (asset.base64) {
          try {
            const res = await journalAPI.uploadPhoto(asset.base64, `note_${Date.now()}.jpg`);
            if (res?.src) {
              finalUri = res.src;
            } else {
              finalUri = `data:image/jpeg;base64,${asset.base64}`;
            }
          } catch {
            finalUri = `data:image/jpeg;base64,${asset.base64}`;
          }
        }
        insertBlock(`![Image](${finalUri})`);
        showToast('Image inserted');
      }
    } catch (err) {
      console.warn('Image picker error:', err);
      showToast('Could not load image');
    }
  };

  // Interactive Checklist Toggling in Preview Mode
  const handleToggleChecklistInPreview = (targetLineIndex) => {
    try { Haptics.selectionAsync(); } catch {}
    const lines = editorBody.split(/\r?\n/);
    if (targetLineIndex >= 0 && targetLineIndex < lines.length) {
      const targetLine = lines[targetLineIndex];
      if (targetLine.includes('- [ ]')) {
        lines[targetLineIndex] = targetLine.replace('- [ ]', '- [x]');
      } else if (targetLine.includes('- [x]') || targetLine.includes('- [X]')) {
        lines[targetLineIndex] = targetLine.replace(/- \[[xX]\]/, '- [ ]');
      }
      const newBody = lines.join('\n');
      updateBodyWithHistory(newBody);
    }
  };

  // Clear formatting
  const clearFormatting = () => {
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); } catch {}
    const text = editorBody;
    const start = selection.start || 0;
    const end = selection.end || 0;

    if (start !== end) {
      const selected = text.slice(start, end);
      const cleaned = selected
        .replace(/<[^>]*>/g, '')
        .replace(/(\*\*|\*|~~|`)/g, '')
        .replace(/\[(.*?)\]\([^)]*\)/g, '$1');
      const newBody = text.slice(0, start) + cleaned + text.slice(end);
      updateBodyWithHistory(newBody);
      showToast('Formatting cleared');
    } else {
      const lineStart = Math.max(0, text.lastIndexOf('\n', start - 1) + 1);
      let lineEnd = text.indexOf('\n', start);
      if (lineEnd === -1) lineEnd = text.length;
      const currentLine = text.slice(lineStart, lineEnd);
      const prefixRegex = /^(#{1,3}\s|>\s|- \[[ xX]\]\s|[-*]\s|\d+\.\s)/;
      const cleaned = currentLine.replace(prefixRegex, '').replace(/(\*\*|\*|~~|`)/g, '');
      const newBody = text.slice(0, lineStart) + cleaned + text.slice(lineEnd);
      updateBodyWithHistory(newBody);
      showToast('Line formatting cleared');
    }
  };

  // Dictation / Voice simulation
  const handleDictate = () => {
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
    insertBlock('🎤 [Voice note transcribed]');
    showToast('Voice note marker inserted');
  };

  // Public Link Actions
  const handleCreatePublicLink = async () => {
    if (!selectedNote) return;
    setIsPublishing(true);
    try {
      let sid = shareSid || selectedNote.shared?.sid;
      if (!sid) {
        const res = await sharesAPI.createShare({
          itemId: selectedNote.id,
          kind: 'note',
          mode: 'view',
          content: { title: editorTitle, html: markdownToHtml(editorBody) },
          ownerName: session?.name || 'You'
        });
        sid = res.sid;
        setShareSid(sid);
      }
      setPubSid(sid);
      const updatedShared = {
        ...(selectedNote.shared || {}),
        sid,
        mode: selectedNote.shared?.mode || 'view',
        own: true,
        isPublic: true,
        ownerName: session?.name || 'You'
      };
      updateNote(selectedNote.id, { shared: updatedShared });
      setSelectedNote(prev => ({ ...prev, shared: updatedShared }));
      showToast('Public view link active!');
    } catch {
      showToast("Couldn't create public link.");
    } finally {
      setIsPublishing(false);
    }
  };

  const handleStopPublishing = async () => {
    try {
      if (pubSid) {
        await sharesAPI.deleteShare(pubSid);
      }
    } catch {}
    setPubSid('');
    setShareSid('');
    const updatedShared = null;
    updateNote(selectedNote.id, { shared: updatedShared });
    setSelectedNote(prev => ({ ...prev, shared: updatedShared }));
    setShowPublishSheet(false);
    showToast('Public link removed. Document is private.');
  };

  const copyPublicLink = async () => {
    const url = `https://mydeepwork.in/p/${pubSid || shareSid}`;
    await Clipboard.setStringAsync(url);
    try { Haptics.selectionAsync(); } catch {}
    showToast('Public link copied to clipboard!');
  };

  const openPublicPage = () => {
    const url = `https://mydeepwork.in/p/${pubSid || shareSid}`;
    Linking.openURL(url).catch(() => showToast('Could not open browser'));
  };

  // Download Offline HTML Backup
  const handleDownloadOfflineHtml = async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const title = editorTitle || 'Untitled Note';
      const author = session?.name || 'Someone';
      const when = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
      const photo = resolvePhotoUrl(session?.photo);

      const avatarHtml = photo
        ? `<img style="width:40px;height:40px;border-radius:50%;object-fit:cover" src="${photo}" alt="" />`
        : `<div style="width:40px;height:40px;border-radius:50%;background:#10B981;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700">${author.charAt(0)}</div>`;

      const fullHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${title}</title>
  <style>
    :root { color-scheme: light dark; --bg:#0F1211; --panel:#171B1A; --ink:#EEF1EF; --muted:#97A09C; --accent:#10B981; }
    body { background: var(--bg); color: var(--ink); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 32px 20px; max-width: 720px; margin: 0 auto; line-height: 1.6; }
    h1 { font-size: 2.2rem; margin-bottom: 8px; }
    .by { display: flex; align-items: center; gap: 12px; margin-bottom: 24px; color: var(--muted); }
    article { white-space: pre-wrap; font-size: 1.1rem; }
    footer { margin-top: 48px; padding-top: 16px; border-top: 1px solid #2A302E; color: var(--muted); font-size: 0.85rem; }
  </style>
</head>
<body>
  <h1>${title}</h1>
  ${pubAuthor ? `<div class="by">${avatarHtml}<span><b>${author}</b> • Last updated ${when}</span></div>` : ''}
  <article>${markdownToHtml(editorBody) || 'Empty note.'}</article>
  <footer>Saved offline from MyDeepWork</footer>
</body>
</html>`;

      const filename = `${slugify(title)}.html`;
      const fileUri = `${FileSystem.documentDirectory}${filename}`;
      await FileSystem.writeAsStringAsync(fileUri, fullHtml, { encoding: FileSystem.EncodingType.UTF8 });

      await NativeShare.share({
        title: `${title} (Offline HTML)`,
        message: `Offline HTML backup for "${title}".\n\nPreview:\n${editorBody.slice(0, 300)}...`,
        url: fileUri
      });
      showToast('Offline HTML backup exported!');
    } catch (err) {
      console.warn('Offline backup failed:', err);
      showToast('Could not save HTML backup.');
    }
  };

  // Share Mode Change
  const handleShareModeChange = async (newMode) => {
    setShareMode(newMode);
    try {
      if (shareSid) {
        await sharesAPI.updateShare(shareSid, { mode: newMode });
      } else {
        const res = await sharesAPI.createShare({
          itemId: selectedNote.id,
          kind: 'note',
          mode: newMode,
          content: { title: editorTitle, html: markdownToHtml(editorBody) },
          ownerName: session?.name || 'You'
        });
        if (res?.sid) setShareSid(res.sid);
      }
      const updatedShared = {
        ...(selectedNote.shared || {}),
        sid: shareSid || selectedNote.shared?.sid,
        mode: newMode,
        own: true
      };
      updateNote(selectedNote.id, { shared: updatedShared });
      setSelectedNote(prev => ({ ...prev, shared: updatedShared }));
      showToast(newMode === 'edit' ? 'People with the link can edit.' : 'People with the link can view only.');
    } catch {
      showToast('Share mode updated.');
    }
  };

  // Stop Sharing
  const handleStopSharing = async () => {
    try {
      if (shareSid) {
        await sharesAPI.deleteShare(shareSid);
      }
    } catch {}
    setShareSid('');
    setPubSid('');
    const updatedShared = null;
    updateNote(selectedNote.id, { shared: updatedShared });
    setSelectedNote(prev => ({ ...prev, shared: updatedShared }));
    setShowShareSheet(false);
    showToast("Sharing stopped. It's private again.");
  };

  const copyNoteShareLink = async () => {
    try {
      let sid = shareSid;
      if (!sid) {
        showToast('Generating share link…');
        const res = await sharesAPI.createShare({
          itemId: selectedNote.id,
          kind: 'note',
          mode: shareMode,
          content: { title: editorTitle, html: markdownToHtml(editorBody) },
          ownerName: session?.name || 'You'
        });
        sid = res.sid;
        setShareSid(sid);
        const updatedShared = { sid, mode: shareMode, own: true };
        updateNote(selectedNote.id, { shared: updatedShared });
        setSelectedNote(prev => ({ ...prev, shared: updatedShared }));
      }
      const url = `https://mydeepwork.in/s/${sid}`;
      await Clipboard.setStringAsync(url);
      try { Haptics.selectionAsync(); } catch {}
      showToast('Note share link copied!');
    } catch {
      showToast("Couldn't generate share link.");
    }
  };

  // Open Online Presence Modal
  const openOnlinePresenceModal = async () => {
    setShowOnlineModal(true);
    setLoadingPresence(true);
    try {
      Haptics.selectionAsync();
    } catch {}

    try {
      const res = await authAPI.getPresence();
      if (res && res.users) {
        setPresenceUsers(res.users);
        const onlineSet = new Set(
          (res.users || [])
            .filter(u => u.isOnline)
            .map(u => (u.u || u.username || '').toLowerCase())
        );
        setOnlineUsernames(onlineSet);
      }
    } catch (err) {
      console.warn('Failed to fetch presence:', err);
    } finally {
      setLoadingPresence(false);
    }
  };

  // Filtered presence users
  const filteredPresenceUsers = useMemo(() => {
    return presenceUsers.filter(u => {
      const uUser = (u.u || u.username || '').toLowerCase();
      const uName = (u.name || '').toLowerCase();
      const isOnline = u.isOnline ?? onlineUsernames.has(uUser);
      if (onlineFilter === 'online' && !isOnline) return false;
      if (onlineSearch.trim()) {
        const q = onlineSearch.toLowerCase();
        return uUser.includes(q) || uName.includes(q);
      }
      return true;
    });
  }, [presenceUsers, onlineFilter, onlineSearch, onlineUsernames]);

  const onlineCount = useMemo(() => {
    return presenceUsers.filter(u => {
      const uUser = (u.u || u.username || '').toLowerCase();
      return u.isOnline ?? onlineUsernames.has(uUser);
    }).length;
  }, [presenceUsers, onlineUsernames]);

  // Color Swatches
  const TEXT_COLORS = [
    ['none', 'Default', colors.ink],
    ['#10B981', 'Emerald', '#10B981'],
    ['#3B82F6', 'Blue', '#3B82F6'],
    ['#EF4444', 'Red', '#EF4444'],
    ['#F59E0B', 'Amber', '#F59E0B'],
    ['#8B5CF6', 'Purple', '#8B5CF6'],
    ['#94A3B8', 'Muted', '#94A3B8']
  ];

  const HILITES = [
    ['none', 'None', 'transparent'],
    ['rgba(250, 204, 21, 0.35)', 'Yellow', '#FACC15'],
    ['rgba(16, 185, 129, 0.3)', 'Green', '#10B981'],
    ['rgba(244, 114, 182, 0.3)', 'Pink', '#F472B6'],
    ['rgba(96, 165, 250, 0.3)', 'Blue', '#60A5FA'],
    ['rgba(168, 85, 247, 0.3)', 'Purple', '#A855F7']
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <AppHeader
        title="Notes"
        subtitle={`${notes.length} notes in your account`}
        rightAction={
          <TouchableOpacity
            style={[styles.headerRefreshBtn, { backgroundColor: colors.soft }]}
            onPress={fetchBoard}
            activeOpacity={0.7}
          >
            <RefreshCw size={16} color={colors.ink} />
          </TouchableOpacity>
        }
      />

      {/* Search & Actions Bar */}
      <View style={[styles.searchBarRow, { backgroundColor: colors.panel, borderBottomColor: colors.line }]}>
        <View style={[styles.searchBox, { backgroundColor: colors.soft }]}>
          <Search size={18} color={colors.muted} />
          <TextInput
            style={[styles.searchInput, { color: colors.ink }]}
            placeholder="Search notes…"
            placeholderTextColor={colors.muted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>

        <TouchableOpacity
          style={[
            styles.starFilterBtn,
            {
              backgroundColor: onlyStarred ? colors.soft : 'transparent',
              borderColor: onlyStarred ? colors.star : colors.line,
            },
          ]}
          onPress={() => setOnlyStarred(!onlyStarred)}
        >
          <Star
            size={18}
            color={onlyStarred ? colors.star : colors.muted}
            fill={onlyStarred ? colors.star : 'transparent'}
          />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.newNoteBtn, { backgroundColor: colors.accent }]}
          onPress={handleCreateNew}
          activeOpacity={0.8}
        >
          <Plus size={18} color={colors.accentInk} />
        </TouchableOpacity>
      </View>

      {/* Notes Grid / List */}
      <FlatList
        data={filteredNotes}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.notesList}
        refreshControl={
          <RefreshControl
            refreshing={boardLoading}
            onRefresh={fetchBoard}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <FileText size={44} color={colors.muted} strokeWidth={1.5} />
            <Text style={[styles.emptyTitle, { color: colors.ink }]}>
              {searchQuery ? 'No matching notes' : 'No notes found'}
            </Text>
            <Text style={[styles.emptySubtitle, { color: colors.muted }]}>
              {searchQuery
                ? 'Try a different keyword or create a new note.'
                : 'Tap + to write your first note, brief, or insight.'}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          return (
            <TouchableOpacity
              style={[
                styles.noteCard,
                { backgroundColor: colors.panel, borderColor: colors.line },
              ]}
              onPress={() => handleOpenNote(item)}
              activeOpacity={0.75}
            >
              <View style={styles.cardHeader}>
                <Text style={[styles.noteTitle, { color: colors.ink }]} numberOfLines={1}>
                  {item.title || 'Untitled Note'}
                </Text>
                <TouchableOpacity
                  style={styles.starIconBtn}
                  onPress={() => starNote(item.id)}
                >
                  <Star
                    size={16}
                    color={item.starred ? colors.star : colors.muted}
                    fill={item.starred ? colors.star : 'transparent'}
                  />
                </TouchableOpacity>
              </View>

              <Text style={[styles.noteSnippet, { color: colors.muted }]} numberOfLines={2}>
                {cleanSnippet(item.html || item.body)}
              </Text>

              <View style={styles.cardFooter}>
                <Text style={[styles.noteTime, { color: colors.muted }]}>
                  {timeAgo(item.updatedAt)}
                </Text>
                {item.shared?.sid && (
                  <View style={[styles.cardSharedChip, { backgroundColor: `${colors.accent}20` }]}>
                    <Text style={[styles.cardSharedText, { color: colors.accent }]}>Shared</Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>
          );
        }}
      />

      {/* Full-Featured Note Editor Modal */}
      <Modal
        visible={!!selectedNote}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={handleSaveAndClose}
      >
        <SafeAreaView style={[styles.editorSafe, { backgroundColor: colors.bg }]}>
          {/* Top Main Note Header */}
          <View style={[styles.mainHead, { backgroundColor: colors.panel, borderBottomColor: colors.line }]}>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={handleSaveAndClose}
              activeOpacity={0.7}
            >
              <ArrowLeft size={20} color={colors.ink} />
            </TouchableOpacity>

            <View style={styles.headTitleBlock}>
              <TextInput
                style={[styles.headTitleInput, { color: colors.ink }]}
                value={editorTitle}
                onChangeText={setEditorTitle}
                placeholder="Note Title"
                placeholderTextColor={colors.muted}
                numberOfLines={1}
              />
            </View>

            <View style={styles.headActions}>
              {/* Online Pill */}
              <TouchableOpacity
                style={[styles.onlinePill, { backgroundColor: colors.soft }]}
                onPress={openOnlinePresenceModal}
                activeOpacity={0.7}
              >
                <View style={styles.greenDot} />
                <Text style={[styles.onlineText, { color: colors.ink }]}>Online</Text>
              </TouchableOpacity>

              {/* Preview / Edit Mode Toggle Button */}
              <TouchableOpacity
                style={[
                  styles.headIconBtn,
                  editorMode === 'preview' && { backgroundColor: `${colors.accent}25` },
                ]}
                onPress={() => {
                  try { Haptics.selectionAsync(); } catch {}
                  Keyboard.dismiss();
                  setEditorMode(prev => prev === 'edit' ? 'preview' : 'edit');
                }}
                activeOpacity={0.7}
              >
                {editorMode === 'edit' ? (
                  <Eye size={17} color={colors.ink} />
                ) : (
                  <Pencil size={17} color={colors.accent} />
                )}
              </TouchableOpacity>

              {/* Collaborative Share Button */}
              <TouchableOpacity
                style={[
                  styles.headIconBtn,
                  (showShareSheet || isShared) ? { backgroundColor: `${colors.accent}25` } : { backgroundColor: colors.soft },
                ]}
                onPress={() => {
                  setShowShareSheet(!showShareSheet);
                  setShowPublishSheet(false);
                  setShowDeleteConfirm(false);
                  setShowMoreMenu(false);
                }}
                activeOpacity={0.7}
              >
                <Share2
                  size={16}
                  color={(showShareSheet || isShared) ? colors.accent : colors.ink}
                />
              </TouchableOpacity>

              {/* More Options Button (•••) */}
              <TouchableOpacity
                style={[
                  styles.headIconBtn,
                  (showMoreMenu || showPublishSheet || showDeleteConfirm) ? { backgroundColor: `${colors.accent}25` } : { backgroundColor: colors.soft },
                ]}
                onPress={() => {
                  setShowMoreMenu(!showMoreMenu);
                  setShowShareSheet(false);
                  setShowPublishSheet(false);
                  setShowDeleteConfirm(false);
                }}
                activeOpacity={0.7}
              >
                <MoreVertical
                  size={17}
                  color={(showMoreMenu || showPublishSheet || showDeleteConfirm) ? colors.accent : colors.ink}
                />
              </TouchableOpacity>

              {/* Explicit Save Button */}
              {canEdit && (
                <TouchableOpacity
                  style={[styles.headerSaveBtn, { backgroundColor: colors.accent }]}
                  onPress={handleManualSave}
                  activeOpacity={0.8}
                >
                  <Check size={13} color={colors.accentInk} strokeWidth={2.5} />
                  <Text style={[styles.headerSaveBtnText, { color: colors.accentInk }]}>Save</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Byline with Collaborators Avatar Stack, People Count & Word Count */}
          <TouchableOpacity
            style={[styles.sharedByline, { backgroundColor: colors.panel, borderBottomColor: colors.line }]}
            onPress={() => { if (isShared) setShowMembersModal(true); }}
            activeOpacity={isShared ? 0.8 : 1}
          >
            {/* Avatar Stack */}
            <View style={styles.avatarStack}>
              {isShared ? (
                <>
                  {associatedMembers.slice(0, 3).map((m, idx) => {
                    const photoUrl = resolvePhotoUrl(m.photo || (m.isSelf ? session?.photo : (m.isOwner ? selectedNote?.shared?.ownerPhoto : null)));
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
                    <View style={[styles.stackAvatarMore, { backgroundColor: colors.soft, borderColor: colors.panel }]}>
                      <Text style={[styles.stackAvatarMoreText, { color: colors.muted }]}>
                        +{associatedMembers.length - 3}
                      </Text>
                    </View>
                  )}
                </>
              ) : (
                <Avatar
                  photo={session?.photo}
                  name={session?.name || 'You'}
                  size={26}
                  backgroundColor={colors.accent}
                  textColor={colors.accentInk}
                />
              )}
            </View>

            {/* Author summary & status */}
            <View style={styles.bylineTextWrap}>
              <Text style={[styles.bylineSummary, { color: colors.ink }]} numberOfLines={1}>
                {isShared ? (
                  isOwn ? (
                    <>
                      <Text style={{ fontWeight: '700' }}>You</Text> (Owner)
                      {associatedMembers.length > 1
                        ? ` & ${associatedMembers.find(m => !m.isSelf)?.name || `${associatedMembers.length - 1} other`}`
                        : ''}
                    </>
                  ) : (
                    <>
                      <Text style={{ fontWeight: '700' }}>{selectedNote?.shared?.ownerName || 'Someone'}</Text> (Owner) & <Text style={{ fontWeight: '700' }}>You</Text>
                    </>
                  )
                ) : (
                  <Text style={{ fontWeight: '700' }}>{session?.name || 'You'}</Text>
                )}
              </Text>
            </View>

            {/* People count badge (Clickable to open Associated Modal) */}
            {isShared && (
              <View style={[styles.peopleBadge, { backgroundColor: `${colors.accent}20` }]}>
                <Text style={[styles.peopleBadgeText, { color: colors.accent }]}>
                  👥 {associatedMembers.length} {associatedMembers.length === 1 ? 'person' : 'people'}
                </Text>
              </View>
            )}

            {/* Permissions text */}
            <Text style={[styles.permText, { color: colors.muted }]}>
              • {isShared ? (canEdit ? 'others can edit' : 'view only') : 'private'}
            </Text>

            {/* Live Word Count */}
            <Text style={[styles.permText, { color: colors.muted }]}>
              • {wordCount} {wordCount === 1 ? 'word' : 'words'}
            </Text>

            {/* Shared pill */}
            {isShared && (
              <View style={[styles.sharedPillTag, { backgroundColor: colors.soft }]}>
                <Pencil size={11} color={colors.accent} />
                <Text style={[styles.sharedPillText, { color: colors.accent }]}>Shared</Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Note More Options Modal */}
          <Modal
            visible={showMoreMenu}
            transparent
            animationType="fade"
            onRequestClose={() => setShowMoreMenu(false)}
          >
            <TouchableOpacity
              style={styles.modalOverlay}
              activeOpacity={1}
              onPress={() => setShowMoreMenu(false)}
            >
              <View
                style={[
                  styles.moreMenuCard,
                  { backgroundColor: colors.panel, borderColor: colors.line }
                ]}
                onStartShouldSetResponder={() => true}
              >
                <View style={[styles.moreMenuHeader, { borderBottomColor: colors.line }]}>
                  <Text style={[styles.moreMenuTitle, { color: colors.ink }]}>Note Options</Text>
                  <TouchableOpacity onPress={() => setShowMoreMenu(false)}>
                    <X size={18} color={colors.muted} />
                  </TouchableOpacity>
                </View>

                {/* Public View Link */}
                {isOwn && (
                  <TouchableOpacity
                    style={[styles.moreMenuItem, { borderBottomColor: colors.line }]}
                    onPress={() => {
                      setShowMoreMenu(false);
                      setShowPublishSheet(true);
                      setShowShareSheet(false);
                      setShowDeleteConfirm(false);
                    }}
                  >
                    <View style={[styles.moreMenuIconWrap, { backgroundColor: (pubSid || selectedNote?.shared?.isPublic) ? `${colors.accent}20` : colors.soft }]}>
                      <Globe size={18} color={(pubSid || selectedNote?.shared?.isPublic) ? colors.accent : colors.ink} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.moreMenuText, { color: colors.ink }]}>Public View Link</Text>
                      <Text style={[styles.moreMenuSub, { color: colors.muted }]}>
                        {pubSid || selectedNote?.shared?.isPublic ? 'Active • Anyone with link can view' : 'Share view-only web link'}
                      </Text>
                    </View>
                    {(pubSid || selectedNote?.shared?.isPublic) && (
                      <View style={[styles.activeBadge, { backgroundColor: `${colors.accent}20` }]}>
                        <Text style={[styles.activeBadgeText, { color: colors.accent }]}>Active</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                )}

                {/* Download Offline HTML */}
                <TouchableOpacity
                  style={[styles.moreMenuItem, { borderBottomColor: colors.line }]}
                  onPress={() => {
                    setShowMoreMenu(false);
                    handleDownloadOfflineHtml();
                  }}
                >
                  <View style={[styles.moreMenuIconWrap, { backgroundColor: colors.soft }]}>
                    <Download size={18} color={colors.ink} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.moreMenuText, { color: colors.ink }]}>Download Offline HTML</Text>
                    <Text style={[styles.moreMenuSub, { color: colors.muted }]}>Export standalone HTML backup</Text>
                  </View>
                </TouchableOpacity>

                {/* Delete Note */}
                <TouchableOpacity
                  style={[styles.moreMenuItem, { borderBottomWidth: 0 }]}
                  onPress={() => {
                    setShowMoreMenu(false);
                    setShowDeleteConfirm(true);
                  }}
                >
                  <View style={[styles.moreMenuIconWrap, { backgroundColor: `${colors.danger}15` }]}>
                    <Trash2 size={18} color={colors.danger} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.moreMenuText, { color: colors.danger }]}>Delete Note</Text>
                    <Text style={[styles.moreMenuSub, { color: colors.muted }]}>Permanently remove this note</Text>
                  </View>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          </Modal>

          {/* Delete Confirmation Sheet */}
          {showDeleteConfirm && (
            <View style={[styles.confirmSheet, { backgroundColor: colors.panel, borderBottomColor: colors.line }]}>
              <Text style={[styles.confirmText, { color: colors.ink }]}>
                Delete “{editorTitle || 'Untitled note'}”? This can't be undone.
              </Text>
              <View style={styles.confirmBtnRow}>
                <TouchableOpacity
                  style={[styles.confirmBtnSec, { backgroundColor: colors.soft }]}
                  onPress={() => setShowDeleteConfirm(false)}
                >
                  <Text style={{ color: colors.ink, fontWeight: '600' }}>Keep</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.confirmBtnDanger, { backgroundColor: colors.danger }]}
                  onPress={() => {
                    deleteNote(selectedNote.id);
                    setSelectedNote(null);
                    showToast('Note deleted');
                  }}
                >
                  <Text style={{ color: '#FFF', fontWeight: '700' }}>Delete Note</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Public View Link Sheet (Matching Screenshot 1) */}
          {showPublishSheet && isOwn && (
            <View style={[styles.topSheet, { backgroundColor: colors.panel, borderBottomColor: colors.line }]}>
              <View style={styles.sheetHeader}>
                <Text style={[styles.sheetTitle, { color: colors.ink }]}>Public view link</Text>
                <TouchableOpacity onPress={() => setShowPublishSheet(false)}>
                  <X size={18} color={colors.muted} />
                </TouchableOpacity>
              </View>
              <Text style={[styles.sheetDesc, { color: colors.muted }]}>
                Publishes this note to a public view link that anyone can open in any browser, no login needed.
              </Text>

              {pubSid || selectedNote?.shared?.isPublic ? (
                <>
                  <View style={[styles.linkInputRow, { backgroundColor: colors.soft, borderColor: colors.line }]}>
                    <Text style={[styles.linkInputText, { color: colors.ink }]} numberOfLines={1}>
                      {`https://mydeepwork.in/p/${pubSid || shareSid}`}
                    </Text>
                    <TouchableOpacity
                      style={[styles.copyBtn, { backgroundColor: colors.panel }]}
                      onPress={copyPublicLink}
                    >
                      <Copy size={16} color={colors.ink} />
                    </TouchableOpacity>
                  </View>

                  <View style={styles.publishActionsRow}>
                    <TouchableOpacity
                      style={[styles.openPubBtn, { backgroundColor: colors.soft }]}
                      onPress={openPublicPage}
                    >
                      <Eye size={15} color={colors.ink} />
                      <Text style={[styles.openPubBtnText, { color: colors.ink }]}>Open public page</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.stopPublishBtn}
                      onPress={handleStopPublishing}
                    >
                      <Text style={{ color: colors.danger, fontWeight: '600', fontSize: 13 }}>
                        Stop publishing
                      </Text>
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <TouchableOpacity
                  style={[styles.doPublishBtn, { backgroundColor: colors.accent }]}
                  onPress={handleCreatePublicLink}
                  disabled={isPublishing}
                >
                  {isPublishing ? (
                    <ActivityIndicator size="small" color={colors.accentInk} />
                  ) : (
                    <>
                      <Globe size={16} color={colors.accentInk} />
                      <Text style={[styles.doPublishBtnText, { color: colors.accentInk }]}>
                        Create public view link
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              )}

              {/* Extra Public Options */}
              <View style={[styles.pubOptionsBlock, { borderTopColor: colors.line }]}>
                <Text style={[styles.optionLabel, { color: colors.muted }]}>
                  GOOGLE ANALYTICS ID FOR VIEW COUNTS (OPTIONAL)
                </Text>
                <TextInput
                  style={[styles.gaInput, { backgroundColor: colors.soft, color: colors.ink, borderColor: colors.line }]}
                  placeholder="G-XXXXXXXXXX"
                  placeholderTextColor={colors.muted}
                  value={gaId}
                  onChangeText={(val) => {
                    const u = val.toUpperCase();
                    setGaId(u);
                    AsyncStorage.setItem('mydeepwork:ga', u).catch(() => {});
                  }}
                />

                <TouchableOpacity
                  style={styles.chkRow}
                  onPress={() => {
                    const next = !pubAuthor;
                    setPubAuthor(next);
                    AsyncStorage.setItem('mydeepwork:pubAuthor', String(next)).catch(() => {});
                  }}
                >
                  <View style={[styles.chkBox, { borderColor: pubAuthor ? colors.accent : colors.line, backgroundColor: pubAuthor ? colors.accent : 'transparent' }]}>
                    {pubAuthor && <Check size={14} color={colors.accentInk} />}
                  </View>
                  <Text style={[styles.chkLabel, { color: colors.ink }]}>
                    Show my name, photo and last-updated time
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.downloadHtmlBtn, { backgroundColor: colors.soft }]}
                  onPress={handleDownloadOfflineHtml}
                >
                  <Download size={15} color={colors.ink} />
                  <Text style={[styles.downloadHtmlText, { color: colors.ink }]}>
                    Download offline HTML backup
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Share This Note Sheet (Matching Screenshot 2) */}
          {showShareSheet && (
            <View style={[styles.topSheet, { backgroundColor: colors.panel, borderBottomColor: colors.line }]}>
              <View style={styles.sheetHeader}>
                <Text style={[styles.sheetTitle, { color: colors.ink }]}>Share this note</Text>
                <TouchableOpacity onPress={() => setShowShareSheet(false)}>
                  <X size={18} color={colors.muted} />
                </TouchableOpacity>
              </View>
              <Text style={[styles.sheetDesc, { color: colors.muted }]}>
                Choose what people with the link can do. You can change this later.
              </Text>

              {/* Mode Switcher */}
              <View style={[styles.modeSegment, { backgroundColor: colors.soft }]}>
                <TouchableOpacity
                  style={[
                    styles.modeBtn,
                    shareMode === 'edit' && [styles.modeBtnActive, { backgroundColor: colors.panel }],
                  ]}
                  onPress={() => handleShareModeChange('edit')}
                >
                  <Pencil size={15} color={shareMode === 'edit' ? colors.accent : colors.muted} />
                  <Text style={[styles.modeBtnText, { color: shareMode === 'edit' ? colors.ink : colors.muted, fontWeight: shareMode === 'edit' ? '700' : '500' }]}>
                    Can edit
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.modeBtn,
                    shareMode === 'view' && [styles.modeBtnActive, { backgroundColor: colors.panel }],
                  ]}
                  onPress={() => handleShareModeChange('view')}
                >
                  <Eye size={15} color={shareMode === 'view' ? colors.accent : colors.muted} />
                  <Text style={[styles.modeBtnText, { color: shareMode === 'view' ? colors.ink : colors.muted, fontWeight: shareMode === 'view' ? '700' : '500' }]}>
                    Can view
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Share URL Input */}
              <View style={[styles.linkInputRow, { backgroundColor: colors.soft, borderColor: colors.line }]}>
                <Text style={[styles.linkInputText, { color: colors.ink }]} numberOfLines={1}>
                  {shareSid ? `https://mydeepwork.in/s/${shareSid}` : 'Tap Copy to generate share link'}
                </Text>
                <TouchableOpacity
                  style={[styles.copyBtn, { backgroundColor: colors.panel }]}
                  onPress={copyNoteShareLink}
                >
                  <Copy size={16} color={colors.ink} />
                </TouchableOpacity>
              </View>

              {/* People Associated in Share Sheet */}
              {associatedMembers.length > 0 && (
                <View style={[styles.sheetMembersBlock, { borderTopColor: colors.line }]}>
                  <Text style={[styles.sheetMembersTitle, { color: colors.muted }]}>
                    👥 People associated with this file ({associatedMembers.length})
                  </Text>
                  <ScrollView style={{ maxHeight: 110 }}>
                    {associatedMembers.map((m, idx) => {
                      const photoUrl = resolvePhotoUrl(m.photo || (m.isSelf ? session?.photo : (m.isOwner ? selectedNote?.shared?.ownerPhoto : null)));
                      return (
                        <View key={m.id || idx} style={styles.sheetMemberItem}>
                          <Avatar
                            photo={photoUrl}
                            name={m.name || 'User'}
                            size={28}
                            backgroundColor={colors.accent}
                            textColor={colors.accentInk}
                            isOwner={m.isOwner}
                            ownerBorderColor={colors.accent}
                            style={{ marginRight: 10 }}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.sheetMemberName, { color: colors.ink }]} numberOfLines={1}>
                              {m.name} {m.isSelf ? '(You)' : ''}
                            </Text>
                            <Text style={[styles.sheetMemberSub, { color: colors.muted }]}>
                              {m.username ? `@${m.username} • ` : ''}
                              {m.isOwner ? 'Owner' : (shareMode === 'edit' ? 'Can edit' : 'View only')}
                            </Text>
                          </View>
                          <View style={[styles.rolePillSmall, { backgroundColor: m.isOwner ? `${colors.star}20` : colors.soft }]}>
                            <Text style={[styles.rolePillSmallText, { color: m.isOwner ? colors.star : colors.muted }]}>
                              {m.isOwner ? 'Owner' : (m.role === 'editor' ? 'Editor' : 'Viewer')}
                            </Text>
                          </View>
                        </View>
                      );
                    })}
                  </ScrollView>
                </View>
              )}

              {isOwn && isShared && (
                <TouchableOpacity
                  style={styles.stopShareActionBtn}
                  onPress={handleStopSharing}
                >
                  <Text style={{ color: colors.danger, fontWeight: '600', fontSize: 13 }}>
                    Stop sharing
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Note Editor Content & Formatting Area */}
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={[
              { flex: 1 },
              Platform.OS === 'android' && androidKeyboardHeight > 0 && { paddingBottom: androidKeyboardHeight }
            ]}
          >
            {noteContentLoading ? (
              <View style={styles.noteLoader}>
                <ActivityIndicator size="small" color={colors.accent} />
              </View>
            ) : editorMode === 'preview' ? (
              <ScrollView
                style={styles.editorMainScroll}
                contentContainerStyle={styles.editorMainContent}
                keyboardShouldPersistTaps="handled"
              >
                <NotePreviewRenderer
                  content={editorBody}
                  colors={colors}
                  onToggleChecklist={handleToggleChecklistInPreview}
                />
              </ScrollView>
            ) : (
              <ScrollView
                style={styles.editorMainScroll}
                contentContainerStyle={styles.editorMainContent}
                keyboardShouldPersistTaps="handled"
              >
                <TextInput
                  ref={editorInputRef}
                  style={[styles.noteBodyInput, { color: colors.ink }]}
                  placeholder="Start typing your note… (Markdown supported)"
                  placeholderTextColor={colors.muted}
                  value={editorBody}
                  onChangeText={handleTextChange}
                  onSelectionChange={(e) => setSelection(e.nativeEvent.selection)}
                  multiline
                  textAlignVertical="top"
                  editable={canEdit}
                />
              </ScrollView>
            )}

            {/* Subbars: Text Color Palette */}
            {showColorBar && (
              <View style={[styles.subbarPalette, { backgroundColor: colors.panel, borderTopColor: colors.line }]}>
                <View style={styles.paletteRow}>
                  <Text style={[styles.paletteLabel, { color: colors.muted }]}>Text</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {TEXT_COLORS.map(([c, label, bg]) => (
                      <TouchableOpacity
                        key={c}
                        style={[styles.colorSwatch, { borderColor: colors.line }]}
                        onPress={() => applyColor(c)}
                      >
                        <Text style={{ color: bg, fontWeight: '800', fontSize: 14 }}>A</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>

                <View style={[styles.paletteRow, { marginTop: 6 }]}>
                  <Text style={[styles.paletteLabel, { color: colors.muted }]}>Highlight</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {HILITES.map(([c, label, bg]) => (
                      <TouchableOpacity
                        key={c}
                        style={[styles.hiliteSwatch, { backgroundColor: bg, borderColor: colors.line }]}
                        onPress={() => applyHighlight(c)}
                      >
                        {c === 'none' && <X size={14} color={colors.muted} />}
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              </View>
            )}

            {/* Subbars: Link Input Bar */}
            {showLinkBar && (
              <View style={[styles.subbarLink, { backgroundColor: colors.panel, borderTopColor: colors.line }]}>
                <TextInput
                  style={[styles.linkInputUrl, { backgroundColor: colors.soft, color: colors.ink, borderColor: colors.line }]}
                  placeholder="Paste URL, e.g. drive.google.com/…"
                  placeholderTextColor={colors.muted}
                  value={linkUrlInput}
                  onChangeText={setLinkUrlInput}
                  autoCapitalize="none"
                />
                <TouchableOpacity
                  style={[styles.applyLinkBtn, { backgroundColor: colors.accent }]}
                  onPress={applyLink}
                >
                  <Text style={{ color: colors.accentInk, fontWeight: '700', fontSize: 13 }}>Apply</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.cancelLinkBtn, { backgroundColor: colors.soft }]}
                  onPress={() => setShowLinkBar(false)}
                >
                  <X size={16} color={colors.muted} />
                </TouchableOpacity>
              </View>
            )}

            {/* Subbars: Image Upload / URL Sheet */}
            {showImageModal && (
              <View style={[styles.subbarLink, { backgroundColor: colors.panel, borderTopColor: colors.line, flexDirection: 'column', height: 'auto', paddingVertical: 10, paddingHorizontal: 12 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', marginBottom: 8 }}>
                  <Text style={{ color: colors.ink, fontWeight: '700', fontSize: 13 }}>Add Image</Text>
                  <TouchableOpacity onPress={() => setShowImageModal(false)}>
                    <X size={16} color={colors.muted} />
                  </TouchableOpacity>
                </View>
                <View style={{ flexDirection: 'row', gap: 8, width: '100%', marginBottom: 8 }}>
                  <TouchableOpacity
                    style={[styles.applyLinkBtn, { flex: 1, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }]}
                    onPress={pickImageForNote}
                  >
                    <ImageIcon size={15} color={colors.accentInk} />
                    <Text style={{ color: colors.accentInk, fontWeight: '700', fontSize: 13 }}>Upload from Gallery</Text>
                  </TouchableOpacity>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%', gap: 8 }}>
                  <TextInput
                    style={[styles.linkInputUrl, { flex: 1, backgroundColor: colors.soft, color: colors.ink, borderColor: colors.line }]}
                    placeholder="Or paste image URL (https://…)"
                    placeholderTextColor={colors.muted}
                    value={imageUrlInput}
                    onChangeText={setImageUrlInput}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity
                    style={[styles.applyLinkBtn, { backgroundColor: colors.accent }]}
                    onPress={() => {
                      const url = imageUrlInput.trim();
                      if (url) {
                        insertBlock(`![Image](${url})`);
                        setImageUrlInput('');
                        setShowImageModal(false);
                        showToast('Image link added');
                      }
                    }}
                  >
                    <Text style={{ color: colors.accentInk, fontWeight: '700', fontSize: 13 }}>Add URL</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Rich Text Formatting Toolbar */}
            {canEdit && editorMode === 'edit' && (
              <View style={[styles.formattingToolbar, { backgroundColor: colors.panel, borderTopColor: colors.line }]}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.toolbarScrollContent}
                  keyboardShouldPersistTaps="always"
                >
                  {/* Undo & Redo */}
                  <TouchableOpacity style={styles.tbBtn} onPress={handleUndo}>
                    <Undo2 size={17} color={colors.ink} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.tbBtn} onPress={handleRedo}>
                    <Redo2 size={17} color={colors.ink} />
                  </TouchableOpacity>

                  <View style={[styles.tbSep, { backgroundColor: colors.line }]} />

                  {/* Block Styles: T, H1, H2, H3 */}
                  <TouchableOpacity style={styles.tbBtn} onPress={() => toggleBlockStyle('')}>
                    <Text style={[styles.tbTxt, { color: colors.ink }]}>T</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.tbBtn} onPress={() => toggleBlockStyle('# ')}>
                    <Text style={[styles.tbTxt, { color: colors.ink, fontWeight: '800' }]}>H1</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.tbBtn} onPress={() => toggleBlockStyle('## ')}>
                    <Text style={[styles.tbTxt, { color: colors.ink, fontWeight: '800' }]}>H2</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.tbBtn} onPress={() => toggleBlockStyle('### ')}>
                    <Text style={[styles.tbTxt, { color: colors.ink, fontWeight: '800' }]}>H3</Text>
                  </TouchableOpacity>

                  <View style={[styles.tbSep, { backgroundColor: colors.line }]} />

                  {/* Inline Styles: B, I, U, S, A */}
                  <TouchableOpacity style={styles.tbBtn} onPress={() => toggleInlineStyle('**', '**')}>
                    <Text style={[styles.tbTxt, { color: colors.ink, fontWeight: '900' }]}>B</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.tbBtn} onPress={() => toggleInlineStyle('*', '*')}>
                    <Text style={[styles.tbTxt, { color: colors.ink, fontStyle: 'italic', fontFamily: 'serif' }]}>I</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.tbBtn} onPress={() => toggleInlineStyle('<u>', '</u>')}>
                    <Text style={[styles.tbTxt, { color: colors.ink, textDecorationLine: 'underline' }]}>U</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.tbBtn} onPress={() => toggleInlineStyle('~~', '~~')}>
                    <Text style={[styles.tbTxt, { color: colors.ink, textDecorationLine: 'line-through' }]}>S</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.tbBtn, showColorBar && { backgroundColor: `${colors.accent}20` }]}
                    onPress={() => { setShowColorBar(!showColorBar); setShowLinkBar(false); setShowImageModal(false); }}
                  >
                    <View style={{ alignItems: 'center' }}>
                      <Text style={[styles.tbTxt, { color: colors.ink, fontWeight: '700' }]}>A</Text>
                      <View style={{ width: 14, height: 2.5, backgroundColor: colors.accent, marginTop: -2 }} />
                    </View>
                  </TouchableOpacity>

                  <View style={[styles.tbSep, { backgroundColor: colors.line }]} />

                  {/* Lists & Structure */}
                  <TouchableOpacity style={styles.tbBtn} onPress={() => toggleBlockStyle('- ')}>
                    <List size={18} color={colors.ink} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.tbBtn} onPress={handleNumberedList}>
                    <ListOrdered size={18} color={colors.ink} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.tbBtn} onPress={() => toggleBlockStyle('- [ ] ')}>
                    <ListTodo size={18} color={colors.ink} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.tbBtn} onPress={() => toggleBlockStyle('> ')}>
                    <Quote size={17} color={colors.ink} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.tbBtn} onPress={toggleCode}>
                    <Code size={18} color={colors.ink} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.tbBtn} onPress={insertDivider}>
                    <Minus size={18} color={colors.ink} />
                  </TouchableOpacity>

                  <View style={[styles.tbSep, { backgroundColor: colors.line }]} />

                  {/* Link, Image, Table */}
                  <TouchableOpacity
                    style={[styles.tbBtn, showLinkBar && { backgroundColor: `${colors.accent}20` }]}
                    onPress={() => { setShowLinkBar(!showLinkBar); setShowColorBar(false); setShowImageModal(false); }}
                  >
                    <LinkIcon size={17} color={showLinkBar ? colors.accent : colors.ink} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.tbBtn, showImageModal && { backgroundColor: `${colors.accent}20` }]}
                    onPress={() => { setShowImageModal(!showImageModal); setShowColorBar(false); setShowLinkBar(false); }}
                  >
                    <ImageIcon size={17} color={showImageModal ? colors.accent : colors.ink} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.tbBtn} onPress={insertTable}>
                    <Table size={17} color={colors.ink} />
                  </TouchableOpacity>

                  <View style={[styles.tbSep, { backgroundColor: colors.line }]} />

                  {/* Alignment & Indent */}
                  <TouchableOpacity style={styles.tbBtn} onPress={() => applyAlignment('left')}>
                    <AlignLeft size={17} color={colors.ink} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.tbBtn} onPress={() => applyAlignment('center')}>
                    <AlignCenter size={17} color={colors.ink} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.tbBtn} onPress={() => applyAlignment('right')}>
                    <AlignRight size={17} color={colors.ink} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.tbBtn} onPress={handleIndent}>
                    <Indent size={17} color={colors.ink} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.tbBtn} onPress={handleOutdent}>
                    <Outdent size={17} color={colors.ink} />
                  </TouchableOpacity>

                  <View style={[styles.tbSep, { backgroundColor: colors.line }]} />

                  {/* Clear formatting & Dictation */}
                  <TouchableOpacity style={styles.tbBtn} onPress={clearFormatting}>
                    <RemoveFormatting size={17} color={colors.ink} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.tbBtn} onPress={handleDictate}>
                    <Mic size={17} color={colors.ink} />
                  </TouchableOpacity>

                  <View style={[styles.tbSep, { backgroundColor: colors.line }]} />

                  {/* Preview Button in Toolbar */}
                  <TouchableOpacity
                    style={[styles.tbBtn, { paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                    onPress={() => {
                      Keyboard.dismiss();
                      setEditorMode('preview');
                    }}
                  >
                    <Eye size={16} color={colors.accent} />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.accent }}>Preview</Text>
                  </TouchableOpacity>
                </ScrollView>
              </View>
            )}
          </KeyboardAvoidingView>

          {/* Associated with this file Modal (Matching Screenshot 3) */}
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
                        {associatedMembers.length} {associatedMembers.length === 1 ? 'person is' : 'people are'} associated with "{editorTitle || 'Demo'}"
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity onPress={() => setShowMembersModal(false)}>
                    <X size={20} color={colors.muted} />
                  </TouchableOpacity>
                </View>

                <ScrollView style={{ maxHeight: 320, marginTop: 14 }}>
                  {associatedMembers.map((m, idx) => {
                    const photoUrl = resolvePhotoUrl(m.photo || (m.isSelf ? session?.photo : (m.isOwner ? selectedNote?.shared?.ownerPhoto : null)));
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
                      setShowShareSheet(true);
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
                    <View style={[styles.onlineHeaderDot, { backgroundColor: '#10B981' }]} />
                    <View style={{ marginLeft: 8 }}>
                      <Text style={[styles.shareModalTitle, { color: colors.ink }]}>Who's Online</Text>
                      <Text style={[styles.memberSubText, { color: colors.muted }]}>
                        {onlineCount} {onlineCount === 1 ? 'teammate' : 'teammates'} active now
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity onPress={() => setShowOnlineModal(false)}>
                    <X size={20} color={colors.muted} />
                  </TouchableOpacity>
                </View>

                {/* Filter Tabs */}
                <View style={[styles.onlineTabsRow, { backgroundColor: colors.soft }]}>
                  <TouchableOpacity
                    style={[
                      styles.onlineTabBtn,
                      onlineFilter === 'online' && [styles.onlineTabBtnActive, { backgroundColor: colors.panel }],
                    ]}
                    onPress={() => setOnlineFilter('online')}
                  >
                    <Text style={[styles.onlineTabBtnText, { color: onlineFilter === 'online' ? colors.ink : colors.muted, fontWeight: onlineFilter === 'online' ? '700' : '500' }]}>
                      Online ({onlineCount})
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.onlineTabBtn,
                      onlineFilter === 'all' && [styles.onlineTabBtnActive, { backgroundColor: colors.panel }],
                    ]}
                    onPress={() => setOnlineFilter('all')}
                  >
                    <Text style={[styles.onlineTabBtnText, { color: onlineFilter === 'all' ? colors.ink : colors.muted, fontWeight: onlineFilter === 'all' ? '700' : '500' }]}>
                      All Team ({presenceUsers.length})
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Search */}
                <View style={[styles.onlineSearchBox, { backgroundColor: colors.soft, borderColor: colors.line }]}>
                  <Search size={16} color={colors.muted} />
                  <TextInput
                    style={[styles.onlineSearchInput, { color: colors.ink }]}
                    placeholder="Search people…"
                    placeholderTextColor={colors.muted}
                    value={onlineSearch}
                    onChangeText={setOnlineSearch}
                  />
                </View>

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
                        const isOnline = u.isOnline ?? onlineUsernames.has(uUser);
                        const isSelf = session?.username && uUser === session.username.toLowerCase();
                        const photoUrl = resolvePhotoUrl(u.photo || (isSelf ? session?.photo : null));

                        return (
                          <View key={u.u || idx} style={[styles.presenceRow, { borderBottomColor: colors.line }]}>
                            <View style={styles.presenceAvatarWrap}>
                              <Avatar
                                photo={photoUrl}
                                name={u.name || u.u || 'User'}
                                size={36}
                                backgroundColor={colors.accent}
                                textColor={colors.accentInk}
                              />
                              <View style={[styles.avatarStatusBadge, { backgroundColor: isOnline ? '#10B981' : colors.muted }]} />
                            </View>

                            <View style={styles.memberInfo}>
                              <View style={styles.memberNameLine}>
                                <Text style={[styles.memberNameText, { color: colors.ink }]}>
                                  {u.name || u.u}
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

                            <View style={[styles.rolePill, { backgroundColor: isOnline ? 'rgba(16, 185, 129, 0.15)' : colors.soft }]}>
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
        </SafeAreaView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerRefreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 42,
    borderRadius: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    padding: 0,
  },
  starFilterBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newNoteBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notesList: {
    padding: 16,
    paddingBottom: 110,
  },
  noteCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  noteTitle: {
    fontSize: 16,
    fontWeight: '700',
    flex: 1,
  },
  starIconBtn: {
    padding: 4,
    marginLeft: 8,
  },
  noteSnippet: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  noteTime: {
    fontSize: 11,
    fontWeight: '500',
  },
  cardSharedChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  cardSharedText: {
    fontSize: 11,
    fontWeight: '700',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
    marginTop: 40,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 16,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  // Editor Styles
  editorSafe: {
    flex: 1,
  },
  mainHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    overflow: 'hidden',
  },
  backBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 2,
  },
  headTitleBlock: {
    flex: 1,
    flexShrink: 1,
    minWidth: 60,
    marginRight: 4,
    justifyContent: 'center',
  },
  headTitleInput: {
    fontSize: 14.5,
    fontWeight: '700',
    padding: 0,
  },
  headActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    flexShrink: 0,
  },
  onlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 5,
    height: 26,
    borderRadius: 13,
    gap: 3,
  },
  greenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },
  onlineText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  headIconBtn: {
    width: 26,
    height: 26,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    height: 26,
    borderRadius: 6,
    gap: 3,
    flexShrink: 0,
  },
  headerSaveBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  moreMenuCard: {
    width: '88%',
    maxWidth: 340,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 8,
  },
  moreMenuHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  moreMenuTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  moreMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  moreMenuIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreMenuText: {
    fontSize: 14,
    fontWeight: '600',
  },
  moreMenuSub: {
    fontSize: 11,
    marginTop: 2,
  },
  activeBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  activeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  sharedByline: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 8,
    flexWrap: 'wrap',
  },
  avatarStack: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stackAvatarMore: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -8,
  },
  stackAvatarMoreText: {
    fontSize: 10,
    fontWeight: '700',
  },
  bylineTextWrap: {
    flexShrink: 1,
  },
  bylineSummary: {
    fontSize: 13,
  },
  peopleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  peopleBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  permText: {
    fontSize: 12,
  },
  sharedPillTag: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    gap: 4,
  },
  sharedPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  // Delete confirm
  confirmSheet: {
    padding: 14,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  confirmText: {
    fontSize: 13,
    flex: 1,
    fontWeight: '600',
  },
  confirmBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  confirmBtnSec: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  confirmBtnDanger: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  // Top sheets (Publish & Share)
  topSheet: {
    padding: 16,
    borderBottomWidth: 1,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  sheetDesc: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12,
  },
  linkInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingLeft: 12,
    paddingRight: 4,
    height: 42,
    marginBottom: 10,
  },
  linkInputText: {
    flex: 1,
    fontSize: 13,
  },
  copyBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  publishActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  openPubBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  openPubBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  stopPublishBtn: {
    padding: 6,
  },
  doPublishBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    gap: 8,
    marginBottom: 12,
  },
  doPublishBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  pubOptionsBlock: {
    borderTopWidth: 1,
    paddingTop: 12,
    marginTop: 6,
  },
  optionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  gaInput: {
    height: 40,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 13,
    marginBottom: 12,
  },
  chkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  chkBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chkLabel: {
    fontSize: 13,
  },
  downloadHtmlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 8,
  },
  downloadHtmlText: {
    fontSize: 13,
    fontWeight: '600',
  },
  // Share mode switcher
  modeSegment: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 3,
    marginBottom: 12,
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  modeBtnActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  modeBtnText: {
    fontSize: 13,
  },
  sheetMembersBlock: {
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 6,
  },
  sheetMembersTitle: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
  },
  sheetMemberItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  sheetMemberName: {
    fontSize: 13,
    fontWeight: '600',
  },
  sheetMemberSub: {
    fontSize: 11,
  },
  rolePillSmall: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  rolePillSmallText: {
    fontSize: 10,
    fontWeight: '700',
  },
  stopShareActionBtn: {
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingVertical: 4,
  },
  // Editor scroll & text input
  editorMainScroll: {
    flex: 1,
  },
  editorMainContent: {
    padding: 18,
    paddingBottom: 40,
    minHeight: '100%',
  },
  noteBodyInput: {
    fontSize: 16,
    lineHeight: 24,
    minHeight: 350,
  },
  noteLoader: {
    padding: 30,
    alignItems: 'center',
  },
  // Subbars (Color & Link)
  subbarPalette: {
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  paletteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  paletteLabel: {
    fontSize: 12,
    fontWeight: '600',
    width: 60,
  },
  colorSwatch: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hiliteSwatch: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subbarLink: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 8,
  },
  linkInputUrl: {
    flex: 1,
    height: 38,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  applyLinkBtn: {
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelLinkBtn: {
    width: 38,
    height: 38,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Toolbar
  formattingToolbar: {
    borderTopWidth: 1,
    height: 48,
  },
  toolbarScrollContent: {
    alignItems: 'center',
    paddingHorizontal: 8,
    gap: 2,
  },
  tbBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tbTxt: {
    fontSize: 14,
  },
  tbSep: {
    width: 1,
    height: 20,
    marginHorizontal: 4,
  },
  // Associated members modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  membersModalCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 8,
  },
  shareModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  shareModalTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  memberSubText: {
    fontSize: 12,
    marginTop: 2,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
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
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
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
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  rolePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  membersFoot: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 18,
  },
  footShareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  footCloseBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  // Online modal
  onlineModalCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 8,
  },
  onlineHeaderDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  onlineTabsRow: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 3,
    marginTop: 14,
  },
  onlineTabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 8,
  },
  onlineTabBtnActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  onlineTabBtnText: {
    fontSize: 13,
  },
  onlineSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    height: 38,
    marginTop: 12,
    gap: 6,
  },
  onlineSearchInput: {
    flex: 1,
    fontSize: 13,
    padding: 0,
  },
  presenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  presenceAvatarWrap: {
    position: 'relative',
    marginRight: 10,
  },
  avatarStatusBadge: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: '#FFF',
  },
  onlineCloseBtn: {
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 16,
  },
});
export default NotesScreen;
