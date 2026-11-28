import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Switch,
  Alert,
  Share as NativeShare
} from 'react-native';
import { Haptics } from '../utils/haptics';
import * as Clipboard from 'expo-clipboard';
import {
  X,
  Users,
  Database,
  History,
  KeyRound,
  Search,
  Eye,
  EyeOff,
  RefreshCw,
  Pencil,
  Pause,
  Play,
  Trash2,
  Check,
  CheckCircle2,
  Clock,
  RotateCcw,
  Plus,
  Shield,
  FileText,
  Share2,
  Copy
} from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { useKeyboard } from '../hooks/useKeyboard';
import { Avatar } from './Avatar';
import { adminAPI, authAPI } from '../services/api';

function formatRelativeTime(dateString) {
  if (!dateString) return 'Never';
  const diffSec = Math.floor((Date.now() - new Date(dateString).getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(dateString).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function generateRandomPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
  let pw = '';
  for (let i = 0; i < 12; i++) {
    pw += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pw;
}

export const AdminPanelModal = ({ visible, onClose }) => {
  const { colors, session, showToast, onlineUsers, subscribeAdminEvents } = useApp();
  const { keyboardHeight, isKeyboardVisible } = useKeyboard();

  // Active Tab: 'people' | 'backups' | 'logs' | 'resets'
  const [activeTab, setActiveTab] = useState('people');
  const [loading, setLoading] = useState(false);

  // Config & Users state
  const [requireLogin, setRequireLogin] = useState(true);
  const [teamUsers, setTeamUsers] = useState([]);
  const [presenceMap, setPresenceMap] = useState({});

  // Add person form state
  const [addName, setAddName] = useState('');
  const [addUsername, setAddUsername] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addPassword, setAddPassword] = useState(() => generateRandomPassword());
  const [showPassword, setShowPassword] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);

  // Edit person state
  const [editingUser, setEditingUser] = useState(null);
  const [editName, setEditName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Reset password modal state
  const [resettingUser, setResettingUser] = useState(null);
  const [resetNewPw, setResetNewPw] = useState('');
  const [savingReset, setSavingReset] = useState(false);

  // Team search & filter
  const [userFilter, setUserFilter] = useState('all'); // 'all' | 'online' | 'offline'
  const [searchQuery, setSearchQuery] = useState('');

  // Backups state
  const [backups, setBackups] = useState([]);
  const [backupConfig, setBackupConfig] = useState(null);
  const [manualLabel, setManualLabel] = useState('');
  const [creatingBackup, setCreatingBackup] = useState(false);

  // Activity Logs state
  const [logs, setLogs] = useState([]);
  const [logCategoryFilter, setLogCategoryFilter] = useState('all');
  const [logUserFilter, setLogUserFilter] = useState('all');
  const [logSearchQuery, setLogSearchQuery] = useState('');

  // Reset Requests state
  const [resetRequests, setResetRequests] = useState([]);
  const [queryFilter, setQueryFilter] = useState('pending'); // 'pending' | 'all' | 'accepted' | 'declined'
  const [refreshingQueries, setRefreshingQueries] = useState(false);

  const pendingQueriesCount = useMemo(() => {
    return resetRequests.filter(r => r.status === 'pending').length;
  }, [resetRequests]);

  const filteredRequests = useMemo(() => {
    return resetRequests.filter(r => {
      if (queryFilter === 'pending') return r.status === 'pending';
      if (queryFilter === 'accepted') return r.status === 'accepted';
      if (queryFilter === 'declined') return r.status === 'declined';
      return true;
    });
  }, [resetRequests, queryFilter]);

  // Load all admin data
  const loadAdminData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [cfgRes, usersRes, bkpRes, bkpCfg, logsRes, reqRes, presRes] = await Promise.all([
        adminAPI.getConfig().catch(() => ({ requireLogin: false })),
        adminAPI.getUsers().catch(() => ({ users: [] })),
        adminAPI.getBackups().catch(() => ({ backups: [] })),
        adminAPI.getBackupConfig().catch(() => ({ autoBackupEnabled: true, intervalHours: 24 })),
        adminAPI.getLogs({ limit: 200 }).catch(() => ({ logs: [] })),
        adminAPI.getResetRequests().catch(() => ({ requests: [] })),
        authAPI.getPresence().catch(() => ({}))
      ]);

      if (cfgRes) setRequireLogin(Boolean(cfgRes.requireLogin));
      if (usersRes?.users) setTeamUsers(usersRes.users);
      if (bkpRes?.backups) setBackups(bkpRes.backups);
      if (bkpCfg) setBackupConfig(bkpCfg);
      if (logsRes?.logs) setLogs(logsRes.logs);
      if (reqRes?.requests) setResetRequests(reqRes.requests);
      if (presRes?.onlineUsers && Array.isArray(presRes.onlineUsers)) {
        const pMap = {};
        presRes.onlineUsers.forEach(u => {
          pMap[String(u).toLowerCase()] = { online: true };
        });
        if (session?.username) {
          pMap[session.username.toLowerCase()] = { online: true };
        }
        setPresenceMap(pMap);
      } else if (presRes?.presence) {
        setPresenceMap(presRes.presence);
      }
    } catch {
      if (!silent) showToast('Could not load administrative data.');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const handleManualRefreshQueries = async () => {
    setRefreshingQueries(true);
    try {
      try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
      const res = await adminAPI.getResetRequests();
      if (res?.requests) {
        setResetRequests(res.requests);
        showToast('Reset queries updated.');
      }
    } catch {
      showToast('Failed to refresh queries.');
    } finally {
      setRefreshingQueries(false);
    }
  };

  // Real-time auto-refresh on mount and WebSocket events
  useEffect(() => {
    if (!visible) return;
    loadAdminData();

    // Auto-refresh every 6s while modal is open to guarantee changes on web reflect immediately
    const pollInterval = setInterval(() => {
      loadAdminData(true);
    }, 6000);

    // Instant real-time WebSocket sync
    const unsubscribe = subscribeAdminEvents?.((event) => {
      loadAdminData(true);
    });

    return () => {
      clearInterval(pollInterval);
      unsubscribe?.();
    };
  }, [visible, subscribeAdminEvents]);

  // Helper to check if a user is online
  const checkOnline = useCallback((uObj) => {
    const uKey = String(uObj?.u || uObj?.username || '').toLowerCase();
    const isSelf = session?.username && uKey === session.username.toLowerCase();
    return isSelf || Boolean(presenceMap[uKey]?.online || onlineUsers?.has?.(uKey));
  }, [presenceMap, onlineUsers, session]);

  // Derived counts
  const onlineCount = useMemo(() => {
    return teamUsers.filter(checkOnline).length;
  }, [teamUsers, checkOnline]);

  const activeCount = useMemo(() => {
    return teamUsers.filter(u => u.status !== 'disabled').length;
  }, [teamUsers]);

  const turnedOffCount = useMemo(() => {
    return teamUsers.filter(u => u.status === 'disabled').length;
  }, [teamUsers]);

  // Filtered users
  const filteredUsers = useMemo(() => {
    const q = (searchQuery || '').trim().toLowerCase();
    return teamUsers.filter(u => {
      const isOnline = checkOnline(u);
      if (userFilter === 'online' && !isOnline) return false;
      if (userFilter === 'offline' && isOnline) return false;

      if (!q) return true;
      const matchName = (u.name || '').toLowerCase().includes(q);
      const matchU = (u.u || '').toLowerCase().includes(q);
      const matchEmail = (u.email || '').toLowerCase().includes(q);
      return matchName || matchU || matchEmail;
    });
  }, [teamUsers, checkOnline, userFilter, searchQuery]);

  // Unique actors in logs for quick filtering
  const logActors = useMemo(() => {
    const set = new Set();
    logs.forEach(l => {
      const u = l.actorUsername || l.username;
      if (u) set.add(u);
    });
    return Array.from(set);
  }, [logs]);

  // Filtered logs by category, user, and search
  const filteredLogs = useMemo(() => {
    return logs.filter(item => {
      if (logCategoryFilter !== 'all' && (item.category || '').toLowerCase() !== logCategoryFilter.toLowerCase()) {
        return false;
      }
      const actor = String(item.actorUsername || item.username || 'system').toLowerCase();
      if (logUserFilter !== 'all' && actor !== logUserFilter.toLowerCase()) {
        return false;
      }
      if (logSearchQuery.trim()) {
        const q = logSearchQuery.trim().toLowerCase();
        const action = String(item.action || item.type || '').toLowerCase();
        const actorName = String(item.actorName || '').toLowerCase();
        const details = typeof item.details === 'string' ? item.details.toLowerCase() : JSON.stringify(item.details || '').toLowerCase();
        if (!actor.includes(q) && !action.includes(q) && !actorName.includes(q) && !details.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [logs, logCategoryFilter, logUserFilter, logSearchQuery]);

  // Toggle Require Sign-in
  const handleToggleRequireLogin = async (nextVal) => {
    setRequireLogin(nextVal);
    try {
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {}
      await adminAPI.updateConfig({ requireLogin: nextVal });
      showToast(nextVal ? 'Sign-in is now required.' : 'Sign-in is no longer required.');
    } catch {
      setRequireLogin(!nextVal);
      showToast('Failed to update sign-in setting.');
    }
  };

  // Create new team person
  const handleCreateUser = async () => {
    const name = addName.trim();
    const username = addUsername.trim().toLowerCase();
    const email = addEmail.trim().toLowerCase();
    const password = addPassword.trim();

    if (!name || !username || !password) {
      Alert.alert('Required Fields', 'Full Name, Username, and Password are required.');
      return;
    }

    if (password.length < 8) {
      Alert.alert('Weak Password', 'Password must be at least 8 characters long.');
      return;
    }

    setCreatingUser(true);
    try {
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } catch {}
      const newUser = await adminAPI.createUser({
        name,
        username,
        email,
        password
      });

      setTeamUsers(prev => [newUser, ...prev]);
      setAddName('');
      setAddUsername('');
      setAddEmail('');
      setAddPassword(generateRandomPassword());
      showToast(`User @${username} created successfully!`);
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not create team sign-in.');
    } finally {
      setCreatingUser(false);
    }
  };

  // Toggle User CRM Access
  const handleToggleUserCrm = async (u) => {
    if (u.role === 'admin') {
      showToast('Admins always have full CRM access.');
      return;
    }
    try {
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {}
      const res = await adminAPI.toggleUserCrm(u.u);
      setTeamUsers(prev => prev.map(user => user.u === u.u ? { ...user, crm: res.crm } : user));
      showToast(`${res.crm ? 'Granted' : 'Revoked'} CRM access for @${u.u}.`);
    } catch {
      showToast('Failed to update CRM permissions.');
    }
  };

  // Toggle User Active / Disabled Status
  const handleToggleUserStatus = async (u) => {
    if (u.u === session?.username) {
      showToast('You cannot turn off your own account.');
      return;
    }
    try {
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {}
      const res = await adminAPI.toggleUserStatus(u.u);
      setTeamUsers(prev => prev.map(user => user.u === u.u ? { ...user, status: res.status } : user));
      showToast(`User @${u.u} turned ${res.status === 'active' ? 'on' : 'off'}.`);
    } catch {
      showToast('Failed to toggle user status.');
    }
  };

  // Delete User
  const handleDeleteUser = (u) => {
    if (u.u === session?.username) {
      Alert.alert('Action Blocked', 'You cannot delete your own logged-in account.');
      return;
    }

    Alert.alert(
      'Delete User',
      `Are you sure you want to permanently delete @${u.u} (${u.name})? All their sessions will be terminated.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              try {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              } catch {}
              await adminAPI.deleteUser(u.u);
              setTeamUsers(prev => prev.filter(user => user.u !== u.u));
              showToast(`User @${u.u} deleted.`);
            } catch (err) {
              showToast(err.message || 'Could not delete user.');
            }
          }
        }
      ]
    );
  };

  // Start Edit User
  const handleOpenEditUser = (u) => {
    setEditingUser(u);
    setEditName(u.name || '');
    setEditUsername(u.u || '');
    setEditEmail(u.email || '');
  };

  const handleSaveEditUser = async () => {
    if (!editingUser) return;
    setSavingEdit(true);
    try {
      const res = await adminAPI.renameUser(editingUser.u, {
        name: editName.trim(),
        newUsername: editUsername.trim().toLowerCase(),
        email: editEmail.trim().toLowerCase()
      });

      setTeamUsers(prev =>
        prev.map(u => (u.u === editingUser.u ? { ...u, name: editName.trim(), u: editUsername.trim().toLowerCase(), email: editEmail.trim().toLowerCase() } : u))
      );
      showToast('User profile updated successfully.');
      setEditingUser(null);
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not update user profile.');
    } finally {
      setSavingEdit(false);
    }
  };

  // Reset User Password
  const handleOpenResetPassword = (u) => {
    setResettingUser(u);
    setResetNewPw(generateRandomPassword());
  };

  const handleSaveResetPassword = async () => {
    if (!resettingUser) return;
    if (resetNewPw.length < 8) {
      Alert.alert('Invalid', 'Password must be at least 8 characters long.');
      return;
    }
    setSavingReset(true);
    try {
      await adminAPI.resetPassword(resettingUser.u, resetNewPw);
      Clipboard.setStringAsync(resetNewPw);
      Alert.alert(
        'Password Reset Successful',
        `New password for @${resettingUser.u}: \n\n${resetNewPw}\n\nCopied to clipboard. All active sessions have been terminated.`
      );
      setResettingUser(null);
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not reset password.');
    } finally {
      setSavingReset(false);
    }
  };

  // Create Manual Backup
  const handleCreateManualBackup = async () => {
    setCreatingBackup(true);
    try {
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } catch {}
      const res = await adminAPI.createBackup(manualLabel.trim());
      showToast(res.message || 'Manual backup created successfully!');
      setManualLabel('');
      // Reload backups
      const bkpRes = await adminAPI.getBackups();
      if (bkpRes?.backups) setBackups(bkpRes.backups);
    } catch (err) {
      Alert.alert('Error', err.message || 'Failed to create backup.');
    } finally {
      setCreatingBackup(false);
    }
  };

  // Restore Backup
  const handleRestoreBackup = (bkp) => {
    Alert.alert(
      'Restore Backup',
      `Restoring "${bkp.label || bkp.id}" will replace current database state. Are you sure?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          style: 'destructive',
          onPress: async () => {
            try {
              const res = await adminAPI.restoreBackup(bkp.id);
              showToast(res.message || 'Backup restored successfully!');
            } catch (err) {
              Alert.alert('Restore Failed', err.message || 'Could not restore backup.');
            }
          }
        }
      ]
    );
  };

  // Delete Backup
  const handleDeleteBackup = (id) => {
    Alert.alert(
      'Delete Backup',
      'Are you sure you want to delete this backup file?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await adminAPI.deleteBackup(id);
              setBackups(prev => prev.filter(b => b.id !== id));
              showToast('Backup deleted.');
            } catch (err) {
              showToast(err.message || 'Failed to delete backup.');
            }
          }
        }
      ]
    );
  };

  // Share / Export Backup Link
  const handleShareBackup = (bkp) => {
    const url = adminAPI.downloadBackupUrl(bkp.id);
    NativeShare.share({
      title: `Backup-${bkp.id}`,
      url: url,
      message: `MyDeepwork Backup: ${url}`
    }).catch(() => {});
  };

  // Undo Log Step
  const handleUndoLog = async (log) => {
    try {
      await adminAPI.undoLog(log.id);
      showToast('Action undone successfully!');
      const logsRes = await adminAPI.getLogs({ limit: 200 });
      if (logsRes?.logs) setLogs(logsRes.logs);
    } catch (err) {
      Alert.alert('Undo Failed', err.message || 'Could not undo action.');
    }
  };

  // Clear all activity logs
  const handleClearLogs = () => {
    Alert.alert(
      'Clear Activity Logs',
      'Are you sure you want to clear all activity logs? This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: async () => {
            try {
              await adminAPI.clearLogs();
              setLogs([]);
              showToast('All activity logs cleared.');
            } catch (err) {
              Alert.alert('Error', err.message || 'Failed to clear logs.');
            }
          }
        }
      ]
    );
  };

  // Accept Password Reset Request
  const handleAcceptReset = (req) => {
    const cred = req.type === 'pin' ? String(Math.floor(1000 + Math.random() * 9000)) : generateRandomPassword();
    Alert.alert(
      `Accept ${req.type === 'pin' ? 'PIN' : 'Password'} Reset`,
      `Accept reset request for ${req.name || req.username}? A new ${req.type === 'pin' ? 'PIN' : 'password'} will be assigned.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Accept & Generate',
          onPress: async () => {
            try {
              const res = await adminAPI.acceptResetRequest(req._id, cred, 'Reset approved by administrator');
              try { await Clipboard.setStringAsync(cred); } catch {}
              Alert.alert(
                'Request Accepted',
                `New credentials for ${req.username}:\n\n${req.type === 'pin' ? 'PIN' : 'Password'}: ${cred}\n\nCopied to clipboard.`
              );
              setResetRequests(prev => prev.map(r => r._id === req._id ? {
                ...r,
                status: 'accepted',
                newCredGenerated: cred,
                resolvedBy: session?.username || 'admin',
                resolvedAt: new Date().toISOString()
              } : r));
              showToast('Reset request accepted.');
            } catch (err) {
              Alert.alert('Error', err.message || 'Failed to accept reset request.');
            }
          }
        }
      ]
    );
  };

  // Decline Reset Request
  const handleDeclineReset = (req) => {
    Alert.alert(
      'Decline Reset Request',
      `Decline ${req.type === 'pin' ? 'PIN' : 'password'} reset request for ${req.username}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Decline',
          style: 'destructive',
          onPress: async () => {
            try {
              await adminAPI.declineResetRequest(req._id, 'Declined by administrator');
              setResetRequests(prev => prev.map(r => r._id === req._id ? {
                ...r,
                status: 'declined',
                resolvedBy: session?.username || 'admin',
                resolvedAt: new Date().toISOString(),
                adminNote: 'Declined by administrator'
              } : r));
              showToast('Reset request declined.');
            } catch (err) {
              showToast(err.message || 'Failed to decline request.');
            }
          }
        }
      ]
    );
  };

  // Delete Reset Request Record
  const handleDeleteReset = (req) => {
    Alert.alert(
      'Delete Query Record',
      `Delete reset request record for ${req.name || req.username}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await adminAPI.deleteResetRequest(req._id);
              setResetRequests(prev => prev.filter(r => r._id !== req._id));
              showToast('Query record removed.');
            } catch (err) {
              showToast(err.message || 'Failed to delete record.');
            }
          }
        }
      ]
    );
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: colors.panel, borderColor: colors.line }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.line }]}>
            <View style={styles.headerTitleRow}>
              <View style={[styles.iconCircle, { backgroundColor: colors.soft }]}>
                <Shield size={20} color={colors.accent} />
              </View>
              <View>
                <Text style={[styles.title, { color: colors.ink }]}>People & Access</Text>
                <Text style={[styles.subtitle, { color: colors.muted }]}>
                  {onlineCount} online · {activeCount} active · {turnedOffCount} turned off
                </Text>
              </View>
            </View>

            <View style={styles.headerRight}>
              <TouchableOpacity
                style={[styles.refreshBtn, { backgroundColor: colors.soft }]}
                onPress={loadAdminData}
                disabled={loading}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <RefreshCw size={15} color={colors.ink} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.closeBtn}
                onPress={onClose}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <X size={19} color={colors.muted} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Navigation Tabs (People, Backups, Activity Logs, Reset Queries) */}
          <View style={[styles.tabsBar, { borderBottomColor: colors.line }]}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsScroll}>
              <TouchableOpacity
                style={[
                  styles.tabBtn,
                  activeTab === 'people' && [styles.tabBtnActive, { backgroundColor: colors.soft, borderColor: colors.accent }]
                ]}
                onPress={() => setActiveTab('people')}
              >
                <Users size={14} color={activeTab === 'people' ? colors.accent : colors.muted} />
                <Text style={[styles.tabBtnText, { color: activeTab === 'people' ? colors.ink : colors.muted }]}>
                  People <Text style={{ fontWeight: '700' }}>{teamUsers.length}</Text>
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.tabBtn,
                  activeTab === 'backups' && [styles.tabBtnActive, { backgroundColor: colors.soft, borderColor: colors.accent }]
                ]}
                onPress={() => setActiveTab('backups')}
              >
                <Database size={14} color={activeTab === 'backups' ? colors.accent : colors.muted} />
                <Text style={[styles.tabBtnText, { color: activeTab === 'backups' ? colors.ink : colors.muted }]}>
                  Backups <Text style={{ fontWeight: '700' }}>{backups.length}/5</Text>
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.tabBtn,
                  activeTab === 'logs' && [styles.tabBtnActive, { backgroundColor: colors.soft, borderColor: colors.accent }]
                ]}
                onPress={() => setActiveTab('logs')}
              >
                <History size={14} color={activeTab === 'logs' ? colors.accent : colors.muted} />
                <Text style={[styles.tabBtnText, { color: activeTab === 'logs' ? colors.ink : colors.muted }]}>
                  Activity Logs <Text style={{ fontWeight: '700' }}>{logs.length}/200</Text>
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.tabBtn,
                  activeTab === 'resets' && [styles.tabBtnActive, { backgroundColor: colors.soft, borderColor: colors.accent }]
                ]}
                onPress={() => setActiveTab('resets')}
              >
                <KeyRound size={14} color={activeTab === 'resets' ? colors.accent : colors.muted} />
                <Text style={[styles.tabBtnText, { color: activeTab === 'resets' ? colors.ink : colors.muted }]}>
                  Reset Queries
                </Text>
                {pendingQueriesCount > 0 ? (
                  <View style={{ backgroundColor: '#EF4444', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1, marginLeft: 4 }}>
                    <Text style={{ color: '#FFF', fontSize: 10.5, fontWeight: '700' }}>{pendingQueriesCount}</Text>
                  </View>
                ) : (
                  <Text style={{ fontWeight: '700', fontSize: 12, marginLeft: 4, color: activeTab === 'resets' ? colors.ink : colors.muted }}>
                    {resetRequests.length}
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>

          {/* Tab Content */}
          <ScrollView contentContainerStyle={styles.scrollBody} keyboardShouldPersistTaps="handled">
            {/* TAB 1: PEOPLE */}
            {activeTab === 'people' && (
              <>
                {/* Require sign-in Card */}
                <View style={[styles.card, { backgroundColor: colors.soft, borderColor: colors.line }]}>
                  <View style={styles.cardHeaderRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardTitle, { color: colors.ink }]}>Require sign-in</Text>
                      <Text style={[styles.cardDesc, { color: colors.muted }]}>
                        {requireLogin ? 'On.' : 'Off.'} People need a team username and password from this page to use MyDeepwork.
                      </Text>
                    </View>
                    <Switch
                      value={requireLogin}
                      onValueChange={handleToggleRequireLogin}
                      trackColor={{ false: colors.line, true: '#10B981' }}
                      thumbColor="#FFF"
                    />
                  </View>
                </View>

                {/* Add a Person Card */}
                <View style={[styles.card, { backgroundColor: colors.soft, borderColor: colors.line }]}>
                  <Text style={[styles.cardTitle, { color: colors.ink, marginBottom: 12 }]}>Add a person</Text>

                  <View style={styles.formRow}>
                    <View style={styles.fieldFlex}>
                      <Text style={[styles.fieldLabel, { color: colors.muted }]}>FULL NAME *</Text>
                      <TextInput
                        style={[styles.input, { backgroundColor: colors.panel, borderColor: colors.line, color: colors.ink }]}
                        placeholder="e.g. Aditi Rao"
                        placeholderTextColor={colors.muted}
                        value={addName}
                        onChangeText={setAddName}
                      />
                    </View>

                    <View style={styles.fieldFlex}>
                      <Text style={[styles.fieldLabel, { color: colors.muted }]}>USERNAME *</Text>
                      <TextInput
                        style={[styles.input, { backgroundColor: colors.panel, borderColor: colors.line, color: colors.ink }]}
                        placeholder="e.g. aditi.rao"
                        placeholderTextColor={colors.muted}
                        value={addUsername}
                        onChangeText={setAddUsername}
                        autoCapitalize="none"
                      />
                    </View>
                  </View>

                  <View style={styles.formField}>
                    <Text style={[styles.fieldLabel, { color: colors.muted }]}>EMAIL (FOR OTP RECOVERY)</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: colors.panel, borderColor: colors.line, color: colors.ink }]}
                      placeholder="e.g. aditi@company.com"
                      placeholderTextColor={colors.muted}
                      value={addEmail}
                      onChangeText={setAddEmail}
                      keyboardType="email-address"
                      autoCapitalize="none"
                    />
                  </View>

                  <View style={styles.formField}>
                    <Text style={[styles.fieldLabel, { color: colors.muted }]}>PASSWORD *</Text>
                    <View style={[styles.pwInputWrap, { backgroundColor: colors.panel, borderColor: colors.line }]}>
                      <TextInput
                        style={[styles.pwInput, { color: colors.ink }]}
                        placeholder="••••••••••••"
                        placeholderTextColor={colors.muted}
                        value={addPassword}
                        onChangeText={setAddPassword}
                        secureTextEntry={!showPassword}
                        autoCapitalize="none"
                      />
                      <TouchableOpacity
                        style={styles.pwIconBtn}
                        onPress={() => setShowPassword(!showPassword)}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      >
                        {showPassword ? <EyeOff size={15} color={colors.muted} /> : <Eye size={15} color={colors.muted} />}
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.pwIconBtn}
                        onPress={() => {
                          setAddPassword(generateRandomPassword());
                          showToast('Generated random password');
                        }}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      >
                        <RefreshCw size={15} color={colors.muted} />
                      </TouchableOpacity>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={[styles.createBtn, { backgroundColor: colors.accent }]}
                    onPress={handleCreateUser}
                    disabled={creatingUser}
                    activeOpacity={0.8}
                  >
                    {creatingUser ? (
                      <ActivityIndicator size="small" color={colors.accentInk} />
                    ) : (
                      <Text style={[styles.createBtnText, { color: colors.accentInk }]}>Create sign-in</Text>
                    )}
                  </TouchableOpacity>
                </View>

                {/* Team Members List Section */}
                <View style={[styles.card, { backgroundColor: colors.soft, borderColor: colors.line }]}>
                  <View style={styles.teamHeader}>
                    <Text style={[styles.cardTitle, { color: colors.ink }]}>Team</Text>
                    <Text style={[styles.teamSub, { color: colors.muted }]}>
                      Tap CRM to choose who can see the CRM. Admins always can.
                    </Text>
                  </View>

                  {/* Filter Chips & Search Box */}
                  <View style={styles.filterRow}>
                    <View style={styles.chipsRow}>
                      <TouchableOpacity
                        style={[
                          styles.smallChip,
                          userFilter === 'all' && [styles.smallChipActive, { backgroundColor: colors.panel }]
                        ]}
                        onPress={() => setUserFilter('all')}
                      >
                        <Text style={[styles.smallChipText, { color: userFilter === 'all' ? colors.ink : colors.muted }]}>
                          All ({teamUsers.length})
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.smallChip,
                          userFilter === 'online' && [styles.smallChipActive, { backgroundColor: colors.panel }]
                        ]}
                        onPress={() => setUserFilter('online')}
                      >
                        <View style={[styles.onlineDot, { backgroundColor: '#10B981' }]} />
                        <Text style={[styles.smallChipText, { color: userFilter === 'online' ? colors.ink : colors.muted }]}>
                          Online ({onlineCount})
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.smallChip,
                          userFilter === 'offline' && [styles.smallChipActive, { backgroundColor: colors.panel }]
                        ]}
                        onPress={() => setUserFilter('offline')}
                      >
                        <Text style={[styles.smallChipText, { color: userFilter === 'offline' ? colors.ink : colors.muted }]}>
                          Offline ({teamUsers.length - onlineCount})
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <View style={[styles.searchWrap, { backgroundColor: colors.panel, borderColor: colors.line }]}>
                      <Search size={14} color={colors.muted} />
                      <TextInput
                        style={[styles.searchInput, { color: colors.ink }]}
                        placeholder="Search people"
                        placeholderTextColor={colors.muted}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                      />
                      {searchQuery ? (
                        <TouchableOpacity onPress={() => setSearchQuery('')}>
                          <X size={14} color={colors.muted} />
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </View>

                  {/* Users List */}
                  <View style={styles.usersList}>
                    {filteredUsers.length === 0 ? (
                      <Text style={[styles.emptyListText, { color: colors.muted }]}>No people found.</Text>
                    ) : (
                      filteredUsers.map(u => {
                        const isOnline = checkOnline(u);
                        const isCurrentUser = u.u === session?.username;
                        const isDisabled = u.status === 'disabled';
                        const hasCrm = u.role === 'admin' || Boolean(u.crm);

                        return (
                          <View
                            key={u.u}
                            style={[
                              styles.userRow,
                              { backgroundColor: colors.panel, borderColor: colors.line },
                              isDisabled && { opacity: 0.6 }
                            ]}
                          >
                            <View style={styles.userRowLeft}>
                              <Avatar
                                photo={u.photo}
                                name={u.name || u.u}
                                size={38}
                                backgroundColor={colors.soft}
                                textColor={colors.ink}
                              />

                              <View style={styles.userMetaWrap}>
                                <View style={styles.userNameBadgeRow}>
                                  <Text style={[styles.userName, { color: colors.ink }]}>{u.name || u.u}</Text>
                                  {isCurrentUser && (
                                    <View style={[styles.youBadge, { backgroundColor: colors.soft }]}>
                                      <Text style={[styles.youBadgeText, { color: colors.muted }]}>You</Text>
                                    </View>
                                  )}
                                  <View
                                    style={[
                                      styles.statusBadge,
                                      {
                                        backgroundColor: isDisabled
                                          ? 'rgba(239, 68, 68, 0.15)'
                                          : 'rgba(16, 185, 129, 0.15)'
                                      }
                                    ]}
                                  >
                                    <Text
                                      style={[
                                        styles.statusBadgeText,
                                        { color: isDisabled ? '#EF4444' : '#10B981' }
                                      ]}
                                    >
                                      {isDisabled ? 'Turned off' : 'Active'}
                                    </Text>
                                  </View>
                                </View>

                                <Text style={[styles.userSub, { color: colors.muted }]} numberOfLines={1}>
                                  @{u.u} {u.email ? `· ${u.email}` : ''} · {isOnline ? 'Online now' : `Last online ${formatRelativeTime(u.lastSeen)}`}
                                </Text>
                              </View>
                            </View>

                            {/* User Row Actions */}
                            <View style={styles.userRowActions}>
                              {/* CRM Permission Toggle Pill */}
                              <TouchableOpacity
                                style={[
                                  styles.crmPill,
                                  hasCrm
                                    ? { backgroundColor: 'rgba(16, 185, 129, 0.15)', borderColor: '#10B981' }
                                    : { backgroundColor: colors.soft, borderColor: colors.line }
                                ]}
                                onPress={() => handleToggleUserCrm(u)}
                                activeOpacity={0.7}
                              >
                                <Text
                                  style={[
                                    styles.crmPillText,
                                    { color: hasCrm ? '#10B981' : colors.muted }
                                  ]}
                                >
                                  CRM
                                </Text>
                              </TouchableOpacity>

                              {/* Edit Profile */}
                              <TouchableOpacity
                                style={[styles.miniIconBtn, { backgroundColor: colors.soft }]}
                                onPress={() => handleOpenEditUser(u)}
                                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                              >
                                <Pencil size={13} color={colors.ink} />
                              </TouchableOpacity>

                              {/* Reset Password */}
                              <TouchableOpacity
                                style={[styles.miniIconBtn, { backgroundColor: colors.soft }]}
                                onPress={() => handleOpenResetPassword(u)}
                                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                              >
                                <KeyRound size={13} color={colors.ink} />
                              </TouchableOpacity>

                              {/* Turn off / on */}
                              {!isCurrentUser && (
                                <TouchableOpacity
                                  style={[
                                    styles.miniIconBtn,
                                    { backgroundColor: isDisabled ? 'rgba(16, 185, 129, 0.15)' : colors.soft }
                                  ]}
                                  onPress={() => handleToggleUserStatus(u)}
                                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                >
                                  {isDisabled ? (
                                    <Play size={13} color="#10B981" />
                                  ) : (
                                    <Pause size={13} color={colors.muted} />
                                  )}
                                </TouchableOpacity>
                              )}

                              {/* Delete User */}
                              {!isCurrentUser && (
                                <TouchableOpacity
                                  style={[styles.miniIconBtn, { backgroundColor: 'rgba(239, 68, 68, 0.12)' }]}
                                  onPress={() => handleDeleteUser(u)}
                                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                >
                                  <Trash2 size={13} color="#EF4444" />
                                </TouchableOpacity>
                              )}
                            </View>
                          </View>
                        );
                      })
                    )}
                  </View>
                </View>
              </>
            )}

            {/* TAB 2: BACKUPS */}
            {activeTab === 'backups' && (
              <View style={styles.tabSection}>
                {/* Create Manual Backup Card */}
                <View style={[styles.card, { backgroundColor: colors.soft, borderColor: colors.line }]}>
                  <Text style={[styles.cardTitle, { color: colors.ink, marginBottom: 8 }]}>Manual Database Backup</Text>
                  <Text style={[styles.cardDesc, { color: colors.muted, marginBottom: 12 }]}>
                    Create a full snapshot backup of all notes, lists, journals, and CRM members.
                  </Text>

                  <View style={styles.backupInputRow}>
                    <TextInput
                      style={[styles.backupInput, { backgroundColor: colors.panel, borderColor: colors.line, color: colors.ink }]}
                      placeholder="Optional label (e.g. pre-update)"
                      placeholderTextColor={colors.muted}
                      value={manualLabel}
                      onChangeText={setManualLabel}
                    />
                    <TouchableOpacity
                      style={[styles.backupBtn, { backgroundColor: colors.accent }]}
                      onPress={handleCreateManualBackup}
                      disabled={creatingBackup}
                    >
                      {creatingBackup ? (
                        <ActivityIndicator size="small" color={colors.accentInk} />
                      ) : (
                        <Text style={[styles.backupBtnText, { color: colors.accentInk }]}>Create Backup</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Backups List */}
                <View style={[styles.card, { backgroundColor: colors.soft, borderColor: colors.line }]}>
                  <Text style={[styles.cardTitle, { color: colors.ink, marginBottom: 12 }]}>
                    Snapshots ({backups.length}/5)
                  </Text>

                  {backups.length === 0 ? (
                    <Text style={[styles.emptyListText, { color: colors.muted }]}>No backups recorded yet.</Text>
                  ) : (
                    backups.map(bkp => (
                      <View
                        key={bkp.id}
                        style={[styles.backupRow, { backgroundColor: colors.panel, borderColor: colors.line }]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.backupLabel, { color: colors.ink }]}>
                            {bkp.label || bkp.id}
                          </Text>
                          <Text style={[styles.backupDate, { color: colors.muted }]}>
                            {new Date(bkp.createdAt).toLocaleString()} · {(bkp.sizeBytes / 1024).toFixed(1)} KB
                          </Text>
                        </View>

                        <View style={styles.backupActions}>
                          <TouchableOpacity
                            style={[styles.actionPill, { backgroundColor: colors.soft, borderColor: colors.line }]}
                            onPress={() => handleShareBackup(bkp)}
                          >
                            <Share2 size={13} color={colors.ink} />
                            <Text style={[styles.actionPillText, { color: colors.ink }]}>Share</Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[styles.actionPill, { backgroundColor: 'rgba(16, 185, 129, 0.15)', borderColor: '#10B981' }]}
                            onPress={() => handleRestoreBackup(bkp)}
                          >
                            <RotateCcw size={13} color="#10B981" />
                            <Text style={[styles.actionPillText, { color: '#10B981' }]}>Restore</Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[styles.miniIconBtn, { backgroundColor: 'rgba(239, 68, 68, 0.12)' }]}
                            onPress={() => handleDeleteBackup(bkp.id)}
                          >
                            <Trash2 size={13} color="#EF4444" />
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))
                  )}
                </View>
              </View>
            )}

            {/* TAB 3: ACTIVITY LOGS */}
            {activeTab === 'logs' && (
              <View style={[styles.card, { backgroundColor: colors.soft, borderColor: colors.line }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                  <Text style={[styles.cardTitle, { color: colors.ink }]}>
                    Activity Logs ({filteredLogs.length}/{logs.length})
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {logs.length > 0 && (
                      <TouchableOpacity
                        onPress={handleClearLogs}
                        style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.2)' }}
                      >
                        <Text style={{ fontSize: 11, color: '#EF4444', fontWeight: '600' }}>Clear</Text>
                      </TouchableOpacity>
                    )}
                    {logUserFilter !== 'all' && (
                      <TouchableOpacity
                        onPress={() => setLogUserFilter('all')}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.panel, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: colors.line }}
                      >
                        <Text style={{ fontSize: 11, color: colors.accent, fontWeight: '600' }}>@{logUserFilter} ✕</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {/* Filter and search bar */}
                <View style={{ marginBottom: 12, gap: 8 }}>
                  <View style={[styles.searchBox, { backgroundColor: colors.panel, borderColor: colors.line }]}>
                    <Search size={14} color={colors.muted} />
                    <TextInput
                      style={[styles.searchInput, { color: colors.ink }]}
                      placeholder="Search user or action..."
                      placeholderTextColor={colors.muted}
                      value={logSearchQuery}
                      onChangeText={setLogSearchQuery}
                      autoCapitalize="none"
                    />
                    {logSearchQuery.length > 0 && (
                      <TouchableOpacity onPress={() => setLogSearchQuery('')}>
                        <X size={14} color={colors.muted} />
                      </TouchableOpacity>
                    )}
                  </View>

                  {/* Category Chips */}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                    {['all', 'lists', 'documents', 'bookmarks', 'auth', 'system'].map(cat => (
                      <TouchableOpacity
                        key={cat}
                        style={[
                          styles.smallChip,
                          logCategoryFilter === cat && [styles.smallChipActive, { backgroundColor: colors.panel, borderColor: colors.line }]
                        ]}
                        onPress={() => setLogCategoryFilter(cat)}
                      >
                        <Text style={[styles.smallChipText, { color: logCategoryFilter === cat ? colors.accent : colors.muted, textTransform: 'capitalize' }]}>
                          {cat}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>

                  {/* User Chips if actors exist */}
                  {logActors.length > 0 && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingTop: 2 }}>
                      <TouchableOpacity
                        style={[
                          styles.smallChip,
                          logUserFilter === 'all' && [styles.smallChipActive, { backgroundColor: colors.panel, borderColor: colors.line }]
                        ]}
                        onPress={() => setLogUserFilter('all')}
                      >
                        <Text style={[styles.smallChipText, { color: logUserFilter === 'all' ? colors.accent : colors.muted }]}>
                          All users
                        </Text>
                      </TouchableOpacity>
                      {logActors.map(user => (
                        <TouchableOpacity
                          key={user}
                          style={[
                            styles.smallChip,
                            logUserFilter === user && [styles.smallChipActive, { backgroundColor: colors.accent, borderColor: colors.accent }]
                          ]}
                          onPress={() => setLogUserFilter(logUserFilter === user ? 'all' : user)}
                        >
                          <Text style={[styles.smallChipText, { color: logUserFilter === user ? colors.accentInk : colors.ink, fontWeight: '600' }]}>
                            @{user}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  )}
                </View>

                {filteredLogs.length === 0 ? (
                  <Text style={[styles.emptyListText, { color: colors.muted }]}>
                    {logs.length === 0 ? 'No activity recorded.' : 'No logs match current filters.'}
                  </Text>
                ) : (
                  filteredLogs.map((item, index) => {
                    const actorName = item.actorUsername || item.username || 'system';
                    const canUndo = Boolean(item.canUndo ?? item.undoable);
                    return (
                      <View
                        key={item.id || item._id || index}
                        style={[styles.logRow, { backgroundColor: colors.panel, borderColor: colors.line }]}
                      >
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <Text style={[styles.logAction, { color: colors.ink }]}>{item.action || item.type}</Text>
                            {item.category ? (
                              <View style={{ backgroundColor: colors.soft, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                                <Text style={{ fontSize: 10, color: colors.muted, textTransform: 'uppercase' }}>{item.category}</Text>
                              </View>
                            ) : null}
                          </View>
                          <TouchableOpacity
                            onPress={() => setLogUserFilter(actorName)}
                            activeOpacity={0.7}
                          >
                            <Text style={[styles.logMeta, { color: colors.muted }]}>
                              by <Text style={{ color: colors.accent, fontWeight: '600' }}>@{actorName}</Text> · {formatRelativeTime(item.timestamp || item.createdAt)}
                            </Text>
                          </TouchableOpacity>
                          {item.details ? (
                            <Text style={[styles.logDetails, { color: colors.muted }]} numberOfLines={2}>
                              {typeof item.details === 'string' ? item.details : JSON.stringify(item.details)}
                            </Text>
                          ) : null}
                        </View>

                        {canUndo && (
                          <TouchableOpacity
                            style={[styles.undoBtn, { backgroundColor: colors.soft, borderColor: colors.line }]}
                            onPress={() => handleUndoLog(item)}
                          >
                            <RotateCcw size={13} color={colors.accent} />
                            <Text style={[styles.undoText, { color: colors.accent }]}>Undo</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    );
                  })
                )}
              </View>
            )}

            {/* TAB 4: RESET QUERIES */}
            {activeTab === 'resets' && (
              <View style={{ gap: 12 }}>
                {/* Header card with title, counters, and refresh button */}
                <View style={[styles.card, { backgroundColor: colors.soft, borderColor: colors.line }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardTitle, { color: colors.ink }]}>Password & PIN Reset Queries</Text>
                      <Text style={[styles.cardDesc, { color: colors.muted, marginTop: 2 }]}>
                        {pendingQueriesCount} pending review · {resetRequests.length} total queries
                      </Text>
                    </View>

                    <TouchableOpacity
                      onPress={handleManualRefreshQueries}
                      disabled={refreshingQueries}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        backgroundColor: colors.panel,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: colors.line
                      }}
                    >
                      {refreshingQueries ? (
                        <ActivityIndicator size={12} color={colors.accent} />
                      ) : (
                        <RefreshCw size={12} color={colors.ink} />
                      )}
                      <Text style={{ fontSize: 11.5, fontWeight: '600', color: colors.ink }}>
                        {refreshingQueries ? 'Updating…' : 'Refresh'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Filter Chips matching Web UI */}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14 }}>
                    <TouchableOpacity
                      style={[
                        styles.smallChip,
                        queryFilter === 'pending' && [styles.smallChipActive, { backgroundColor: colors.panel, borderColor: colors.accent }]
                      ]}
                      onPress={() => setQueryFilter('pending')}
                    >
                      <Text style={[styles.smallChipText, { color: queryFilter === 'pending' ? colors.accent : colors.muted, fontWeight: queryFilter === 'pending' ? '700' : '500' }]}>
                        Pending ({pendingQueriesCount})
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.smallChip,
                        queryFilter === 'all' && [styles.smallChipActive, { backgroundColor: colors.panel, borderColor: colors.accent }]
                      ]}
                      onPress={() => setQueryFilter('all')}
                    >
                      <Text style={[styles.smallChipText, { color: queryFilter === 'all' ? colors.ink : colors.muted, fontWeight: queryFilter === 'all' ? '700' : '500' }]}>
                        All ({resetRequests.length})
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.smallChip,
                        queryFilter === 'accepted' && [styles.smallChipActive, { backgroundColor: colors.panel, borderColor: colors.accent }]
                      ]}
                      onPress={() => setQueryFilter('accepted')}
                    >
                      <Text style={[styles.smallChipText, { color: queryFilter === 'accepted' ? '#10B981' : colors.muted, fontWeight: queryFilter === 'accepted' ? '700' : '500' }]}>
                        Accepted ({resetRequests.filter(r => r.status === 'accepted').length})
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.smallChip,
                        queryFilter === 'declined' && [styles.smallChipActive, { backgroundColor: colors.panel, borderColor: colors.accent }]
                      ]}
                      onPress={() => setQueryFilter('declined')}
                    >
                      <Text style={[styles.smallChipText, { color: queryFilter === 'declined' ? '#EF4444' : colors.muted, fontWeight: queryFilter === 'declined' ? '700' : '500' }]}>
                        Declined ({resetRequests.filter(r => r.status === 'declined').length})
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Query Cards or Empty State */}
                {filteredRequests.length === 0 ? (
                  <View style={[styles.card, { backgroundColor: colors.soft, borderColor: colors.line, alignItems: 'center', paddingVertical: 32 }]}>
                    <Text style={{ fontSize: 32, marginBottom: 8 }}>
                      {queryFilter === 'pending' ? '🎉' : '📋'}
                    </Text>
                    <Text style={{ fontSize: 15, fontWeight: '700', color: colors.ink }}>
                      {queryFilter === 'pending' ? 'No pending reset queries' : 'No queries match this filter'}
                    </Text>
                    <Text style={{ fontSize: 12.5, color: colors.muted, marginTop: 4, textAlign: 'center' }}>
                      {queryFilter === 'pending'
                        ? 'All reset requests have been reviewed.'
                        : 'Queries will appear here when users submit reset requests.'}
                    </Text>
                  </View>
                ) : (
                  filteredRequests.map(req => {
                    const isPending = req.status === 'pending';
                    const isAccepted = req.status === 'accepted';
                    const isDeclined = req.status === 'declined';
                    const isPin = req.type === 'pin';

                    return (
                      <View
                        key={req._id}
                        style={[
                          styles.card,
                          {
                            backgroundColor: colors.panel,
                            borderColor: isPending ? colors.accent : colors.line,
                            borderWidth: 1,
                            gap: 10
                          }
                        ]}
                      >
                        {/* Top user header row */}
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                            <View
                              style={{
                                width: 34,
                                height: 34,
                                borderRadius: 10,
                                backgroundColor: isPin ? 'rgba(234, 179, 8, 0.15)' : 'rgba(59, 130, 246, 0.15)',
                                alignItems: 'center',
                                justifyContent: 'center'
                              }}
                            >
                              <KeyRound size={16} color={isPin ? '#EAB308' : '#3B82F6'} />
                            </View>

                            <View style={{ flex: 1 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.ink }}>
                                  {req.name || req.identifier}
                                </Text>
                                {req.username && (
                                  <Text style={{ fontSize: 12, color: colors.muted }}>
                                    @{req.username}
                                  </Text>
                                )}
                                <View
                                  style={{
                                    backgroundColor: isPin ? 'rgba(234, 179, 8, 0.15)' : 'rgba(59, 130, 246, 0.15)',
                                    paddingHorizontal: 6,
                                    paddingVertical: 2,
                                    borderRadius: 6
                                  }}
                                >
                                  <Text style={{ fontSize: 10, fontWeight: '700', color: isPin ? '#EAB308' : '#3B82F6' }}>
                                    {isPin ? '4-Digit PIN' : 'Password'}
                                  </Text>
                                </View>
                              </View>

                              <Text style={{ fontSize: 11, color: colors.muted, marginTop: 2 }}>
                                Requested {formatRelativeTime(req.createdAt)}
                              </Text>
                            </View>
                          </View>

                          {/* Status Badge & Delete Icon */}
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            {isPending && (
                              <View style={{ backgroundColor: 'rgba(234, 179, 8, 0.15)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12 }}>
                                <Text style={{ color: '#EAB308', fontSize: 11, fontWeight: '700' }}>● Pending</Text>
                              </View>
                            )}
                            {isAccepted && (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(16, 185, 129, 0.15)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12 }}>
                                <Check size={11} color="#10B981" />
                                <Text style={{ color: '#10B981', fontSize: 11, fontWeight: '700' }}>Accepted</Text>
                              </View>
                            )}
                            {isDeclined && (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(239, 68, 68, 0.15)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12 }}>
                                <X size={11} color="#EF4444" />
                                <Text style={{ color: '#EF4444', fontSize: 11, fontWeight: '700' }}>Declined</Text>
                              </View>
                            )}

                            <TouchableOpacity
                              onPress={() => handleDeleteReset(req)}
                              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                              style={{ padding: 4 }}
                            >
                              <Trash2 size={13} color={colors.muted} />
                            </TouchableOpacity>
                          </View>
                        </View>

                        {/* Email & note box */}
                        <View style={{ backgroundColor: colors.soft, padding: 9, borderRadius: 10, gap: 4 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={{ fontSize: 11.5, color: colors.muted, fontWeight: '600' }}>Email:</Text>
                            <Text style={{ fontSize: 12, color: colors.accent, fontWeight: '600' }}>
                              {req.email || 'N/A'}
                            </Text>
                          </View>
                          {req.note ? (
                            <Text style={{ fontSize: 11.5, color: colors.ink, fontStyle: 'italic' }}>
                              "{req.note}"
                            </Text>
                          ) : null}
                        </View>

                        {/* Resolution details for Accepted */}
                        {isAccepted && (
                          <View
                            style={{
                              backgroundColor: 'rgba(16, 185, 129, 0.08)',
                              borderColor: 'rgba(16, 185, 129, 0.25)',
                              borderWidth: 1,
                              borderRadius: 10,
                              padding: 9,
                              gap: 6
                            }}
                          >
                            <Text style={{ fontSize: 12, color: colors.ink }}>
                              Reset completed by <Text style={{ fontWeight: '700' }}>@{req.resolvedBy || 'admin'}</Text>
                              {req.resolvedAt ? ` on ${new Date(req.resolvedAt).toLocaleDateString()}` : ''}
                            </Text>

                            {req.newCredGenerated ? (
                              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 }}>
                                <Text style={{ fontSize: 12, color: colors.ink }}>
                                  New {isPin ? 'PIN' : 'Password'}: <Text style={{ fontWeight: '700', fontFamily: 'monospace' }}>{req.newCredGenerated}</Text>
                                </Text>

                                <TouchableOpacity
                                  onPress={async () => {
                                    try {
                                      await Clipboard.setStringAsync(req.newCredGenerated);
                                      showToast('Credentials copied to clipboard!');
                                      try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); } catch {}
                                    } catch {}
                                  }}
                                  style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 4,
                                    backgroundColor: colors.panel,
                                    paddingHorizontal: 8,
                                    paddingVertical: 4,
                                    borderRadius: 6,
                                    borderWidth: 1,
                                    borderColor: colors.line
                                  }}
                                >
                                  <Copy size={12} color={colors.accent} />
                                  <Text style={{ fontSize: 11, fontWeight: '700', color: colors.accent }}>Copy</Text>
                                </TouchableOpacity>
                              </View>
                            ) : null}
                          </View>
                        )}

                        {/* Resolution details for Declined */}
                        {isDeclined && (
                          <View
                            style={{
                              backgroundColor: 'rgba(239, 68, 68, 0.08)',
                              borderColor: 'rgba(239, 68, 68, 0.25)',
                              borderWidth: 1,
                              borderRadius: 10,
                              padding: 9
                            }}
                          >
                            <Text style={{ fontSize: 12, color: colors.ink }}>
                              Declined by <Text style={{ fontWeight: '700' }}>@{req.resolvedBy || 'admin'}</Text>
                              {req.adminNote ? ` · Reason: "${req.adminNote}"` : ''}
                            </Text>
                          </View>
                        )}

                        {/* Action buttons ONLY for Pending requests */}
                        {isPending && (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 4 }}>
                            <TouchableOpacity
                              style={[
                                styles.actionPill,
                                {
                                  flex: 1,
                                  backgroundColor: 'rgba(16, 185, 129, 0.15)',
                                  borderColor: '#10B981',
                                  justifyContent: 'center',
                                  paddingVertical: 8
                                }
                              ]}
                              onPress={() => handleAcceptReset(req)}
                            >
                              <Check size={14} color="#10B981" />
                              <Text style={[styles.actionPillText, { color: '#10B981', fontSize: 12 }]}>
                                Accept & Reset
                              </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={[
                                styles.actionPill,
                                {
                                  flex: 1,
                                  backgroundColor: 'rgba(239, 68, 68, 0.15)',
                                  borderColor: '#EF4444',
                                  justifyContent: 'center',
                                  paddingVertical: 8
                                }
                              ]}
                              onPress={() => handleDeclineReset(req)}
                            >
                              <X size={14} color="#EF4444" />
                              <Text style={[styles.actionPillText, { color: '#EF4444', fontSize: 12 }]}>
                                Decline
                              </Text>
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    );
                  })
                )}
              </View>
            )}
          </ScrollView>
        </View>
      </View>

      {/* Sub-Modal: Edit User */}
      {Boolean(editingUser) && (
        <Modal visible={true} transparent={true} animationType="fade">
          <View
            style={[
              styles.subModalOverlay,
              Platform.OS === 'android' && isKeyboardVisible && keyboardHeight > 0 && {
                justifyContent: 'flex-end',
                paddingBottom: keyboardHeight + 16,
              }
            ]}
          >
            <View style={[styles.subModalCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
              <Text style={[styles.subModalTitle, { color: colors.ink }]}>Edit Team Member</Text>

              <View style={styles.formField}>
                <Text style={[styles.fieldLabel, { color: colors.muted }]}>FULL NAME</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.soft, borderColor: colors.line, color: colors.ink }]}
                  value={editName}
                  onChangeText={setEditName}
                />
              </View>

              <View style={styles.formField}>
                <Text style={[styles.fieldLabel, { color: colors.muted }]}>USERNAME</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.soft, borderColor: colors.line, color: colors.ink }]}
                  value={editUsername}
                  onChangeText={setEditUsername}
                  autoCapitalize="none"
                />
              </View>

              <View style={styles.formField}>
                <Text style={[styles.fieldLabel, { color: colors.muted }]}>RECOVERY EMAIL</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.soft, borderColor: colors.line, color: colors.ink }]}
                  value={editEmail}
                  onChangeText={setEditEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>

              <View style={styles.subModalFooter}>
                <TouchableOpacity
                  style={[styles.cancelBtn, { borderColor: colors.line }]}
                  onPress={() => setEditingUser(null)}
                >
                  <Text style={[styles.cancelText, { color: colors.muted }]}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.submitBtn, { backgroundColor: colors.accent }]}
                  onPress={handleSaveEditUser}
                  disabled={savingEdit}
                >
                  {savingEdit ? (
                    <ActivityIndicator size="small" color={colors.accentInk} />
                  ) : (
                    <Text style={[styles.submitText, { color: colors.accentInk }]}>Save Changes</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* Sub-Modal: Reset Password */}
      {Boolean(resettingUser) && (
        <Modal visible={true} transparent={true} animationType="fade">
          <View
            style={[
              styles.subModalOverlay,
              Platform.OS === 'android' && isKeyboardVisible && keyboardHeight > 0 && {
                justifyContent: 'flex-end',
                paddingBottom: keyboardHeight + 16,
              }
            ]}
          >
            <View style={[styles.subModalCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
              <Text style={[styles.subModalTitle, { color: colors.ink }]}>
                Reset Password for @{resettingUser.u}
              </Text>
              <Text style={[styles.cardDesc, { color: colors.muted, marginBottom: 12 }]}>
                Setting a new password will instantly terminate all active sessions for this user.
              </Text>

              <View style={styles.formField}>
                <Text style={[styles.fieldLabel, { color: colors.muted }]}>NEW PASSWORD</Text>
                <View style={[styles.pwInputWrap, { backgroundColor: colors.soft, borderColor: colors.line }]}>
                  <TextInput
                    style={[styles.pwInput, { color: colors.ink }]}
                    value={resetNewPw}
                    onChangeText={setResetNewPw}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity
                    style={styles.pwIconBtn}
                    onPress={() => setResetNewPw(generateRandomPassword())}
                  >
                    <RefreshCw size={15} color={colors.muted} />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.subModalFooter}>
                <TouchableOpacity
                  style={[styles.cancelBtn, { borderColor: colors.line }]}
                  onPress={() => setResettingUser(null)}
                >
                  <Text style={[styles.cancelText, { color: colors.muted }]}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.submitBtn, { backgroundColor: colors.accent }]}
                  onPress={handleSaveResetPassword}
                  disabled={savingReset}
                >
                  {savingReset ? (
                    <ActivityIndicator size="small" color={colors.accentInk} />
                  ) : (
                    <Text style={[styles.submitText, { color: colors.accentInk }]}>Update Password</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end'
  },
  sheet: {
    maxHeight: '92%',
    height: '92%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    overflow: 'hidden'
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center'
  },
  title: {
    fontSize: 16,
    fontWeight: '700'
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  refreshBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center'
  },
  closeBtn: {
    padding: 6
  },
  tabsBar: {
    borderBottomWidth: 1
  },
  tabsScroll: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent'
  },
  tabBtnActive: {
    borderWidth: 1
  },
  tabBtnText: {
    fontSize: 13,
    fontWeight: '600'
  },
  scrollBody: {
    padding: 16,
    gap: 14,
    paddingBottom: 40
  },
  tabSection: {
    gap: 14
  },
  card: {
    padding: 16,
    borderRadius: 18,
    borderWidth: 1
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700'
  },
  cardDesc: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: 3
  },
  formRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10
  },
  fieldFlex: {
    flex: 1
  },
  formField: {
    marginBottom: 10
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 6
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5
  },
  pwInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12
  },
  pwInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 9
  },
  pwIconBtn: {
    padding: 6
  },
  createBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 4
  },
  createBtnText: {
    fontSize: 14,
    fontWeight: '700'
  },
  teamHeader: {
    marginBottom: 12
  },
  teamSub: {
    fontSize: 12,
    marginTop: 2
  },
  filterRow: {
    gap: 10,
    marginBottom: 12
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 6
  },
  smallChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10
  },
  smallChipActive: {
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 1
  },
  smallChipText: {
    fontSize: 11.5,
    fontWeight: '600'
  },
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    padding: 0
  },
  usersList: {
    gap: 10
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    gap: 10
  },
  userRowLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  userMetaWrap: {
    flex: 1
  },
  userNameBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap'
  },
  userName: {
    fontSize: 13.5,
    fontWeight: '700'
  },
  youBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6
  },
  youBadgeText: {
    fontSize: 10,
    fontWeight: '700'
  },
  statusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '700'
  },
  userSub: {
    fontSize: 11,
    marginTop: 2
  },
  userRowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  crmPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1
  },
  crmPillText: {
    fontSize: 11,
    fontWeight: '700'
  },
  miniIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center'
  },
  emptyListText: {
    textAlign: 'center',
    padding: 16,
    fontSize: 13
  },
  backupInputRow: {
    flexDirection: 'row',
    gap: 8
  },
  backupInput: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13
  },
  backupBtn: {
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center'
  },
  backupBtnText: {
    fontSize: 12.5,
    fontWeight: '700'
  },
  backupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
    gap: 10
  },
  backupLabel: {
    fontSize: 13.5,
    fontWeight: '600'
  },
  backupDate: {
    fontSize: 11,
    marginTop: 2
  },
  backupActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1
  },
  actionPillText: {
    fontSize: 11,
    fontWeight: '700'
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 8,
    gap: 8
  },
  logAction: {
    fontSize: 13,
    fontWeight: '600'
  },
  logMeta: {
    fontSize: 11,
    marginTop: 1
  },
  logDetails: {
    fontSize: 11,
    marginTop: 2
  },
  undoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1
  },
  undoText: {
    fontSize: 11,
    fontWeight: '700'
  },
  resetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
    gap: 10
  },
  resetUser: {
    fontSize: 13.5,
    fontWeight: '700'
  },
  resetMeta: {
    fontSize: 11,
    marginTop: 2
  },
  resetNote: {
    fontSize: 11,
    fontStyle: 'italic',
    marginTop: 2
  },
  resetActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  subModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20
  },
  subModalCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6
  },
  subModalTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 14
  },
  subModalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 14
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1
  },
  cancelText: {
    fontSize: 13,
    fontWeight: '600'
  },
  submitBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
    minWidth: 100,
    alignItems: 'center',
    justifyContent: 'center'
  },
  submitText: {
    fontSize: 13,
    fontWeight: '700'
  }
});
