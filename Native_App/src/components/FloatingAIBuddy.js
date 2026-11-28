import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  TextInput,
  Animated,
  PanResponder,
  useWindowDimensions,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
} from 'react-native';
import Svg, { Rect, Circle, Path } from 'react-native-svg';
import { X, Send, ChevronRight, Sparkles, MessageSquare, BellOff } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useApp } from '../context/AppContext';
import { useKeyboard } from '../hooks/useKeyboard';
import { chatAPI } from '../services/api';

// Minimalist Robot Mascot Avatar matching user design
export const MascotSvg = ({
  size = 36,
  color = '#111827',
  eyeColor = '#ffffff',
}) => (
  <View style={{ width: size, height: size * 0.88, alignItems: 'center', justifyContent: 'center' }}>
    <Svg viewBox="0 0 100 88" width={size} height={size * 0.88}>
      {/* Antenna Knob */}
      <Circle cx="50" cy="13" r="7.5" fill={color} />
      {/* Antenna Stalk */}
      <Rect x="47.5" y="19" width="5" height="14" rx="2" fill={color} />
      {/* Left Ear */}
      <Path d="M 11 45 A 7 12 0 0 0 11 69 Z" fill={color} />
      {/* Right Ear */}
      <Path d="M 89 45 A 7 12 0 0 1 89 69 Z" fill={color} />
      {/* Head */}
      <Rect x="15" y="32" width="70" height="50" rx="16" fill={color} />
      {/* Left Eye */}
      <Circle cx="35" cy="53" r="8" fill={eyeColor} />
      {/* Right Eye */}
      <Circle cx="65" cy="53" r="8" fill={eyeColor} />
      {/* Smile */}
      <Path
        d="M 42 69 Q 50 75 58 69"
        fill="none"
        stroke={eyeColor}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </Svg>
  </View>
);

export const FloatingAIBuddy = () => {
  const { colors, session, activeTab, switchTab, selectList, board } = useApp();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const { keyboardHeight, isKeyboardVisible } = useKeyboard();
  const effectiveKbHeight = keyboardHeight > 0 ? keyboardHeight : (isKeyboardVisible ? 290 : 0);

  const [modalVisible, setModalVisible] = useState(false);
  const [buddyTab, setBuddyTab] = useState('foryou'); // 'foryou' | 'chat'
  const [showInitialBubble, setShowInitialBubble] = useState(false);
  const [bubbleDismissed, setBubbleDismissed] = useState(false);
  const [snoozedUntil, setSnoozedUntil] = useState(null);
  const hasShownInitialBubbleRef = useRef(false);
  const bubbleAnim = useRef(new Animated.Value(0)).current;
  const [suggestions, setSuggestions] = useState({
    needsYou: [],
    ideas: [],
    topAlert: null,
  });
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  // Chat State
  const [chatHistory, setChatHistory] = useState([
    {
      role: 'assistant',
      text: `Hi ${session?.name || 'there'}! I'm your workspace Buddy. I monitor your CRM, tasks, and comments to keep everything moving. How can I help today?`
    }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const chatScrollRef = useRef(null);

  // Auto-scroll chat when keyboard appears or messages update
  useEffect(() => {
    if (isKeyboardVisible && buddyTab === 'chat') {
      setTimeout(() => {
        chatScrollRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [isKeyboardVisible, buddyTab]);

  // Floating button positioning & dragging
  const BTN_SIZE = 54;
  const initialX = windowWidth - BTN_SIZE - 16;
  const initialY = windowHeight - 160;

  const pan = useRef(new Animated.ValueXY({ x: initialX, y: initialY })).current;
  const isDraggingRef = useRef(false);
  const panOffsetRef = useRef({ x: initialX, y: initialY });
  const [isPressing, setIsPressing] = useState(false);

  useEffect(() => {
    const id = pan.addListener((val) => {
      panOffsetRef.current = val;
    });
    return () => {
      pan.removeListener(id);
    };
  }, [pan]);

  // Fetch Suggestions
  const fetchSuggestions = useCallback(async () => {
    if (!session) return;
    try {
      setLoadingSuggestions(true);
      const data = await chatAPI.getSuggestions();
      if (data && (data.needsYou || data.ideas || data.topAlert)) {
        setSuggestions({
          needsYou: Array.isArray(data.needsYou) ? data.needsYou : [],
          ideas: Array.isArray(data.ideas) ? data.ideas : [],
          topAlert: data.topAlert || null,
        });
      }
    } catch (err) {
      console.warn('FloatingAIBuddy fetchSuggestions error:', err?.message);
    } finally {
      setLoadingSuggestions(false);
    }
  }, [session]);

  useEffect(() => {
    fetchSuggestions();
    const timer = setInterval(fetchSuggestions, 45000);
    return () => clearInterval(timer);
  }, [fetchSuggestions]);

  // PanResponder for Draggable Mascot
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gestureState) => {
          return Math.abs(gestureState.dx) > 3 || Math.abs(gestureState.dy) > 3;
        },
        onPanResponderGrant: () => {
          setIsPressing(true);
          isDraggingRef.current = false;
          pan.setOffset({
            x: panOffsetRef.current.x,
            y: panOffsetRef.current.y
          });
          pan.setValue({ x: 0, y: 0 });
        },
        onPanResponderMove: (_, gestureState) => {
          if (Math.abs(gestureState.dx) > 4 || Math.abs(gestureState.dy) > 4) {
            isDraggingRef.current = true;
          }
          pan.setValue({ x: gestureState.dx, y: gestureState.dy });
        },
        onPanResponderRelease: (_, gestureState) => {
          setIsPressing(false);
          pan.flattenOffset();

          // If was a tap rather than drag:
          if (!isDraggingRef.current && Math.abs(gestureState.dx) < 6 && Math.abs(gestureState.dy) < 6) {
            try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
            setShowInitialBubble(false);
            setBubbleDismissed(true);
            setModalVisible(true);
            return;
          }

          // Screen bounds
          const minX = 12;
          const maxX = windowWidth - BTN_SIZE - 12;
          const minY = 70;
          const maxY = windowHeight - 130;

          let targetX = panOffsetRef.current.x;
          let targetY = panOffsetRef.current.y;

          if (targetX < minX) targetX = minX;
          if (targetX > maxX) targetX = maxX;
          if (targetY < minY) targetY = minY;
          if (targetY > maxY) targetY = maxY;

          Animated.spring(pan, {
            toValue: { x: targetX, y: targetY },
            useNativeDriver: false,
            bounciness: 6,
            speed: 14
          }).start();
        },
        onPanResponderTerminate: () => {
          setIsPressing(false);
          pan.flattenOffset();
        }
      }),
    [windowWidth, windowHeight]
  );

  const isSnoozed = snoozedUntil && Date.now() < snoozedUntil;

  // Show suggestions float card once when user opens the app
  useEffect(() => {
    if (
      session &&
      !hasShownInitialBubbleRef.current &&
      !modalVisible &&
      !bubbleDismissed &&
      !isSnoozed &&
      suggestions.topAlert
    ) {
      hasShownInitialBubbleRef.current = true;
      setShowInitialBubble(true);
      Animated.spring(bubbleAnim, {
        toValue: 1,
        useNativeDriver: true,
        tension: 70,
        friction: 9,
      }).start();
    }
  }, [session, modalVisible, bubbleDismissed, isSnoozed, suggestions.topAlert, bubbleAnim]);

  // Auto-hide after a few seconds
  useEffect(() => {
    if (!showInitialBubble) return;
    const hideTimer = setTimeout(() => {
      setShowInitialBubble(false);
      setBubbleDismissed(true);
    }, 6000);
    return () => clearTimeout(hideTimer);
  }, [showInitialBubble]);

  const handleCloseBubble = () => {
    setShowInitialBubble(false);
    setBubbleDismissed(true);
  };

  const handleSnoozeBubble = () => {
    setSnoozedUntil(Date.now() + 30 * 60 * 1000);
    setShowInitialBubble(false);
    setBubbleDismissed(true);
  };

  const handleOpenInsightsFromBubble = () => {
    setShowInitialBubble(false);
    setBubbleDismissed(true);
    setBuddyTab('foryou');
    setModalVisible(true);
  };

  const showBubble = showInitialBubble && !modalVisible && !bubbleDismissed && !isSnoozed;

  const unreadCount = (suggestions.needsYou?.length || 0) + (suggestions.ideas?.length || 0);

  // Send Chat message
  const handleSendMessage = async (textToSend) => {
    const query = (textToSend || chatInput).trim();
    if (!query || isSending) return;

    if (buddyTab !== 'chat') setBuddyTab('chat');

    const newUserMsg = { role: 'user', text: query };
    const nextHistory = [...chatHistory, newUserMsg];
    setChatHistory(nextHistory);
    setChatInput('');
    setIsSending(true);

    try {
      const res = await chatAPI.sendMessage(
        query,
        nextHistory.map(m => ({ role: m.role, content: m.text }))
      );
      if (res?.reply) {
        setChatHistory(prev => [...prev, { role: 'assistant', text: res.reply }]);
      }
    } catch (err) {
      setChatHistory(prev => [
        ...prev,
        { role: 'assistant', text: `Sorry, I couldn't process your request: ${err?.message || 'Server error'}` }
      ]);
    } finally {
      setIsSending(false);
      setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  const handleItemNavigation = (item) => {
    if (!item) return;
    setModalVisible(false);

    const listId = item.targetId || item.listId;
    const isList = item.actionType === 'list' || item.type === 'list' || item.type === 'stalled' || item.type === 'pending';
    const isCrm = item.actionType === 'crm' || item.type === 'crm' || item.type === 'birthday' || item.type === 'expiring' || item.type === 'followup';

    if (isList && listId) {
      selectList?.(listId);
      switchTab?.('lists');
    } else if (isCrm) {
      switchTab?.('crm');
    } else if (item.type === 'notes') {
      switchTab?.('notes');
    } else if (item.type === 'journal') {
      switchTab?.('journal');
    } else {
      switchTab?.('lists');
    }
  };

  const userName = session?.name || 'Sharad';
  const currentContextName = activeTab === 'crm'
    ? 'CRM'
    : activeTab === 'lists'
      ? (board?.lists?.find(l => l.id === board.activeId)?.name || 'My Tasks')
      : activeTab === 'notes'
        ? 'Notes'
        : activeTab === 'journal'
          ? 'Journal'
          : 'My Tasks';

  return (
    <>
      {/* Floating Brief Suggestion Card (shows once on app open for a few seconds) */}
      {showBubble && suggestions.topAlert && (
        <Animated.View
          style={[
            styles.floatBubbleContainer,
            {
              backgroundColor: colors.panel,
              borderColor: colors.line,
              opacity: bubbleAnim,
              transform: [
                {
                  scale: bubbleAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.9, 1],
                  }),
                },
                {
                  translateY: bubbleAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [10, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <View style={styles.floatBubbleHeader}>
            <View style={[styles.floatBubbleIconCircle, { backgroundColor: colors.soft }]}>
              <Sparkles size={17} color={colors.ink} />
            </View>
            <View style={styles.floatBubbleTextCol}>
              <Text style={[styles.floatBubbleTitle, { color: colors.ink }]} numberOfLines={2}>
                {suggestions.topAlert.title || 'Your brief for today'}
              </Text>
              <Text style={[styles.floatBubbleDesc, { color: colors.muted }]} numberOfLines={3}>
                {suggestions.topAlert.description}
              </Text>
            </View>
            <View style={styles.floatBubbleActions}>
              <TouchableOpacity
                onPress={handleSnoozeBubble}
                style={styles.floatBubbleIconBtn}
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                accessibilityLabel="Snooze suggestion"
              >
                <BellOff size={16} color={colors.muted} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleCloseBubble}
                style={styles.floatBubbleIconBtn}
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
                accessibilityLabel="Close suggestion"
              >
                <X size={16} color={colors.muted} />
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            style={styles.floatBubbleCta}
            onPress={handleOpenInsightsFromBubble}
            activeOpacity={0.85}
          >
            <Sparkles size={15} color="#ffffff" />
            <Text style={styles.floatBubbleCtaText}>AI insights</Text>
          </TouchableOpacity>

          <View
            style={[
              styles.floatBubblePointer,
              {
                backgroundColor: colors.panel,
                borderRightColor: colors.line,
                borderBottomColor: colors.line,
              },
            ]}
          />
        </Animated.View>
      )}

      {/* Floating AI Mascot Button */}
      <Animated.View
        style={[
          styles.floatingContainer,
          {
            transform: [
              ...pan.getTranslateTransform(),
              { scale: isPressing ? 0.92 : 1.0 }
            ]
          }
        ]}
        {...panResponder.panHandlers}
      >
        <View
          style={[
            styles.mascotWrapper,
            {
              backgroundColor: colors.panel,
              borderColor: colors.line,
              borderWidth: 1,
            },
          ]}
        >
          <MascotSvg size={36} color={colors.ink} eyeColor={colors.panel} />
          {unreadCount > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>
                {unreadCount > 9 ? '9+' : unreadCount}
              </Text>
            </View>
          )}
        </View>
      </Animated.View>

      {/* Pop-up Window Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[
            styles.modalBackdrop,
            Platform.OS === 'android' && isKeyboardVisible && {
              paddingBottom: effectiveKbHeight,
            }
          ]}
        >
          <TouchableOpacity
            style={styles.backdropDismissArea}
            activeOpacity={1}
            onPress={() => {
              if (isKeyboardVisible) {
                Keyboard.dismiss();
              } else {
                setModalVisible(false);
              }
            }}
          />
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.panel,
                borderColor: colors.line,
                height: isKeyboardVisible
                  ? Math.min(
                      Math.max(220, windowHeight - effectiveKbHeight - (Platform.OS === 'android' ? 24 : 50)),
                      windowHeight * 0.84
                    )
                  : '84%',
              }
            ]}
          >
            {/* Header */}
            <View style={[styles.header, { borderBottomColor: colors.line }]}>
              <View style={styles.headerLeft}>
                <View style={[styles.avatarBox, { backgroundColor: colors.soft, borderColor: colors.line }]}>
                  <MascotSvg size={24} color={colors.ink} eyeColor={colors.panel} />
                </View>
                <View style={styles.headerMeta}>
                  <Text style={[styles.greeting, { color: colors.ink }]}>Hi {userName}</Text>
                  <View style={styles.statusRow}>
                    <View style={styles.statusDot} />
                    <Text style={[styles.statusText, { color: colors.muted }]}>
                      Ready to help with {currentContextName}
                    </Text>
                  </View>
                </View>
              </View>
              <TouchableOpacity
                style={[styles.closeBtn, { backgroundColor: colors.soft }]}
                onPress={() => setModalVisible(false)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <X size={18} color={colors.ink} />
              </TouchableOpacity>
            </View>

            {/* Segmented Tabs */}
            <View style={[styles.tabBar, { backgroundColor: colors.soft }]}>
              <TouchableOpacity
                style={[
                  styles.tabBtn,
                  buddyTab === 'foryou' && [styles.tabBtnActive, { backgroundColor: colors.panel }]
                ]}
                onPress={() => setBuddyTab('foryou')}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.tabBtnText,
                    { color: buddyTab === 'foryou' ? colors.ink : colors.muted }
                  ]}
                >
                  📋 For you
                </Text>
                {unreadCount > 0 && (
                  <View style={[styles.tabBadge, { backgroundColor: buddyTab === 'foryou' ? colors.ink : colors.soft }]}>
                    <Text style={[styles.tabBadgeText, { color: buddyTab === 'foryou' ? colors.bg : colors.ink }]}>
                      {unreadCount}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.tabBtn,
                  buddyTab === 'chat' && [styles.tabBtnActive, { backgroundColor: colors.panel }]
                ]}
                onPress={() => setBuddyTab('chat')}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.tabBtnText,
                    { color: buddyTab === 'chat' ? colors.ink : colors.muted }
                  ]}
                >
                  💬 Chat
                </Text>
              </TouchableOpacity>
            </View>

            {/* Body */}
            {buddyTab === 'foryou' ? (
              <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 24 }}>
                {/* Needs you Section */}
                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: colors.ink }]}>Needs you</Text>
                  {suggestions.needsYou?.length === 0 ? (
                    <Text style={[styles.emptyText, { color: colors.muted }]}>
                      All caught up! No urgent tasks or alerts right now.
                    </Text>
                  ) : (
                    suggestions.needsYou.map((item) => (
                      <TouchableOpacity
                        key={item.id}
                        style={[styles.itemCard, { backgroundColor: colors.soft, borderColor: colors.line }]}
                        onPress={() => handleItemNavigation(item)}
                        activeOpacity={0.7}
                      >
                        <View style={[
                          styles.itemDot,
                          {
                            backgroundColor:
                              item.dotColor === 'red' ? '#ef4444' :
                              item.dotColor === 'black' ? colors.ink :
                              item.dotColor === 'green' ? '#10b981' : '#f59e0b'
                          }
                        ]} />
                        <View style={styles.itemContent}>
                          <Text style={[styles.itemTitle, { color: colors.ink }]}>{item.title}</Text>
                          <Text style={[styles.itemSub, { color: colors.muted }]}>
                            {item.subtitle || item.description}
                          </Text>
                          {(item.linkText || item.actionText) && (
                            <Text style={[styles.itemLink, { color: colors.accent }]}>
                              {item.linkText || item.actionText} ›
                            </Text>
                          )}
                        </View>
                        <ChevronRight size={16} color={colors.muted} />
                      </TouchableOpacity>
                    ))
                  )}
                </View>

                {/* Ideas Section */}
                <View style={[styles.section, { marginTop: 18 }]}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={{ fontSize: 14 }}>✨</Text>
                    <Text style={[styles.sectionTitle, { color: colors.ink, marginLeft: 6 }]}>
                      Ideas for {currentContextName}
                    </Text>
                  </View>
                  {suggestions.ideas?.length === 0 ? (
                    <Text style={[styles.emptyText, { color: colors.muted }]}>
                      Gathering fresh suggestions...
                    </Text>
                  ) : (
                    suggestions.ideas.map((idea, idx) => (
                      <TouchableOpacity
                        key={idea.id || idx}
                        style={[styles.itemCard, { backgroundColor: colors.soft, borderColor: colors.line }]}
                        onPress={() => handleItemNavigation(idea)}
                        activeOpacity={0.7}
                      >
                        <Text style={{ fontSize: 16, marginRight: 2 }}>🪄</Text>
                        <View style={styles.itemContent}>
                          <Text style={[styles.itemTitle, { color: colors.ink }]}>{idea.title}</Text>
                          <Text style={[styles.itemSub, { color: colors.muted }]}>{idea.description}</Text>
                          {(idea.linkText || idea.actionLabel || idea.actionText) && (
                            <Text style={[styles.itemLink, { color: colors.accent }]}>
                              {idea.linkText || idea.actionLabel || idea.actionText} ›
                            </Text>
                          )}
                        </View>
                        <ChevronRight size={16} color={colors.muted} />
                      </TouchableOpacity>
                    ))
                  )}
                </View>
              </ScrollView>
            ) : (
              /* Chat Tab */
              <View style={styles.chatPane}>
                <ScrollView
                  ref={chatScrollRef}
                  style={styles.chatList}
                  contentContainerStyle={{ paddingVertical: 12, gap: 10 }}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode="on-drag"
                >
                  {chatHistory.map((msg, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.chatBubble,
                        msg.role === 'user' ? styles.chatBubbleUser : styles.chatBubbleAssistant,
                        {
                          backgroundColor: msg.role === 'user' ? colors.accent : colors.soft,
                        }
                      ]}
                    >
                      <Text
                        style={[
                          styles.chatBubbleText,
                          { color: msg.role === 'user' ? colors.accentInk : colors.ink }
                        ]}
                      >
                        {msg.text}
                      </Text>
                    </View>
                  ))}
                  {isSending && (
                    <View style={[styles.chatBubble, styles.chatBubbleAssistant, { backgroundColor: colors.soft }]}>
                      <ActivityIndicator size="small" color={colors.accent} />
                    </View>
                  )}
                </ScrollView>

                {/* Quick Chips in horizontal scroll */}
                <View style={styles.chipsContainer}>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipsRow}
                    keyboardShouldPersistTaps="handled"
                  >
                    <TouchableOpacity
                      style={[styles.chip, { backgroundColor: colors.soft, borderColor: colors.line }]}
                      onPress={() => handleSendMessage('Which memberships are expiring soon in CRM?')}
                    >
                      <Text style={[styles.chipText, { color: colors.ink }]}>⏳ Expiring</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.chip, { backgroundColor: colors.soft, borderColor: colors.line }]}
                      onPress={() => handleSendMessage('Any birthdays coming up this week?')}
                    >
                      <Text style={[styles.chipText, { color: colors.ink }]}>🎂 Birthdays</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.chip, { backgroundColor: colors.soft, borderColor: colors.line }]}
                      onPress={() => handleSendMessage('Any pending member follow-ups in CRM?')}
                    >
                      <Text style={[styles.chipText, { color: colors.ink }]}>📌 Follow-ups</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.chip, { backgroundColor: colors.soft, borderColor: colors.line }]}
                      onPress={() => handleSendMessage('Suggest client outreach ideas for upcoming renewals and birthdays.')}
                    >
                      <Text style={[styles.chipText, { color: colors.ink }]}>💡 Ideas</Text>
                    </TouchableOpacity>
                  </ScrollView>
                </View>

                {/* Input row */}
                <View style={[styles.chatInputRow, { backgroundColor: colors.panel, borderTopColor: colors.line }]}>
                  <TextInput
                    style={[styles.chatTextInput, { backgroundColor: colors.soft, color: colors.ink }]}
                    placeholder="Ask buddy or tell it what to do..."
                    placeholderTextColor={colors.muted}
                    value={chatInput}
                    onChangeText={setChatInput}
                    onSubmitEditing={() => handleSendMessage()}
                    returnKeyType="send"
                    editable={!isSending}
                    onFocus={() => {
                      setTimeout(() => {
                        chatScrollRef.current?.scrollToEnd({ animated: true });
                      }, 120);
                    }}
                  />
                  <TouchableOpacity
                    style={[
                      styles.chatSendBtn,
                      { backgroundColor: chatInput.trim() ? colors.accent : colors.soft }
                    ]}
                    onPress={() => handleSendMessage()}
                    disabled={!chatInput.trim() || isSending}
                  >
                    <Send size={18} color={chatInput.trim() ? colors.accentInk : colors.muted} />
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  floatBubbleContainer: {
    position: 'absolute',
    right: 16,
    bottom: 172,
    width: 310,
    maxWidth: '88%',
    borderRadius: 18,
    borderWidth: 1,
    padding: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 12,
    zIndex: 9998,
  },
  floatBubbleHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 14,
  },
  floatBubbleIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  floatBubbleTextCol: {
    flex: 1,
  },
  floatBubbleTitle: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
  },
  floatBubbleDesc: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },
  floatBubbleActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  floatBubbleIconBtn: {
    padding: 4,
    borderRadius: 6,
  },
  floatBubbleCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e13b35',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 7,
  },
  floatBubbleCtaText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  floatBubblePointer: {
    position: 'absolute',
    bottom: -8,
    right: 22,
    width: 14,
    height: 14,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    transform: [{ rotate: '45deg' }],
  },
  floatingContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 9999,
  },
  mascotWrapper: {
    position: 'relative',
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 6,
  },
  sparkleIcon: {
    position: 'absolute',
    top: -4,
    right: -2,
    fontSize: 14,
    zIndex: 2,
  },
  badge: {
    position: 'absolute',
    top: -2,
    left: -2,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#dc2626',
    borderWidth: 2,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    zIndex: 3,
  },
  badgeText: {
    color: '#ffffff',
    fontSize: 10.5,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  backdropDismissArea: {
    flex: 1,
    width: '100%',
  },
  modalCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerMeta: {
    flexDirection: 'column',
  },
  greeting: {
    fontSize: 16,
    fontWeight: '700',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#10b981',
  },
  statusText: {
    fontSize: 12,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    padding: 4,
    marginHorizontal: 16,
    marginVertical: 10,
    borderRadius: 12,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    gap: 6,
  },
  tabBtnActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  tabBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  tabBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 8,
  },
  tabBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  body: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 6,
  },
  section: {
    marginBottom: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 12.5,
    fontStyle: 'italic',
    paddingVertical: 6,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 8,
    gap: 10,
  },
  itemDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 2,
    alignSelf: 'flex-start',
  },
  itemContent: {
    flex: 1,
  },
  itemTitle: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  itemSub: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  itemLink: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
  },
  chatPane: {
    flex: 1,
  },
  chatList: {
    flex: 1,
    paddingHorizontal: 16,
  },
  chatBubble: {
    maxWidth: '82%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
  },
  chatBubbleUser: {
    alignSelf: 'flex-end',
    borderBottomRightRadius: 4,
  },
  chatBubbleAssistant: {
    alignSelf: 'flex-start',
    borderBottomLeftRadius: 4,
  },
  chatBubbleText: {
    fontSize: 14,
    lineHeight: 20,
  },
  chipsContainer: {
    paddingVertical: 4,
  },
  chipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  chatInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    gap: 8,
  },
  chatTextInput: {
    flex: 1,
    height: 42,
    borderRadius: 21,
    paddingHorizontal: 14,
    fontSize: 13.5,
  },
  chatSendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
