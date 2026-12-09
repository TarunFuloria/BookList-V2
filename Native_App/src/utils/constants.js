export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const MOODS = [
  ["😄", "Great"],
  ["🙂", "Good"],
  ["😌", "Calm"],
  ["🙏", "Grateful"],
  ["🥳", "Celebrating"],
  ["😐", "Okay"],
  ["😴", "Tired"],
  ["😔", "Low"],
  ["😢", "Sad"],
  ["😠", "Angry"],
  ["😰", "Stressed"],
  ["🤒", "Unwell"]
];

export const moodName = (emoji) => {
  const found = MOODS.find(m => m[0] === emoji);
  return found ? found[1] : '';
};

export const PLANS = ["Lead", "Boardroom", "QBR", "FT 1", "FT 2", "FT 3", "FT Continuity", "Alumni"];
export const SESSION_TYPES = ["Session", "MoM", "Review", "Call"];

export const LABELS = {
  bleeding: {
    name: "Bleeding",
    stage: "Safety",
    avatar: "The Firefighter",
    color: "#E5735F",
    keywords: ["Cash Flow", "No Leads", "Chaos"]
  },
  slipping: {
    name: "Slipping",
    stage: "Structure",
    avatar: "The Hamster",
    color: "#F0B23C",
    keywords: ["Low Conversion", "Low Margin"]
  },
  stable: {
    name: "Stable",
    stage: "Scale",
    avatar: "The Sleeping Giant",
    color: "#4CC3CF",
    keywords: ["No Rhythm", "No Marketing", "Extra Capacity"]
  },
  leading: {
    name: "Leading",
    stage: "Speed",
    avatar: "The Rocket",
    color: "#4FB394",
    keywords: ["AI", "Automation", "Apps & Dashboards"]
  }
};

export const pad2 = (n) => String(n).padStart(2, '0');
export const mmdd = (d) => `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const ymd = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const monLabel = (d) => d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
export const JPROMPT = "Health / Family / Work";
export const jHas = (e) => !!(e && ((e.t && e.t.trim()) || e.img || e.mood));

export const parseYMD = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || "");
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
};

export const today0 = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

export function addMonths(d, n) {
  const y = d.getFullYear(), m = d.getMonth() + n, last = new Date(y, m + 1, 0).getDate();
  return new Date(y, m, Math.min(d.getDate(), last));
}

export const fmtDate = (v) => {
  const d = parseYMD(v);
  return d ? d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
};

export function timeLeft(end) {
  const e = parseYMD(end);
  if (!e) return null;
  const t = today0(), days = Math.round((e - t) / 864e5);
  const [a, b] = days >= 0 ? [t, e] : [e, t];
  let m = 0;
  while (addMonths(a, m + 1) <= b) m++;
  const d = Math.round((b - addMonths(a, m)) / 864e5);
  const span = [m ? `${m} month${m > 1 ? "s" : ""}` : "", d || !m ? `${d} day${d === 1 ? "" : "s"}` : ""].filter(Boolean).join(" ");
  const label = days === 0 ? "Expires today" : days > 0 ? `${span} left` : `Expired ${span} ago`;
  return { days, label, status: days < 0 ? "expired" : days <= 30 ? "soon" : "ok" };
}

export const nextFollowUp = (m) =>
  (m?.followUps || []).filter(f => !f.done && f.date).sort((x, y) => x.date.localeCompare(y.date))[0] || null;

export function dueInfo(f) {
  if (!f) return null;
  const d = Math.round((parseYMD(f.date) - today0()) / 864e5);
  return {
    label: d === 0 ? "Follow up today" : d < 0 ? `Follow-up overdue · ${fmtDate(f.date)}` : `Follow up ${fmtDate(f.date)}`,
    status: d < 0 ? "expired" : d === 0 ? "soon" : "ok",
    days: d
  };
}

export const crmMatches = (member, filter) => {
  if (!filter) return true;
  const tl = timeLeft(member?.end);
  const nf = nextFollowUp(member);

  if (typeof filter === 'string') {
    if (filter === 'all') return true;
    if (filter === 'expiring') return tl && tl.days >= 0 && tl.days <= 30;
    if (filter === 'expired') return tl && tl.days < 0;
    if (filter === 'due') return nf && nf.date <= ymd(today0());
    if (filter === 'none') return !member?.label;
    if (PLANS.includes(filter)) return member?.plan === filter;
    if (LABELS[filter]) return member?.label === filter;
    return true;
  }

  if (filter.kind === 'expiring') return tl && tl.days >= 0 && tl.days <= 30;
  if (filter.kind === 'expired') return tl && tl.days < 0;
  if (filter.kind === 'due') return nf && nf.date <= ymd(today0());
  if (filter.kind === 'plan') return member?.plan === filter.plan;
  if (filter.kind === 'label') return filter.label === 'none' ? !member?.label : member?.label === filter.label;
  return true;
};

export const waLink = (mobile) => {
  let d = (mobile || '').replace(/\D/g, '');
  if (d.length === 10) d = '91' + d;
  return d.length >= 11 ? `https://wa.me/${d}` : '';
};

export function normLinkedIn(v) {
  v = String(v || '').slice(0, 300).trim();
  if (!v) return '';
  if (!/^https?:\/\//i.test(v)) v = 'https://' + v.replace(/^\/+/, '');
  try {
    const u = new URL(v);
    if (!/(^|\.)linkedin\.com$/i.test(u.hostname) || u.username || u.password) return '';
    u.protocol = 'https:';
    return u.toString();
  } catch {
    return '';
  }
}

export const starterBoard = () => ({
  lists: [],
  activeId: null,
  notes: [],
  activeNoteId: null,
  tab: "lists",
  updatedAt: Date.now()
});

export const resolvePhotoUrl = (photo) => {
  if (!photo || typeof photo !== 'string') return null;
  let p = photo.trim();
  if (!p || p === 'null' || p === 'undefined') return null;
  if (p.startsWith('data:image/')) {
    // Strip whitespace/newlines which cause React Native Android image decoder failures
    return p.replace(/\s+/g, '');
  }
  if (p.startsWith('http://') || p.startsWith('https://')) {
    return p;
  }
  if (p.startsWith('/')) {
    return `https://mydeepwork.in${p}`;
  }
  return `https://mydeepwork.in/${p}`;
};

