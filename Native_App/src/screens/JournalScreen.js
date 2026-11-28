import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Modal,
  Image,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
  Alert
} from 'react-native';
import { Haptics } from '../utils/haptics';
import * as ImagePicker from 'expo-image-picker';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Smile,
  Image as ImageIcon,
  Flame,
  Clock,
  Sparkles,
  X,
  Trash2,
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  Upload,
  RefreshCw
} from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { useKeyboard } from '../hooks/useKeyboard';
import { AppHeader } from '../components/AppHeader';
import {
  MOODS,
  moodName,
  ymd,
  mmdd,
  monLabel,
  today0,
  pad2,
  jHas,
  JPROMPT,
  resolvePhotoUrl
} from '../utils/constants';

export const JournalScreen = () => {
  const { keyboardHeight, isKeyboardVisible } = useKeyboard();
  const {
    colors,
    journalYears,
    loadJournalYears,
    fetchJournal,
    saveJournalEntry,
    uploadJournalPhoto,
    journalLoading,
    showToast
  } = useApp();

  // View state: 'range' (11-day rolling window) | 'month' (full calendar month)
  const [viewMode, setViewMode] = useState('range');
  const [journalCenter, setJournalCenter] = useState(null); // Date obj or null (defaults to today)
  const [journalMonth, setJournalMonth] = useState(null); // { y, m } or null (defaults to current month)
  const [saveStatus, setSaveStatus] = useState(''); // 'Saving…' | 'Saved'

  // Modals
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [calendarViewDate, setCalendarViewDate] = useState(today0());
  const [moodModalDate, setMoodModalDate] = useState(null); // Date obj or null
  const [photoModalDate, setPhotoModalDate] = useState(null); // Date obj or null
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [showPhotoUrlPrompt, setShowPhotoUrlPrompt] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [showStatsCard, setShowStatsCard] = useState(true);

  // Debounced save timers ref
  const saveTimersRef = useRef({});
  const scrollViewRef = useRef(null);
  const rowPositionsRef = useRef({});

  // Compute days for active view
  const days = useMemo(() => {
    const out = [];
    const t = today0();
    if (viewMode === 'month') {
      const cur = journalMonth || { y: t.getFullYear(), m: t.getMonth() };
      const n = new Date(cur.y, cur.m + 1, 0).getDate();
      for (let i = 1; i <= n; i++) {
        out.push(new Date(cur.y, cur.m, i));
      }
    } else {
      const c = journalCenter ? new Date(journalCenter) : t;
      for (let i = -5; i <= 5; i++) {
        const d = new Date(c);
        d.setDate(c.getDate() + i);
        out.push(d);
      }
    }
    return out;
  }, [viewMode, journalCenter, journalMonth]);

  // Ensure necessary years are loaded from API
  useEffect(() => {
    if (!days.length) return;
    const requiredYears = new Set();
    days.forEach(d => {
      requiredYears.add(d.getFullYear());
      requiredYears.add(d.getFullYear() - 1);
    });
    if (loadJournalYears) {
      loadJournalYears(Array.from(requiredYears));
    } else {
      fetchJournal(days[0]?.getFullYear());
    }
  }, [days, loadJournalYears, fetchJournal]);

  // Helper to extract entry for a given Date
  const getEntry = useCallback((d) => {
    const y = d.getFullYear();
    const k = mmdd(d);
    const yr = journalYears[y];
    if (!yr) return { t: '', img: '', mood: '' };
    const entries = yr.entries || yr;
    return entries[k] || { t: '', img: '', mood: '' };
  }, [journalYears]);

  // Compute stats: streak, monthCount, yearCount, last year memory
  const stats = useMemo(() => {
    const t = today0();
    const curYear = t.getFullYear();
    const yrObj = journalYears[curYear];
    const curYearEntries = (yrObj?.entries || yrObj) || {};
    const prefix = mmdd(t).slice(0, 2);
    const monthCount = Object.entries(curYearEntries).filter(([k, v]) => k.startsWith(prefix) && jHas(v)).length;
    const yearCount = Object.values(curYearEntries).filter(jHas).length;

    // Streak
    let streak = 0;
    const checkDate = today0();
    const getE = (d) => {
      const y = d.getFullYear();
      const k = mmdd(d);
      const yr = journalYears[y];
      const entries = yr?.entries || yr;
      return entries?.[k];
    };
    if (!jHas(getE(checkDate))) {
      checkDate.setDate(checkDate.getDate() - 1);
    }
    while (streak < 3660 && jHas(getE(checkDate))) {
      streak++;
      checkDate.setDate(checkDate.getDate() - 1);
    }

    // Last year same day
    const lastYear = curYear - 1;
    const todayKey = mmdd(t);
    const lastYrObj = journalYears[lastYear];
    const lastYrEntries = (lastYrObj?.entries || lastYrObj) || {};
    const ly = lastYrEntries[todayKey] || { t: '', img: '', mood: '' };

    return { streak, monthCount, yearCount, lastYear, ly };
  }, [journalYears]);

  // Header span label
  const first = days[0] || today0();
  const last = days[days.length - 1] || today0();
  const span = first.getMonth() === last.getMonth()
    ? monLabel(first)
    : `${first.toLocaleDateString(undefined, { month: 'short' })} – ${monLabel(last)}`;

  const currentYearNum = first.getFullYear();
  const lastYearNum = currentYearNum - 1;

  // Navigation handlers
  const handleNav = (step) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}

    const t = today0();
    if (viewMode === 'month') {
      if (step === 0) {
        setJournalMonth(null);
      } else {
        const cur = journalMonth || { y: t.getFullYear(), m: t.getMonth() };
        const d = new Date(cur.y, cur.m + step, 1);
        setJournalMonth({ y: d.getFullYear(), m: d.getMonth() });
      }
    } else {
      if (step === 0) {
        setJournalCenter(null);
      } else {
        const c = new Date(journalCenter || t);
        c.setDate(c.getDate() + step * 5);
        setJournalCenter(c);
      }
    }
  };

  // Text change handler with instant optimistic update & debounced API PUT
  const handleTextChange = (d, text) => {
    const y = d.getFullYear();
    const k = mmdd(d);

    // Save with debouncing
    setSaveStatus('Saving…');
    const timerKey = `${y}_${k}`;
    if (saveTimersRef.current[timerKey]) {
      clearTimeout(saveTimersRef.current[timerKey]);
    }
    saveTimersRef.current[timerKey] = setTimeout(async () => {
      try {
        await saveJournalEntry(y, k, { t: text });
        setSaveStatus('Saved');
        setTimeout(() => setSaveStatus(''), 2500);
      } catch {
        setSaveStatus('Not saved');
      }
    }, 600);
  };

  // Mood selection
  const handleSelectMood = async (emoji) => {
    if (!moodModalDate) return;
    try {
      Haptics.selectionAsync();
    } catch {}

    const target = moodModalDate;
    setMoodModalDate(null);
    const y = target.getFullYear();
    const k = mmdd(target);
    const existing = getEntry(target);

    setSaveStatus('Saving…');
    try {
      await saveJournalEntry(y, k, { mood: emoji });
      setSaveStatus('Saved');
      setTimeout(() => setSaveStatus(''), 2000);
      showToast(emoji ? `Mood updated: ${moodName(emoji)}` : 'Mood cleared');
    } catch {
      setSaveStatus('Not saved');
      showToast('Failed to save mood');
    }
  };

  // Photo handlers
  const handlePhotoPress = (d, existingImg) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    setPhotoModalDate(d);
    setPhotoUrlInput(existingImg || '');
    setShowPhotoUrlPrompt(false);
  };

  const handleSavePhotoUrl = async () => {
    if (!photoModalDate) return;
    const target = photoModalDate;
    const y = target.getFullYear();
    const k = mmdd(target);
    const cleanUrl = photoUrlInput.trim();

    try {
      await saveJournalEntry(y, k, { img: cleanUrl });
      setShowPhotoUrlPrompt(false);
      setPhotoModalDate(null);
      showToast(cleanUrl ? 'Photo attached!' : 'Photo removed');
    } catch {
      showToast('Failed to update photo');
    }
  };

  const handleRemovePhoto = async () => {
    if (!photoModalDate) return;
    const target = photoModalDate;
    const y = target.getFullYear();
    const k = mmdd(target);

    try {
      await saveJournalEntry(y, k, { img: '' });
      setPhotoModalDate(null);
      showToast('Photo removed');
    } catch {
      showToast('Failed to remove photo');
    }
  };

  const handlePickFromGallery = async () => {
    if (!photoModalDate) return;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}

    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
        Alert.alert(
          'Permission Needed',
          'Please allow access to your device photos to attach an image to your journal.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
        base64: true
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const target = photoModalDate;
        const y = target.getFullYear();
        const k = mmdd(target);

        setIsUploadingPhoto(true);
        showToast('Attaching photo from device…');

        if (asset.base64 && uploadJournalPhoto) {
          await uploadJournalPhoto(y, k, asset.base64);
        } else {
          await saveJournalEntry(y, k, { img: asset.uri });
        }

        setPhotoModalDate(null);
        showToast('Photo attached from device!');
      }
    } catch (err) {
      console.warn('Gallery pick error:', err);
      showToast('Could not load image from gallery');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  // Calendar Day Picker Logic
  const calendarGrid = useMemo(() => {
    const year = calendarViewDate.getFullYear();
    const month = calendarViewDate.getMonth();
    const firstDayOfMonth = new Date(year, month, 1);
    const startDayOfWeek = firstDayOfMonth.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const grid = [];
    // Prev month padding
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      grid.push({
        date: new Date(year, month - 1, daysInPrevMonth - i),
        isCurrentMonth: false
      });
    }
    // Current month
    for (let d = 1; d <= daysInMonth; d++) {
      grid.push({
        date: new Date(year, month, d),
        isCurrentMonth: true
      });
    }
    // Next month padding to complete multiples of 7
    const remaining = (7 - (grid.length % 7)) % 7;
    for (let d = 1; d <= remaining; d++) {
      grid.push({
        date: new Date(year, month + 1, d),
        isCurrentMonth: false
      });
    }
    return grid;
  }, [calendarViewDate]);

  const handleSelectCalendarDate = (selectedDate) => {
    try {
      Haptics.selectionAsync();
    } catch {}
    if (viewMode === 'month') {
      setJournalMonth({ y: selectedDate.getFullYear(), m: selectedDate.getMonth() });
    } else {
      setJournalCenter(selectedDate);
    }
    setShowCalendarModal(false);
  };

  const t0 = today0();
  const tk = ymd(t0);

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Header */}
      <AppHeader
        title="Journal"
        subtitle="One line a day, next to the same day last year"
      />

      {/* Main Top Navigation & Tools */}
      <View style={[styles.toolBar, { backgroundColor: colors.panel, borderBottomColor: colors.line }]}>
        {/* Mode Selector Segment */}
        <View style={[styles.modeSeg, { backgroundColor: colors.soft }]}>
          <TouchableOpacity
            style={[styles.segBtn, viewMode === 'range' && [styles.segBtnActive, { backgroundColor: colors.panel }]]}
            onPress={() => {
              try { Haptics.selectionAsync(); } catch {}
              setViewMode('range');
              setJournalCenter(null);
            }}
          >
            <Text style={[styles.segText, { color: viewMode === 'range' ? colors.ink : colors.muted }, viewMode === 'range' && styles.segTextActive]}>
              Date range
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.segBtn, viewMode === 'month' && [styles.segBtnActive, { backgroundColor: colors.panel }]]}
            onPress={() => {
              try { Haptics.selectionAsync(); } catch {}
              setViewMode('month');
              setJournalMonth(null);
            }}
          >
            <Text style={[styles.segText, { color: viewMode === 'month' ? colors.ink : colors.muted }, viewMode === 'month' && styles.segTextActive]}>
              Month
            </Text>
          </TouchableOpacity>
        </View>

        {/* Date Navigation & Calendar Trigger */}
        <View style={styles.navRow}>
          <TouchableOpacity
            style={[styles.navArrowBtn, { backgroundColor: colors.soft }]}
            onPress={() => handleNav(-1)}
            activeOpacity={0.7}
          >
            <ChevronLeft size={18} color={colors.ink} />
          </TouchableOpacity>

          {/* Clickable Date Pill -> Opens Calendar */}
          <TouchableOpacity
            style={[styles.datePill, { backgroundColor: colors.soft, borderColor: colors.line }]}
            onPress={() => {
              try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
              setCalendarViewDate(days[0] || today0());
              setShowCalendarModal(true);
            }}
            activeOpacity={0.75}
          >
            <CalendarIcon size={14} color={colors.accent} style={{ marginRight: 6 }} />
            <Text style={[styles.datePillText, { color: colors.ink }]}>
              {viewMode === 'month' ? monLabel(days[0] || today0()) : span}
            </Text>
            <ChevronDown size={14} color={colors.muted} style={{ marginLeft: 4 }} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.navArrowBtn, { backgroundColor: colors.soft }]}
            onPress={() => handleNav(1)}
            activeOpacity={0.7}
          >
            <ChevronRight size={18} color={colors.ink} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.todayBtn, { backgroundColor: colors.accent + '22', borderColor: colors.accent }]}
            onPress={() => handleNav(0)}
            activeOpacity={0.75}
          >
            <Text style={[styles.todayBtnText, { color: colors.accent }]}>Today</Text>
          </TouchableOpacity>
        </View>

        {/* Save Status */}
        {saveStatus ? (
          <View style={styles.statusRow}>
            <Text style={[styles.statusText, { color: saveStatus === 'Saved' ? '#10B981' : colors.muted }]}>
              {saveStatus}
            </Text>
          </View>
        ) : null}
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={styles.scrollContainer}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={journalLoading}
              onRefresh={() => fetchJournal(currentYearNum)}
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
        >
          {/* AT A GLANCE & MEMORY CARD */}
          <View style={[styles.statsCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            <TouchableOpacity
              style={styles.statsCardHead}
              onPress={() => setShowStatsCard(!showStatsCard)}
              activeOpacity={0.8}
            >
              <View style={styles.statsHeadLeft}>
                <Sparkles size={16} color={colors.accent} />
                <Text style={[styles.statsSectionTitle, { color: colors.ink }]}>At A Glance</Text>
              </View>
              <View style={styles.statsHeadRight}>
                <Text style={[styles.statsHeadStreak, { color: colors.accent }]}>
                  {stats.streak} day streak 🔥
                </Text>
                {showStatsCard ? (
                  <ChevronUp size={16} color={colors.muted} />
                ) : (
                  <ChevronDown size={16} color={colors.muted} />
                )}
              </View>
            </TouchableOpacity>

            {showStatsCard && (
              <View style={styles.statsBody}>
                {/* 3 Metric Pills */}
                <View style={styles.metricGrid}>
                  <View style={[styles.metricBox, { backgroundColor: colors.soft }]}>
                    <Text style={[styles.metricNum, { color: colors.ink }]}>{stats.streak}</Text>
                    <Text style={[styles.metricLabel, { color: colors.muted }]}>day streak</Text>
                  </View>
                  <View style={[styles.metricBox, { backgroundColor: colors.soft }]}>
                    <Text style={[styles.metricNum, { color: colors.ink }]}>{stats.monthCount}</Text>
                    <Text style={[styles.metricLabel, { color: colors.muted }]}>this month</Text>
                  </View>
                  <View style={[styles.metricBox, { backgroundColor: colors.soft }]}>
                    <Text style={[styles.metricNum, { color: colors.ink }]}>{stats.yearCount}</Text>
                    <Text style={[styles.metricLabel, { color: colors.muted }]}>this year</Text>
                  </View>
                </View>

                {/* ON THIS DAY LAST YEAR */}
                <View style={[styles.onThisDayBox, { backgroundColor: colors.soft, borderColor: colors.line }]}>
                  <View style={styles.otdHead}>
                    <Clock size={13} color={colors.muted} />
                    <Text style={[styles.otdTitle, { color: colors.muted }]}>
                      ON THIS DAY, {stats.lastYear}
                    </Text>
                  </View>

                  <View style={styles.otdContent}>
                    {stats.ly?.img ? (
                      <TouchableOpacity
                        onPress={() => handlePhotoPress(new Date(t0.getFullYear() - 1, t0.getMonth(), t0.getDate()), stats.ly.img)}
                      >
                        <Image
                          source={{ uri: resolvePhotoUrl(stats.ly.img) }}
                          style={styles.otdImg}
                        />
                      </TouchableOpacity>
                    ) : null}
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.otdText, { color: jHas(stats.ly) ? colors.ink : colors.muted }]}>
                        {stats.ly?.mood ? `${stats.ly.mood} ` : ''}
                        {jHas(stats.ly) ? (stats.ly.t || '') : 'Nothing written on this day last year.'}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>
            )}
          </View>

          {/* DUAL-YEAR COMPARISON TABLE / LIST */}
          <View style={[styles.tableCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            {/* Table Column Title */}
            <View style={[styles.tableHeader, { backgroundColor: colors.soft, borderBottomColor: colors.line }]}>
              <Text style={[styles.thDate, { color: colors.muted }]}>DATE</Text>
              <View style={styles.thContent}>
                <Text style={[styles.thYearLabel, { color: colors.ink }]}>
                  {span} <Text style={{ color: colors.muted, fontWeight: '400' }}>· {JPROMPT}</Text>
                </Text>
              </View>
            </View>

            {/* Day Rows */}
            {days.map((d, idx) => {
              const key = ymd(d);
              const isToday = key === tk;
              const isFuture = d > t0;

              const ld = new Date(d.getFullYear() - 1, d.getMonth(), d.getDate());
              const le = ld.getMonth() === d.getMonth() ? getEntry(ld) : { t: '', img: '', mood: '' };
              const e = getEntry(d);
              const newMonth = d.getDate() === 1 || d === days[0];
              const wd = d.toLocaleDateString(undefined, { weekday: 'short' });

              return (
                <View
                  key={key}
                  style={[
                    styles.dayRow,
                    { borderTopColor: colors.line },
                    isToday && { backgroundColor: colors.accent + '0B' }
                  ]}
                  onLayout={(event) => {
                    rowPositionsRef.current[key] = event.nativeEvent.layout.y;
                  }}
                >
                  {/* Left Column: Date & Day Badge */}
                  <View style={[styles.dateCol, { borderRightColor: colors.line }]}>
                    <Text
                      style={[
                        styles.dayNum,
                        { color: isToday ? '#E53E3E' : isFuture ? colors.muted + '88' : colors.ink },
                        isToday && { fontWeight: '800' }
                      ]}
                    >
                      {d.getDate()}
                    </Text>
                    <Text
                      style={[
                        styles.dayWd,
                        { color: isToday ? '#E53E3E' : colors.muted },
                        isToday && { fontWeight: '700' }
                      ]}
                    >
                      {wd.toUpperCase()}
                    </Text>
                    {newMonth && viewMode === 'range' && (
                      <Text style={[styles.dayMonthTag, { color: colors.accent }]}>
                        {d.toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}
                      </Text>
                    )}
                  </View>

                  {/* Right Column: This Year (editable) & Last Year (comparison) */}
                  <View style={styles.dayContent}>
                    {/* Upper row: Current Year Input, Mood, Photo */}
                    <View style={styles.thisYearRow}>
                      {/* Photo Thumbnail / Button */}
                      <TouchableOpacity
                        style={[
                          styles.actionBtn,
                          {
                            borderColor: e.img ? colors.line : colors.line + '88',
                            backgroundColor: e.img ? 'transparent' : colors.soft
                          }
                        ]}
                        onPress={() => handlePhotoPress(d, e.img)}
                        activeOpacity={0.7}
                      >
                        {e.img ? (
                          <Image
                            source={{ uri: resolvePhotoUrl(e.img) }}
                            style={styles.actionThumb}
                          />
                        ) : (
                          <ImageIcon size={16} color={colors.muted} />
                        )}
                      </TouchableOpacity>

                      {/* Mood Button */}
                      <TouchableOpacity
                        style={[
                          styles.actionBtn,
                          {
                            backgroundColor: e.mood ? colors.accent + '1C' : colors.soft,
                            borderColor: e.mood ? colors.accent : colors.line + '88'
                          }
                        ]}
                        onPress={() => {
                          try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
                          setMoodModalDate(d);
                        }}
                        activeOpacity={0.7}
                      >
                        {e.mood ? (
                          <Text style={styles.moodEmojiText}>{e.mood}</Text>
                        ) : (
                          <Smile size={17} color={colors.muted} />
                        )}
                      </TouchableOpacity>

                      {/* Text Input */}
                      <TextInput
                        style={[styles.dayInput, { color: colors.ink }]}
                        defaultValue={e.t || ''}
                        placeholder={
                          isToday
                            ? `How was today? ${JPROMPT}`
                            : isFuture
                            ? ''
                            : 'Add a line'
                        }
                        placeholderTextColor={colors.muted + '88'}
                        maxLength={300}
                        onChangeText={(text) => handleTextChange(d, text)}
                        returnKeyType="done"
                      />
                    </View>

                    {/* Lower row: Last Year Comparison */}
                    <View style={[styles.lastYearRow, { borderTopColor: colors.line + '44' }]}>
                      <Text style={[styles.lastYearTag, { color: colors.muted }]}>
                        {d.getFullYear() - 1}
                      </Text>
                      {le.img ? (
                        <TouchableOpacity onPress={() => handlePhotoPress(ld, le.img)}>
                          <Image
                            source={{ uri: resolvePhotoUrl(le.img) }}
                            style={styles.lastYearThumb}
                          />
                        </TouchableOpacity>
                      ) : null}
                      {le.mood ? (
                        <Text style={styles.lastYearMoodEmoji}>{le.mood}</Text>
                      ) : null}
                      <Text
                        style={[
                          styles.lastYearText,
                          { color: jHas(le) ? colors.ink : colors.muted },
                          !jHas(le) && { fontStyle: 'italic' }
                        ]}
                        numberOfLines={2}
                      >
                        {jHas(le) ? (le.t || '') : '—'}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* 1. INTERACTIVE CALENDAR DATE PICKER MODAL */}
      <Modal
        visible={showCalendarModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCalendarModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.calendarModalCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            {/* Modal Header */}
            <View style={styles.calModalHead}>
              <TouchableOpacity
                style={[styles.calNavArrow, { backgroundColor: colors.soft }]}
                onPress={() => {
                  try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
                  const prev = new Date(calendarViewDate);
                  prev.setMonth(prev.getMonth() - 1);
                  setCalendarViewDate(prev);
                }}
              >
                <ChevronLeft size={18} color={colors.ink} />
              </TouchableOpacity>

              <Text style={[styles.calModalTitle, { color: colors.ink }]}>
                {calendarViewDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
              </Text>

              <TouchableOpacity
                style={[styles.calNavArrow, { backgroundColor: colors.soft }]}
                onPress={() => {
                  try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
                  const next = new Date(calendarViewDate);
                  next.setMonth(next.getMonth() + 1);
                  setCalendarViewDate(next);
                }}
              >
                <ChevronRight size={18} color={colors.ink} />
              </TouchableOpacity>
            </View>

            {/* Weekday Labels */}
            <View style={styles.calWeekdaysRow}>
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((w, i) => (
                <Text key={i} style={[styles.calWeekdayText, { color: colors.muted }]}>
                  {w}
                </Text>
              ))}
            </View>

            {/* Calendar Days Grid */}
            <View style={styles.calGrid}>
              {calendarGrid.map((item, idx) => {
                const dateKey = ymd(item.date);
                const isItemToday = dateKey === tk;
                const isCurrentMonth = item.isCurrentMonth;
                const activeCenterKey = ymd(journalCenter || today0());
                const isSelected = dateKey === activeCenterKey;

                return (
                  <TouchableOpacity
                    key={idx}
                    style={[
                      styles.calDayCell,
                      isSelected && [styles.calDayCellSelected, { backgroundColor: colors.accent }],
                      isItemToday && !isSelected && [styles.calDayCellToday, { borderColor: colors.accent }]
                    ]}
                    onPress={() => handleSelectCalendarDate(item.date)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.calDayText,
                        {
                          color: isSelected
                            ? '#FFFFFF'
                            : isItemToday
                            ? colors.accent
                            : isCurrentMonth
                            ? colors.ink
                            : colors.muted + '55'
                        },
                        isSelected && { fontWeight: '700' },
                        isItemToday && { fontWeight: '800' }
                      ]}
                    >
                      {item.date.getDate()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Quick Actions Footer */}
            <View style={[styles.calFootActions, { borderTopColor: colors.line }]}>
              <TouchableOpacity
                style={[styles.calFootBtn, { backgroundColor: colors.soft }]}
                onPress={() => handleSelectCalendarDate(today0())}
              >
                <Text style={[styles.calFootBtnText, { color: colors.accent }]}>Jump to Today</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.calFootBtn, { backgroundColor: colors.soft }]}
                onPress={() => setShowCalendarModal(false)}
              >
                <Text style={[styles.calFootBtnText, { color: colors.ink }]}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 2. MOOD PICKER MODAL */}
      <Modal
        visible={!!moodModalDate}
        transparent
        animationType="fade"
        onRequestClose={() => setMoodModalDate(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.moodModalCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            <View style={styles.modalTitleRow}>
              <View>
                <Text style={[styles.moodModalTitle, { color: colors.ink }]}>How did this day feel?</Text>
                {moodModalDate && (
                  <Text style={[styles.moodModalSub, { color: colors.muted }]}>
                    {moodModalDate.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })}
                  </Text>
                )}
              </View>
              <TouchableOpacity
                style={[styles.modalCloseIconBtn, { backgroundColor: colors.soft }]}
                onPress={() => setMoodModalDate(null)}
              >
                <X size={18} color={colors.ink} />
              </TouchableOpacity>
            </View>

            {/* 12 Moods Grid */}
            <View style={styles.moodsGrid}>
              {MOODS.map(([emoji, label]) => {
                const currentMood = moodModalDate ? getEntry(moodModalDate).mood : null;
                const isSelected = currentMood === emoji;
                return (
                  <TouchableOpacity
                    key={emoji}
                    style={[
                      styles.moodOption,
                      {
                        backgroundColor: isSelected ? colors.accent + '20' : colors.soft,
                        borderColor: isSelected ? colors.accent : colors.line
                      }
                    ]}
                    onPress={() => handleSelectMood(emoji)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.moodOptionEmoji}>{emoji}</Text>
                    <Text
                      style={[
                        styles.moodOptionLabel,
                        { color: isSelected ? colors.accent : colors.ink },
                        isSelected && { fontWeight: '700' }
                      ]}
                      numberOfLines={1}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Clear Mood Action */}
            {moodModalDate && getEntry(moodModalDate).mood ? (
              <TouchableOpacity
                style={[styles.clearMoodBtn, { borderColor: colors.line }]}
                onPress={() => handleSelectMood('')}
              >
                <Text style={[styles.clearMoodText, { color: colors.muted }]}>Clear Mood</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* 3. PHOTO PREVIEW & ATTACHMENT MODAL */}
      <Modal
        visible={!!photoModalDate}
        transparent
        animationType="fade"
        onRequestClose={() => setPhotoModalDate(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[
            styles.modalBackdrop,
            Platform.OS === 'android' && isKeyboardVisible && keyboardHeight > 0 && {
              justifyContent: 'flex-end',
              paddingBottom: keyboardHeight + 16,
            }
          ]}
        >
          <View style={[styles.photoModalCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            {/* Modal Header */}
            <View style={styles.modalTitleRow}>
              <View>
                <Text style={[styles.photoModalTitle, { color: colors.ink }]}>
                  {photoModalDate?.toLocaleDateString(undefined, {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric'
                  })}
                  {photoModalDate && getEntry(photoModalDate).mood ? ` ${getEntry(photoModalDate).mood}` : ''}
                </Text>
                <Text style={[styles.photoModalSub, { color: colors.muted }]}>Memory Photo</Text>
              </View>
              <TouchableOpacity
                style={[styles.modalCloseIconBtn, { backgroundColor: colors.soft }]}
                onPress={() => setPhotoModalDate(null)}
              >
                <X size={18} color={colors.ink} />
              </TouchableOpacity>
            </View>

            {/* Photo Preview if image exists */}
            {photoModalDate && getEntry(photoModalDate).img ? (
              <View style={styles.photoPreviewWrapper}>
                <Image
                  source={{ uri: resolvePhotoUrl(getEntry(photoModalDate).img) }}
                  style={styles.photoPreviewImg}
                  resizeMode="cover"
                />
              </View>
            ) : null}

            {/* Entry Text snippet */}
            {photoModalDate && getEntry(photoModalDate).t ? (
              <Text style={[styles.photoEntryText, { color: colors.ink }]}>
                "{getEntry(photoModalDate).t}"
              </Text>
            ) : null}

            {/* Photo URL Input Form (if prompt opened) */}
            {showPhotoUrlPrompt ? (
              <View style={[styles.photoInputBox, { backgroundColor: colors.soft, borderColor: colors.line }]}>
                <Text style={[styles.photoInputLabel, { color: colors.muted }]}>Paste Image URL:</Text>
                <TextInput
                  style={[styles.photoTextInput, { color: colors.ink, backgroundColor: colors.panel }]}
                  placeholder="https://images.unsplash.com/..."
                  placeholderTextColor={colors.muted}
                  value={photoUrlInput}
                  onChangeText={setPhotoUrlInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <View style={styles.photoInputActions}>
                  <TouchableOpacity
                    style={[styles.photoSubmitBtn, { backgroundColor: colors.accent }]}
                    onPress={handleSavePhotoUrl}
                  >
                    <Check size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
                    <Text style={styles.photoSubmitBtnText}>Save Photo</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.photoCancelBtn, { backgroundColor: colors.line }]}
                    onPress={() => setShowPhotoUrlPrompt(false)}
                  >
                    <Text style={[styles.photoCancelBtnText, { color: colors.ink }]}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}

            {/* Photo Uploading Spinner */}
            {isUploadingPhoto ? (
              <View style={[styles.photoUploadingBox, { backgroundColor: colors.soft }]}>
                <ActivityIndicator size="small" color={colors.accent} />
                <Text style={[styles.photoUploadingText, { color: colors.ink }]}>
                  Attaching photo from device…
                </Text>
              </View>
            ) : null}

            {/* Action Buttons */}
            {!isUploadingPhoto && (
              <View style={styles.photoModalActions}>
                {/* Upload from Gallery Button */}
                <TouchableOpacity
                  style={[styles.photoActionGallery, { backgroundColor: colors.accent + '20', borderColor: colors.accent }]}
                  onPress={handlePickFromGallery}
                  activeOpacity={0.7}
                >
                  <Upload size={16} color={colors.accent} style={{ marginRight: 6 }} />
                  <Text style={[styles.photoActionGalleryText, { color: colors.accent }]}>
                    {photoModalDate && getEntry(photoModalDate).img ? 'Change (Gallery)' : 'Upload from Gallery'}
                  </Text>
                </TouchableOpacity>

                {/* Add/Change by URL */}
                {!showPhotoUrlPrompt && (
                  <TouchableOpacity
                    style={[styles.photoActionPrimary, { backgroundColor: colors.soft }]}
                    onPress={() => setShowPhotoUrlPrompt(true)}
                    activeOpacity={0.7}
                  >
                    <Plus size={16} color={colors.ink} style={{ marginRight: 6 }} />
                    <Text style={[styles.photoActionPrimaryText, { color: colors.ink }]}>
                      {photoModalDate && getEntry(photoModalDate).img ? 'Change (URL)' : 'Add by URL'}
                    </Text>
                  </TouchableOpacity>
                )}

                {/* Remove Photo */}
                {photoModalDate && getEntry(photoModalDate).img ? (
                  <TouchableOpacity
                    style={[styles.photoActionDanger, { backgroundColor: '#EF44441C' }]}
                    onPress={handleRemovePhoto}
                    activeOpacity={0.7}
                  >
                    <Trash2 size={16} color="#EF4444" style={{ marginRight: 6 }} />
                    <Text style={styles.photoActionDangerText}>Remove</Text>
                  </TouchableOpacity>
                ) : null}

                {/* Done Button */}
                <TouchableOpacity
                  style={[styles.photoActionDone, { backgroundColor: colors.accent }]}
                  onPress={() => setPhotoModalDate(null)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.photoActionDoneText}>Done</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  toolBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  modeSeg: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 3,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    borderRadius: 9,
  },
  segBtnActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  segText: {
    fontSize: 13,
    fontWeight: '500',
  },
  segTextActive: {
    fontWeight: '700',
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  navArrowBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  datePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  datePillText: {
    fontSize: 14,
    fontWeight: '700',
  },
  todayBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  todayBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  statusRow: {
    alignItems: 'flex-end',
    marginTop: -4,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  scrollContainer: {
    padding: 14,
    gap: 14,
    paddingBottom: 40,
  },
  statsCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  statsCardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  statsHeadLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statsSectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  statsHeadRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statsHeadStreak: {
    fontSize: 13,
    fontWeight: '700',
  },
  statsBody: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    gap: 12,
  },
  metricGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  metricBox: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    gap: 2,
  },
  metricNum: {
    fontSize: 20,
    fontWeight: '800',
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  onThisDayBox: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  otdHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  otdTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  otdContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  otdImg: {
    width: 44,
    height: 44,
    borderRadius: 8,
  },
  otdText: {
    fontSize: 13,
    lineHeight: 18,
  },
  tableCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
  },
  thDate: {
    width: 58,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  thContent: {
    flex: 1,
    paddingLeft: 8,
  },
  thYearLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  dayRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    minHeight: 70,
  },
  dateCol: {
    width: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    paddingVertical: 8,
    gap: 1,
  },
  dayNum: {
    fontSize: 20,
    fontWeight: '700',
  },
  dayWd: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  dayMonthTag: {
    fontSize: 9,
    fontWeight: '800',
    marginTop: 2,
  },
  dayContent: {
    flex: 1,
    paddingVertical: 6,
    paddingHorizontal: 8,
    justifyContent: 'center',
    gap: 6,
  },
  thisYearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  actionThumb: {
    width: '100%',
    height: '100%',
  },
  moodEmojiText: {
    fontSize: 18,
  },
  dayInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  lastYearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingTop: 5,
    paddingHorizontal: 2,
    gap: 6,
  },
  lastYearTag: {
    fontSize: 11,
    fontWeight: '700',
  },
  lastYearThumb: {
    width: 20,
    height: 20,
    borderRadius: 4,
  },
  lastYearMoodEmoji: {
    fontSize: 13,
  },
  lastYearText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  calendarModalCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    gap: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 5,
  },
  calModalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  calNavArrow: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calModalTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  calWeekdaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  calWeekdayText: {
    width: 40,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  calDayCell: {
    width: 40,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },
  calDayCellSelected: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 3,
  },
  calDayCellToday: {
    borderWidth: 1.5,
  },
  calDayText: {
    fontSize: 14,
    fontWeight: '500',
  },
  calFootActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 12,
    gap: 10,
  },
  calFootBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  calFootBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  moodModalCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 5,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  moodModalTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  moodModalSub: {
    fontSize: 12,
    marginTop: 2,
  },
  modalCloseIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moodsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
  },
  moodOption: {
    width: '31%',
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  moodOptionEmoji: {
    fontSize: 26,
  },
  moodOptionLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  clearMoodBtn: {
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  clearMoodText: {
    fontSize: 13,
    fontWeight: '600',
  },
  photoModalCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 5,
  },
  photoModalTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  photoModalSub: {
    fontSize: 12,
    marginTop: 2,
  },
  photoPreviewWrapper: {
    width: '100%',
    height: 220,
    borderRadius: 14,
    overflow: 'hidden',
  },
  photoPreviewImg: {
    width: '100%',
    height: '100%',
  },
  photoEntryText: {
    fontSize: 14,
    lineHeight: 20,
    fontStyle: 'italic',
  },
  photoInputBox: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  photoInputLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  photoTextInput: {
    fontSize: 13,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  photoInputActions: {
    flexDirection: 'row',
    gap: 8,
  },
  photoSubmitBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 8,
  },
  photoSubmitBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  photoCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoCancelBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  photoUploadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    marginVertical: 4,
  },
  photoUploadingText: {
    fontSize: 13,
    fontWeight: '600',
  },
  photoActionGallery: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  photoActionGalleryText: {
    fontSize: 13,
    fontWeight: '700',
  },
  photoModalActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'flex-end',
    marginTop: 4,
  },
  photoActionDanger: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  photoActionDangerText: {
    color: '#EF4444',
    fontSize: 13,
    fontWeight: '600',
  },
  photoActionPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  photoActionPrimaryText: {
    fontSize: 13,
    fontWeight: '600',
  },
  photoActionDone: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 10,
  },
  photoActionDoneText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
