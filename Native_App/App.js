import React from 'react';
import { View, StyleSheet, ActivityIndicator, Text, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AppProvider, useApp } from './src/context/AppContext';
import { useKeyboard } from './src/hooks/useKeyboard';
import { LoginScreen } from './src/screens/LoginScreen';
import { ListsScreen } from './src/screens/ListsScreen';
import { NotesScreen } from './src/screens/NotesScreen';
import { JournalScreen } from './src/screens/JournalScreen';
import { BookmarksScreen } from './src/screens/BookmarksScreen';
import { CrmScreen } from './src/screens/CrmScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { BottomNav } from './src/components/BottomNav';
import { Toast } from './src/components/Toast';
import { NotificationModal } from './src/components/NotificationModal';
import { FloatingAIBuddy } from './src/components/FloatingAIBuddy';

const TAB_NAMES = {
  lists: 'Lists',
  notes: 'Notes',
  journal: 'Journal',
  bookmarks: 'Bookmarks',
  crm: 'CRM',
  settings: 'Settings',
};

const AppShell = () => {
  const { session, authLoading, activeTab, colors, isTabSwitching, switchingToTab } = useApp();
  const { keyboardHeight, isKeyboardVisible } = useKeyboard();

  if (authLoading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: colors.bg }]}>
        <View style={[styles.splashIcon, { backgroundColor: colors.accent }]}>
          <Text style={[styles.splashIconText, { color: colors.accentInk }]}>D</Text>
        </View>
        <Text style={[styles.splashBrand, { color: colors.ink }]}>
          Deep<Text style={{ color: colors.accent }}>Work</Text>
        </Text>
        <ActivityIndicator size="small" color={colors.accent} style={{ marginTop: 24 }} />
      </View>
    );
  }

  if (!session) {
    return (
      <>
        <StatusBar style={colors.isDark ? 'light' : 'dark'} />
        <LoginScreen />
        <Toast />
      </>
    );
  }

  const renderActiveScreen = () => {
    switch (activeTab) {
      case 'lists':
        return <ListsScreen />;
      case 'notes':
        return <NotesScreen />;
      case 'journal':
        return <JournalScreen />;
      case 'bookmarks':
        return <BookmarksScreen />;
      case 'crm':
        return <CrmScreen />;
      case 'settings':
        return <SettingsScreen />;
      default:
        return <ListsScreen />;
    }
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg }]}
      edges={['top', 'left', 'right']}
    >
      <StatusBar style={colors.isDark ? 'light' : 'dark'} />
      {isTabSwitching && (
        <View style={styles.topTransitionBarWrap} pointerEvents="none">
          <View style={[styles.topTransitionLine, { backgroundColor: colors.accent }]} />
          <View style={[styles.tabSwitchBadge, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            <ActivityIndicator size="small" color={colors.accent} style={{ marginRight: 8 }} />
            <Text style={[styles.tabSwitchText, { color: colors.ink }]}>
              Opening {TAB_NAMES[switchingToTab] || switchingToTab || 'tab'}…
            </Text>
          </View>
        </View>
      )}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={[
            styles.screenContainer,
            Platform.OS === 'android' && isKeyboardVisible && keyboardHeight > 0 && {
              paddingBottom: keyboardHeight,
            },
          ]}
        >
          {renderActiveScreen()}
        </View>
      </KeyboardAvoidingView>
      {!isKeyboardVisible && <BottomNav />}
      <Toast />
      <NotificationModal />
      <FloatingAIBuddy />
    </SafeAreaView>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  screenContainer: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashIcon: {
    width: 64,
    height: 64,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  splashIconText: {
    fontSize: 32,
    fontWeight: '900',
  },
  splashBrand: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  topTransitionBarWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 9999,
    alignItems: 'center',
  },
  topTransitionLine: {
    height: 3,
    width: '100%',
  },
  tabSwitchBadge: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 5,
    elevation: 6,
  },
  tabSwitchText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
});
