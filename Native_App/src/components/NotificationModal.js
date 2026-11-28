import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { Bell, X, CheckCheck, Trash2, Users, FileText, CheckSquare, Sparkles } from 'lucide-react-native';

function formatTimeAgo(dateString) {
  if (!dateString) return '';
  const now = Date.now();
  const past = new Date(dateString).getTime();
  const diffSec = Math.floor((now - past) / 1000);

  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(dateString).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const NotificationModal = () => {
  const {
    colors,
    notifications,
    unreadCount,
    notifModalVisible,
    setNotifModalVisible,
    markNotificationRead,
    markAllNotificationsRead,
    clearAllNotifications
  } = useApp();

  if (!notifModalVisible) return null;

  const renderIcon = (type, title = '') => {
    if (title.includes('Joined') || type === 'list_update' && title.includes('Collaborator')) {
      return <Users size={18} color={colors.accent} />;
    }
    if (type === 'note_update' || title.includes('Document') || title.includes('Note')) {
      return <FileText size={18} color="#3b82f6" />;
    }
    if (type === 'task_update' || type === 'list_update') {
      return <CheckSquare size={18} color="#10b981" />;
    }
    return <Sparkles size={18} color={colors.accent} />;
  };

  return (
    <Modal
      visible={notifModalVisible}
      animationType="slide"
      transparent={true}
      onRequestClose={() => setNotifModalVisible(false)}
    >
      <View style={styles.overlay}>
        <SafeAreaView style={[styles.sheet, { backgroundColor: colors.panel, borderColor: colors.line }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.line }]}>
            <View style={styles.headerLeft}>
              <View style={[styles.iconCircle, { backgroundColor: colors.soft }]}>
                <Bell size={18} color={colors.accent} />
              </View>
              <Text style={[styles.title, { color: colors.ink }]}>Notifications</Text>
              {unreadCount > 0 && (
                <View style={[styles.countPill, { backgroundColor: colors.accent }]}>
                  <Text style={[styles.countText, { color: colors.accentInk }]}>{unreadCount} new</Text>
                </View>
              )}
            </View>

            <View style={styles.headerActions}>
              {notifications.length > 0 && unreadCount > 0 && (
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: colors.soft }]}
                  onPress={markAllNotificationsRead}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  title="Mark all read"
                >
                  <CheckCheck size={16} color={colors.ink} />
                </TouchableOpacity>
              )}

              {notifications.length > 0 && (
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: colors.soft }]}
                  onPress={clearAllNotifications}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  title="Clear all"
                >
                  <Trash2 size={16} color={colors.danger} />
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[styles.closeBtn, { backgroundColor: colors.soft }]}
                onPress={() => setNotifModalVisible(false)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <X size={18} color={colors.ink} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Body */}
          {notifications.length === 0 ? (
            <View style={styles.emptyContainer}>
              <View style={[styles.emptyIconCircle, { backgroundColor: colors.soft }]}>
                <Bell size={32} color={colors.muted} />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.ink }]}>All caught up!</Text>
              <Text style={[styles.emptySubtitle, { color: colors.muted }]}>
                You will be notified when collaborators make changes or join any shared list or document.
              </Text>
            </View>
          ) : (
            <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
              {notifications.map((n) => {
                const isUnread = !n.read;
                return (
                  <TouchableOpacity
                    key={n._id}
                    style={[
                      styles.item,
                      {
                        backgroundColor: isUnread ? colors.soft : 'transparent',
                        borderColor: colors.line
                      }
                    ]}
                    activeOpacity={0.7}
                    onPress={() => {
                      if (isUnread) markNotificationRead(n._id);
                    }}
                  >
                    <View style={[styles.itemIconCircle, { backgroundColor: colors.panel }]}>
                      {renderIcon(n.type, n.title)}
                    </View>

                    <View style={styles.itemContent}>
                      <View style={styles.itemHeader}>
                        <Text style={[styles.itemTitle, { color: colors.ink, fontWeight: isUnread ? '700' : '600' }]}>
                          {n.title}
                        </Text>
                        <Text style={[styles.itemTime, { color: colors.muted }]}>
                          {formatTimeAgo(n.createdAt)}
                        </Text>
                      </View>

                      <Text style={[styles.itemBody, { color: isUnread ? colors.ink : colors.muted }]}>
                        {n.body}
                      </Text>
                    </View>

                    {isUnread && (
                      <View style={[styles.unreadDot, { backgroundColor: colors.accent }]} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </SafeAreaView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    maxHeight: '80%',
    minHeight: '40%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  countPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  countText: {
    fontSize: 11,
    fontWeight: '700',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
    paddingHorizontal: 36,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  itemIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemContent: {
    flex: 1,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  itemTitle: {
    fontSize: 14,
    flex: 1,
    marginRight: 8,
  },
  itemTime: {
    fontSize: 11,
    fontWeight: '500',
  },
  itemBody: {
    fontSize: 13,
    lineHeight: 18,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 6,
  },
});
