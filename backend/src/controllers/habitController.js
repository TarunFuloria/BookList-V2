import crypto from 'crypto';
import { Habit } from '../models/Habit.js';

export const MAX_HABITS = 60;
const DEFAULT_DAYS = [0, 1, 2, 3, 4, 5, 6];

export const isValidYmd = (value) => {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day);
  return (
    dt.getFullYear() === year &&
    dt.getMonth() === month - 1 &&
    dt.getDate() === day
  );
};

const todayYmd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const clipStr = (value, maxLen) => (typeof value === 'string' ? value.trim().slice(0, maxLen) : '');

export const normalizeHabitItem = (raw = {}, fallbackDate = todayYmd()) => {
  const id = clipStr(raw?.id, 30) || ('hb_' + crypto.randomBytes(6).toString('hex'));
  const name = clipStr(raw?.name, 60) || 'Habit';
  const emoji = clipStr(raw?.emoji, 16) || '✅';
  const rawDays = Array.isArray(raw?.days) ? raw.days : DEFAULT_DAYS;
  const cleanDays = [...new Set(rawDays.filter(n => Number.isInteger(n) && n >= 0 && n < 7))].sort((a, b) => a - b);
  const days = cleanDays.length ? cleanDays : [...DEFAULT_DAYS];
  const created = isValidYmd(raw?.created) ? raw.created.trim() : fallbackDate;

  return { id, name, emoji, days, created };
};

export const normalizeHabitData = (payload = {}) => {
  const fallbackDate = todayYmd();
  const rawHabits = Array.isArray(payload?.habits) ? payload.habits.slice(0, MAX_HABITS) : [];
  const seenIds = new Set();
  const habits = [];

  for (const item of rawHabits) {
    const normalized = normalizeHabitItem(item, fallbackDate);
    if (seenIds.has(normalized.id)) continue;
    seenIds.add(normalized.id);
    habits.push(normalized);
  }

  const validIds = new Set(habits.map(h => h.id));
  const rawLog = payload?.log instanceof Map
    ? Object.fromEntries(payload.log)
    : (payload?.log && typeof payload.log === 'object' ? payload.log : {});

  const log = {};
  for (const [dateKey, arr] of Object.entries(rawLog)) {
    if (!isValidYmd(dateKey) || !Array.isArray(arr)) continue;
    const keep = [...new Set(arr.map(x => String(x || '').trim()).filter(id => validIds.has(id)))];
    if (keep.length > 0) {
      log[dateKey] = keep;
    }
  }

  return { habits, log };
};

export const getHabits = async (req, res) => {
  try {
    const doc = await Habit.findOne({ userId: req.user._id }).lean();
    const data = normalizeHabitData(doc || {});
    res.json({
      success: true,
      data
    });
  } catch (err) {
    console.error('getHabits error:', err);
    res.status(500).json({ message: 'Failed to load habits.' });
  }
};

export const saveHabits = async (req, res) => {
  try {
    const { habits, log } = req.body || {};
    if (!Array.isArray(habits)) {
      return res.status(400).json({ message: 'Habits must be an array.' });
    }

    const normalized = normalizeHabitData({ habits, log });

    const updated = await Habit.findOneAndUpdate(
      { userId: req.user._id },
      {
        userId: req.user._id,
        habits: normalized.habits,
        log: normalized.log
      },
      { upsert: true, new: true }
    ).lean();

    res.json({
      success: true,
      data: normalizeHabitData(updated)
    });
  } catch (err) {
    console.error('saveHabits error:', err);
    res.status(500).json({ message: 'Failed to save habits.' });
  }
};

export const toggleHabitTick = async (req, res) => {
  try {
    const habitId = clipStr(req.body?.habitId, 30);
    const day = clipStr(req.body?.day, 10);

    if (!habitId || !isValidYmd(day)) {
      return res.status(400).json({ message: 'Valid habitId and YYYY-MM-DD day are required.' });
    }

    const doc = await Habit.findOne({ userId: req.user._id });
    if (!doc || !doc.habits.some(h => h.id === habitId)) {
      return res.status(404).json({ message: 'Habit not found.' });
    }

    const current = (doc.log && typeof doc.log.get === 'function'
      ? doc.log.get(day)
      : doc.log?.[day]) || [];
    const nextArr = current.includes(habitId)
      ? current.filter(id => id !== habitId)
      : [...current, habitId];

    if (typeof doc.log?.set === 'function') {
      if (nextArr.length > 0) doc.log.set(day, nextArr);
      else doc.log.delete(day);
    } else {
      if (!doc.log) doc.log = {};
      if (nextArr.length > 0) doc.log[day] = nextArr;
      else delete doc.log[day];
    }

    doc.markModified('log');
    await doc.save();

    res.json({
      success: true,
      data: normalizeHabitData(doc.toObject())
    });
  } catch (err) {
    console.error('toggleHabitTick error:', err);
    res.status(500).json({ message: 'Failed to update habit completion.' });
  }
};
