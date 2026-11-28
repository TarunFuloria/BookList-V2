import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckSquare, FileText, BookOpen, Bookmark, Users, Settings } from 'lucide-react-native';
import { useApp } from '../context/AppContext';

export const BottomNav = () => {
  const { colors, activeTab, switchTab, isTabSwitching, switchingToTab, session } = useApp();
  const insets = useSafeAreaInsets();

  const handleTabPress = (tabKey) => {
    switchTab(tabKey);
  };

  const tabs = [
    { key: 'lists', label: 'Lists', icon: CheckSquare },
    { key: 'notes', label: 'Notes', icon: FileText },
    { key: 'journal', label: 'Journal', icon: BookOpen },
    { key: 'bookmarks', label: 'Bookmarks', icon: Bookmark },
    ...(session?.crm || session?.role === 'admin'
      ? [{ key: 'crm', label: 'CRM', icon: Users }]
      : []),
    { key: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.panel,
          borderTopColor: colors.line,
          paddingBottom: Math.max(insets.bottom, Platform.OS === 'ios' ? 14 : 8),
        },
      ]}
    >
      {tabs.map((tab) => {
        const isSelected = activeTab === tab.key || (isTabSwitching && switchingToTab === tab.key);
        const IconComponent = tab.icon;
        return (
          <TouchableOpacity
            key={tab.key}
            style={styles.tabItem}
            onPress={() => handleTabPress(tab.key)}
            activeOpacity={0.65}
          >
            <View
              style={[
                styles.iconWrap,
                isSelected && { backgroundColor: colors.soft },
              ]}
            >
              <IconComponent
                size={22}
                color={isSelected ? colors.accent : colors.muted}
                strokeWidth={isSelected ? 2.4 : 1.9}
              />
            </View>
            <Text
              style={[
                styles.tabLabel,
                { color: isSelected ? colors.ink : colors.muted },
                isSelected && { fontWeight: '700' },
              ]}
              numberOfLines={1}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 7,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    paddingVertical: 2,
  },
  iconWrap: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontSize: 10.5,
    fontWeight: '500',
    marginTop: 2,
  },
});
