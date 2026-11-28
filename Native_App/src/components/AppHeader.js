import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useApp } from '../context/AppContext';
import { Bell } from 'lucide-react-native';
import { Avatar } from './Avatar';

export const AppHeader = ({ title, subtitle, rightAction }) => {
  const { colors, session, unreadCount, setActiveTab, setNotifModalVisible } = useApp();

  return (
    <View style={[styles.header, { backgroundColor: colors.panel, borderBottomColor: colors.line }]}>
      <View style={styles.left}>
        <Text style={[styles.brand, { color: colors.ink }]}>
          Deep<Text style={{ color: colors.accent }}>Work</Text>
        </Text>
        {title ? (
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
            {subtitle ? (
              <Text
                style={[styles.subtitle, { color: colors.muted }]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {subtitle}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>

      <View style={styles.right}>
        {rightAction}
        <TouchableOpacity
          style={[styles.iconButton, { backgroundColor: colors.soft, position: 'relative' }]}
          onPress={() => setNotifModalVisible(true)}
          activeOpacity={0.7}
        >
          <Bell size={18} color={unreadCount > 0 ? colors.accent : colors.muted} />
          {unreadCount > 0 && (
            <View style={[styles.badge, { backgroundColor: colors.danger, borderColor: colors.panel }]}>
              <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.avatarButton}
          onPress={() => setActiveTab('settings')}
          activeOpacity={0.7}
        >
          <Avatar
            photo={session?.photo}
            name={session?.name || 'User'}
            size={36}
            backgroundColor={colors.accent}
            textColor={colors.accentInk}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  left: {
    flex: 1,
    marginRight: 10,
    overflow: 'hidden',
  },
  brand: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  titleRow: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
    flexShrink: 0,
  },
  subtitle: {
    fontSize: 12,
    flex: 1,
    flexShrink: 1,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  avatarText: {
    fontSize: 15,
    fontWeight: '700',
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: '800',
  },
});
