import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet
} from 'react-native';
import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { pad2, parseYMD, ymd, today0 } from '../utils/constants';

export const DatePickerModal = ({
  visible,
  title = 'Select Date',
  initialDate,
  onSelect,
  onClose,
  allowClear = true
}) => {
  const { colors } = useApp();

  const [viewDate, setViewDate] = useState(() => {
    if (initialDate) {
      const d = parseYMD(initialDate);
      if (d) return d;
    }
    return today0();
  });

  useEffect(() => {
    if (visible && initialDate) {
      const d = parseYMD(initialDate);
      if (d) setViewDate(d);
    }
  }, [visible, initialDate]);

  const selectedYMD = useMemo(() => {
    if (!initialDate) return '';
    if (typeof initialDate === 'string') return initialDate.trim();
    if (initialDate instanceof Date) return ymd(initialDate);
    return '';
  }, [initialDate]);

  const todayStr = useMemo(() => ymd(today0()), []);

  const changeMonth = (delta) => {
    setViewDate(prev => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const calendarGrid = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const firstDayOfMonth = new Date(year, month, 1);
    const startDayOfWeek = firstDayOfMonth.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const grid = [];
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      grid.push({
        date: new Date(year, month - 1, daysInPrevMonth - i),
        isCurrentMonth: false
      });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      grid.push({
        date: new Date(year, month, d),
        isCurrentMonth: true
      });
    }
    const remaining = (7 - (grid.length % 7)) % 7;
    for (let d = 1; d <= remaining; d++) {
      grid.push({
        date: new Date(year, month + 1, d),
        isCurrentMonth: false
      });
    }
    return grid;
  }, [viewDate]);

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: colors.panel, borderColor: colors.line }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.line }]}>
            <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <X size={18} color={colors.ink} />
            </TouchableOpacity>
          </View>

          {/* Month / Year Navigator */}
          <View style={styles.navRow}>
            <TouchableOpacity
              style={[styles.navBtn, { backgroundColor: colors.soft }]}
              onPress={() => changeMonth(-1)}
            >
              <ChevronLeft size={16} color={colors.ink} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setViewDate(today0())}
              style={[styles.monthLabelPill, { backgroundColor: colors.soft }]}
            >
              <Text style={[styles.monthLabel, { color: colors.ink }]}>
                {viewDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.navBtn, { backgroundColor: colors.soft }]}
              onPress={() => changeMonth(1)}
            >
              <ChevronRight size={16} color={colors.ink} />
            </TouchableOpacity>
          </View>

          {/* Weekday Labels */}
          <View style={styles.weekRow}>
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((w, idx) => (
              <Text key={idx} style={[styles.weekLabel, { color: colors.muted }]}>
                {w}
              </Text>
            ))}
          </View>

          {/* Day Grid */}
          <View style={styles.grid}>
            {calendarGrid.map((item, index) => {
              const dateStr = ymd(item.date);
              const isSelected = selectedYMD === dateStr;
              const isToday = todayStr === dateStr;

              return (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.dayCell,
                    isSelected && { backgroundColor: colors.accent, borderRadius: 20 },
                    !isSelected && isToday && { borderWidth: 1, borderColor: colors.accent, borderRadius: 20 }
                  ]}
                  onPress={() => {
                    onSelect(dateStr);
                    onClose();
                  }}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.dayText,
                      { color: item.isCurrentMonth ? colors.ink : colors.muted },
                      isSelected && { color: colors.accentInk, fontWeight: '700' },
                      isToday && !isSelected && { color: colors.accent, fontWeight: '700' },
                      !item.isCurrentMonth && { opacity: 0.35 }
                    ]}
                  >
                    {item.date.getDate()}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Quick Actions Footer */}
          <View style={[styles.footer, { borderTopColor: colors.line }]}>
            {allowClear && (
              <TouchableOpacity
                onPress={() => {
                  onSelect('');
                  onClose();
                }}
                style={[styles.actionBtn, { backgroundColor: colors.soft }]}
              >
                <Text style={{ color: colors.danger, fontSize: 13, fontWeight: '600' }}>Clear date</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={() => {
                onSelect(todayStr);
                onClose();
              }}
              style={[styles.actionBtn, { backgroundColor: colors.accent }]}
            >
              <Text style={{ color: colors.accentInk, fontSize: 13, fontWeight: '700' }}>Today</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabelPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  monthLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 12,
    paddingBottom: 6,
  },
  weekLabel: {
    width: 38,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    paddingBottom: 14,
  },
  dayCell: {
    width: '14.28%',
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },
  dayText: {
    fontSize: 13,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  actionBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
});
