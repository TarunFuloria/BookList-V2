import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Alert
} from 'react-native';
import { Haptics } from '../utils/haptics';
import {
  X,
  Laptop,
  Smartphone,
  Globe,
  RefreshCw,
  LogOut,
  Shield,
  CheckCircle2
} from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { authAPI, getClientPublicIp } from '../services/api';

function formatTimeAgo(dateString) {
  if (!dateString) return 'Recently';
  const diffSec = Math.floor((Date.now() - new Date(dateString).getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

export const ActiveSessionsModal = ({ visible, onClose }) => {
  const { colors, showToast } = useApp();

  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [terminatingId, setTerminatingId] = useState(null);
  const [detectedPublicIp, setDetectedPublicIp] = useState(null);

  const loadSessions = async () => {
    setLoading(true);
    try {
      const [res, publicIp] = await Promise.all([
        authAPI.getSessions(),
        getClientPublicIp().catch(() => null)
      ]);
      if (publicIp) setDetectedPublicIp(publicIp);
      setSessions(res?.sessions || []);
    } catch {
      showToast('Could not load active sessions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) {
      loadSessions();
    }
  }, [visible]);

  const handleTerminateSession = (sessionId) => {
    Alert.alert(
      'Log Out Device',
      'Are you sure you want to log out this session?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log Out',
          style: 'destructive',
          onPress: async () => {
            setTerminatingId(sessionId);
            try {
              try {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              } catch {}
              await authAPI.terminateSession(sessionId);
              setSessions(prev => prev.filter(s => s.sessionId !== sessionId));
              showToast('Device session logged out successfully.');
            } catch (err) {
              showToast(err.message || 'Could not log out session.');
            } finally {
              setTerminatingId(null);
            }
          }
        }
      ]
    );
  };

  const handleTerminateOthers = () => {
    Alert.alert(
      'Log Out Other Devices',
      'This will immediately log out all other active devices and sessions except this one. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log Out Others',
          style: 'destructive',
          onPress: async () => {
            setTerminatingId('all');
            try {
              try {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              } catch {}
              const res = await authAPI.terminateOtherSessions();
              setSessions(prev => prev.filter(s => s.isCurrent));
              showToast(res?.message || 'All other devices have been logged out.');
            } catch (err) {
              showToast(err.message || 'Could not log out other sessions.');
            } finally {
              setTerminatingId(null);
            }
          }
        }
      ]
    );
  };

  const formatIp = (s) => {
    const raw = s.ip ? String(s.ip).replace(/^::ffff:/, '').trim() : '';
    const isLoop = !raw || raw === '127.0.0.1' || raw === '::1' || raw.startsWith('127.');
    if (isLoop) {
      if (s.isCurrent) return detectedPublicIp || 'Current device';
      return 'Local network';
    }
    return raw;
  };

  const getDeviceIcon = (s) => {
    const ua = (s.ua || '').toLowerCase();
    if (ua.includes('mobile') || ua.includes('android') || ua.includes('iphone') || ua.includes('ipad')) {
      return Smartphone;
    }
    if (ua.includes('windows') || ua.includes('mac') || ua.includes('linux')) {
      return Laptop;
    }
    return Globe;
  };

  if (!visible) return null;

  const otherSessionsCount = sessions.filter(s => !s.isCurrent).length;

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
              <View style={[styles.iconCircle, { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]}>
                <Laptop size={18} color="#10B981" />
              </View>
              <View>
                <Text style={[styles.title, { color: colors.ink }]}>Active Devices & Sessions</Text>
                <Text style={[styles.subtitle, { color: colors.muted }]}>
                  {sessions.length} active session{sessions.length === 1 ? '' : 's'}
                </Text>
              </View>
            </View>

            <View style={styles.headerRight}>
              <TouchableOpacity
                style={[styles.refreshBtn, { backgroundColor: colors.soft }]}
                onPress={loadSessions}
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
                <X size={18} color={colors.muted} />
              </TouchableOpacity>
            </View>
          </View>

          {/* List of Sessions */}
          <ScrollView contentContainerStyle={styles.scrollBody}>
            {loading && sessions.length === 0 ? (
              <View style={styles.centerLoading}>
                <ActivityIndicator size="small" color={colors.accent} />
                <Text style={[styles.loadingText, { color: colors.muted }]}>Loading active sessions…</Text>
              </View>
            ) : sessions.length === 0 ? (
              <View style={styles.emptyWrap}>
                <Shield size={36} color={colors.muted} />
                <Text style={[styles.emptyText, { color: colors.muted }]}>No active sessions found.</Text>
              </View>
            ) : (
              sessions.map((s, index) => {
                const IconComp = getDeviceIcon(s);
                const isCurrent = Boolean(s.isCurrent);
                const isBusy = terminatingId === s.sessionId;

                return (
                  <View
                    key={s.sessionId || index}
                    style={[
                      styles.sessionCard,
                      {
                        backgroundColor: isCurrent ? `${colors.accent}12` : colors.soft,
                        borderColor: isCurrent ? colors.accent : colors.line
                      }
                    ]}
                  >
                    <View style={styles.sessionLeft}>
                      <View
                        style={[
                          styles.deviceIconCircle,
                          { backgroundColor: isCurrent ? `${colors.accent}25` : colors.panel }
                        ]}
                      >
                        <IconComp size={18} color={isCurrent ? colors.accent : colors.ink} />
                      </View>

                      <View style={styles.sessionInfo}>
                        <View style={styles.nameRow}>
                          <Text style={[styles.deviceName, { color: colors.ink }]} numberOfLines={1}>
                            {s.browser || 'Browser / App'} on {s.os || 'Device'}
                          </Text>
                          {isCurrent && (
                            <View style={[styles.currentBadge, { backgroundColor: '#10B981' }]}>
                              <Text style={styles.currentBadgeText}>This device</Text>
                            </View>
                          )}
                        </View>

                        <Text style={[styles.sessionMeta, { color: colors.muted }]}>
                          IP: {formatIp(s)} · Active {formatTimeAgo(s.lastActive || s.createdAt)}
                        </Text>
                      </View>
                    </View>

                    {!isCurrent && (
                      <TouchableOpacity
                        style={[styles.terminateBtn, { backgroundColor: 'rgba(239, 68, 68, 0.12)' }]}
                        onPress={() => handleTerminateSession(s.sessionId)}
                        disabled={isBusy}
                        activeOpacity={0.7}
                      >
                        {isBusy ? (
                          <ActivityIndicator size="small" color="#EF4444" />
                        ) : (
                          <LogOut size={14} color="#EF4444" />
                        )}
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })
            )}
          </ScrollView>

          {/* Footer with Terminate Others action */}
          {otherSessionsCount > 0 && (
            <View style={[styles.footer, { borderTopColor: colors.line }]}>
              <TouchableOpacity
                style={[styles.terminateAllBtn, { backgroundColor: 'rgba(239, 68, 68, 0.15)', borderColor: '#EF4444' }]}
                onPress={handleTerminateOthers}
                disabled={terminatingId === 'all'}
                activeOpacity={0.8}
              >
                {terminatingId === 'all' ? (
                  <ActivityIndicator size="small" color="#EF4444" />
                ) : (
                  <>
                    <LogOut size={16} color="#EF4444" />
                    <Text style={styles.terminateAllText}>
                      Log out all other devices ({otherSessionsCount})
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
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
    maxHeight: '82%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    overflow: 'hidden'
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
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
  scrollBody: {
    padding: 16,
    gap: 10
  },
  centerLoading: {
    padding: 40,
    alignItems: 'center',
    gap: 12
  },
  loadingText: {
    fontSize: 13
  },
  emptyWrap: {
    padding: 40,
    alignItems: 'center',
    gap: 12
  },
  emptyText: {
    fontSize: 14
  },
  sessionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12
  },
  sessionLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  deviceIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center'
  },
  sessionInfo: {
    flex: 1
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap'
  },
  deviceName: {
    fontSize: 14,
    fontWeight: '600'
  },
  currentBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10
  },
  currentBadgeText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '700'
  },
  sessionMeta: {
    fontSize: 11.5,
    marginTop: 3
  },
  terminateBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center'
  },
  footer: {
    padding: 16,
    borderTopWidth: 1
  },
  terminateAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1
  },
  terminateAllText: {
    color: '#EF4444',
    fontSize: 13,
    fontWeight: '700'
  }
});
