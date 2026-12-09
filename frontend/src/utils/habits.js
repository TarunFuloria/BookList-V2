import { uid, ymd, parseYMD, today0 } from './constants';

export const HB_ICONS = [
  ['Health & mind', [
    ['✅', 'Done'], ['💧', 'Water'], ['🏃', 'Run'], ['🏋️', 'Gym'],
    ['🧘', 'Meditate'], ['🚶', 'Walk'], ['🥗', 'Eat healthy'], ['🍎', 'Fruit'],
    ['🛏️', 'Sleep'], ['💊', 'Vitamins'], ['🌅', 'Early rise'], ['🙏', 'Gratitude'],
    ['🧠', 'Learn'], ['📖', 'Read'], ['📵', 'No phone'], ['🌱', 'Grow']
  ]],
  ['Social & content', [
    ['💼', 'LinkedIn post'], ['📸', 'Instagram post'], ['▶️', 'YouTube video'], ['🎬', 'Reel / short'],
    ['🎥', 'Record video'], ['🎙️', 'Podcast'], ['✍️', 'Write a post'], ['💬', 'Reply to comments'],
    ['📱', 'Social media'], ['🤳', 'Story'], ['🧵', 'Thread'], ['📰', 'Newsletter']
  ]],
  ['Marketing', [
    ['📣', 'Campaign'], ['📈', 'Growth'], ['📊', 'Analytics'], ['🎯', 'Target'],
    ['💡', 'Ideas'], ['📧', 'Email outreach'], ['🧲', 'Leads'], ['🛒', 'Sales'],
    ['🔍', 'SEO / research'], ['🎨', 'Design'], ['🏷️', 'Offer'], ['📢', 'Promote']
  ]],
  ['Meetings', [
    ['📅', 'Calendar'], ['🤝', 'Meeting'], ['👥', 'Team'], ['📞', 'Call'],
    ['💻', 'Online meeting'], ['🗣️', 'Speak'], ['🗓️', 'Plan the week'], ['⏰', 'On time']
  ]],
  ['Business', [
    ['💰', 'Money'], ['💵', 'Collect payment'], ['🧾', 'Invoices'], ['🏢', 'Office'],
    ['📋', 'Checklist'], ['📝', 'Notes'], ['🚀', 'Launch'], ['🏆', 'Win'],
    ['🎓', 'Coaching'], ['🔑', 'Key task'], ['📦', 'Delivery'], ['⚙️', 'Systems']
  ]]
];

export const HB_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const hbDow = (d) => (d.getDay() + 6) % 7; // Monday = 0

export const hbMonday = (offset = 0) => {
  const d = today0();
  d.setDate(d.getDate() - hbDow(d) + offset * 7);
  return d;
};

export const hbAdd = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

const clip = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function hbNorm(v) {
  const todayStr = ymd(today0());
  const rawHabits = Array.isArray(v && v.habits) ? v.habits : [];
  const habits = rawHabits.slice(0, 60).map(h => {
    const cleanDays = Array.isArray(h && h.days)
      ? [...new Set(h.days.filter(n => Number.isInteger(n) && n >= 0 && n < 7))].sort((a, b) => a - b)
      : [0, 1, 2, 3, 4, 5, 6];
    return {
      id: clip(h && h.id, 30) || uid(),
      name: clip(h && h.name, 60) || 'Habit',
      emoji: clip(h && h.emoji, 16) || '✅',
      days: cleanDays.length ? cleanDays : [0, 1, 2, 3, 4, 5, 6],
      created: parseYMD(h && h.created) ? h.created : todayStr
    };
  });

  const ids = new Set(habits.map(h => h.id));
  const log = {};
  if (v && v.log && typeof v.log === 'object') {
    for (const [k, arr] of Object.entries(v.log)) {
      if (!parseYMD(k) || !Array.isArray(arr)) continue;
      const keep = [...new Set(arr.filter(id => ids.has(id)))];
      if (keep.length) log[k] = keep;
    }
  }
  return { habits, log };
}

export const hbDone = (data, h, key) => ((data?.log?.[key]) || []).includes(h.id);

/* A habit counts on a day if that weekday is scheduled and the habit existed by then */
export const hbDue = (h, d) => h.days.includes(hbDow(d)) && ymd(d) >= h.created;

export function hbStats(data, monday) {
  const t = today0();
  const days = Array.from({ length: 7 }, (_, i) => hbAdd(monday, i));
  const habits = data?.habits || [];
  let due = 0;
  let done = 0;

  const perDay = days.map(d => {
    if (d > t) return null;
    let dd = 0;
    let dn = 0;
    habits.forEach(h => {
      if (hbDue(h, d)) {
        dd++;
        if (hbDone(data, h, ymd(d))) dn++;
      }
    });
    due += dd;
    done += dn;
    return dd ? { due: dd, done: dn } : null;
  });

  return {
    due,
    done,
    pct: due ? Math.round((done / due) * 100) : null,
    perDay,
    days
  };
}

export function hbStreak(data, h) {
  let d = today0();
  let n = 0;
  if (hbDue(h, d) && !hbDone(data, h, ymd(d))) {
    d = hbAdd(d, -1); // today still open: count from yesterday
  }
  for (let i = 0; i < 800; i++, d = hbAdd(d, -1)) {
    if (ymd(d) < h.created) break;
    if (!h.days.includes(hbDow(d))) continue;
    if (hbDone(data, h, ymd(d))) n++;
    else break;
  }
  return n;
}

export const hbFmtRange = (m) => {
  const e = hbAdd(m, 6);
  const mo = d => d.toLocaleDateString(undefined, { month: 'short' });
  return m.getMonth() === e.getMonth()
    ? `${m.getDate()}–${e.getDate()} ${mo(e)}`
    : `${m.getDate()} ${mo(m)} – ${e.getDate()} ${mo(e)}`;
};

export const parseHabitInput = (rawName) => {
  const trimmed = clip(rawName, 60);
  if (!trimmed) return null;
  const emo = /^(\p{Extended_Pictographic}️?)\s*(.+)$/u.exec(trimmed);
  return {
    id: uid(),
    name: emo ? emo[2].trim().slice(0, 60) : trimmed,
    emoji: emo ? emo[1] : '✅',
    days: [0, 1, 2, 3, 4, 5, 6],
    created: ymd(today0())
  };
};
