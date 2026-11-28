// Bookmarks Utilities & Helpers (start.me style)

export const BM_COLORS = {
  "": "",
  blue: "#2F6FDB",
  teal: "#138A92",
  green: "#1E8A55",
  amber: "#C98A0B",
  red: "#C2362F",
  pink: "#C2457E",
  purple: "#7A4CC2",
  grey: "#6B7270"
};

export const FAV_TINTS = [
  "#2F6FDB",
  "#138A92",
  "#1E8A55",
  "#C98A0B",
  "#C2362F",
  "#C2457E",
  "#7A4CC2",
  "#4B5563"
];

export function normUrl(u) {
  u = String(u || "").trim().replace(/[.,;]+$/, "");
  if (!u) return "";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u.replace(/^\/+/, "");
  try {
    const x = new URL(u);
    if (!/^(https?|mailto):$/.test(x.protocol)) return "";
    if (x.protocol !== "mailto:" && !x.hostname.includes(".") && x.hostname !== "localhost") return "";
    return x.href;
  } catch {
    return "";
  }
}

export function linkKind(u) {
  let x;
  try {
    x = new URL(u);
  } catch {
    return null;
  }
  const h = x.hostname.replace(/^www\./, "");
  const p = x.pathname;
  if (x.protocol === "mailto:") return { c: "#6B7270", l: "@", n: x.pathname };
  if (h === "docs.google.com") {
    if (p.startsWith("/document")) return { c: "#2F6FDB", l: "D", n: "Google Doc" };
    if (p.startsWith("/spreadsheets")) return { c: "#1E8E3E", l: "S", n: "Google Sheet" };
    if (p.startsWith("/presentation")) return { c: "#E8A100", l: "P", n: "Google Slides" };
    if (p.startsWith("/forms")) return { c: "#7248B9", l: "F", n: "Google Form" };
  }
  if (h === "forms.gle") return { c: "#7248B9", l: "F", n: "Google Form" };
  if (h === "drive.google.com") return { c: "#1FA463", l: "Dr", n: "Google Drive" };
  return null;
}

export const hostOf = (u) => {
  try {
    const x = new URL(u);
    return x.protocol === "mailto:" ? x.pathname : x.hostname.replace(/^www\./, "");
  } catch {
    return u || "";
  }
};

export function autoTitle(u) {
  const k = linkKind(u);
  if (k) return k.n;
  try {
    const x = new URL(u);
    const h = hostOf(u);
    let seg = x.pathname.split("/").filter(Boolean).pop() || "";
    try {
      seg = decodeURIComponent(seg);
    } catch {}
    seg = seg.replace(/\.(html?|php|aspx?)$/i, "").replace(/[-_+]+/g, " ").trim();
    if (seg && seg.length <= 40 && /[a-z]{3}/i.test(seg) && !/\d{5,}|[A-Za-z0-9]{18,}/.test(seg)) {
      return `${seg[0].toUpperCase()}${seg.slice(1)} · ${h}`;
    }
    return h;
  } catch {
    return u || "";
  }
}

export function parseLinks(text) {
  const out = [];
  for (const line of String(text || "").split(/\n+/)) {
    const md = [...line.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)];
    if (md.length) {
      md.forEach(m => out.push({ title: m[1], url: m[2] }));
      continue;
    }
    const urls = line.match(/(?:https?:\/\/|www\.)[^\s<>"']+|mailto:[^\s<>"']+/gi) || [];
    if (!urls.length) {
      const t = line.trim();
      if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(t)) {
        out.push({ title: "", url: t });
      }
      continue;
    }
    if (urls.length === 1) {
      out.push({
        title: line.replace(urls[0], " ").replace(/^[\s|:–—•*-]+|[\s|:–—•*-]+$/g, "").trim(),
        url: urls[0]
      });
    } else {
      urls.forEach(u => out.push({ title: "", url: u }));
    }
  }
  return out.map(x => {
    const url = normUrl(x.url);
    return {
      id: 'l_' + Math.random().toString(36).slice(2, 10),
      url,
      title: String(x.title || '').slice(0, 120) || (url ? autoTitle(url) : "")
    };
  }).filter(x => x.url);
}

export function starterBookmarks() {
  const pid = 'p_' + Math.random().toString(36).slice(2, 10);
  const wid = 'w_' + Math.random().toString(36).slice(2, 10);
  return {
    pages: [{
      id: pid,
      name: "Start page",
      widgets: [{
        id: wid,
        title: "Quick links",
        color: "",
        collapsed: false,
        links: []
      }]
    }],
    active: pid,
    shared: {}
  };
}

export function normBookmarks(v) {
  if (!v || typeof v !== 'object') return starterBookmarks();
  const pages = (Array.isArray(v.pages) ? v.pages : []).slice(0, 50).map(p => {
    if (!p) return null;
    if (p.ref && typeof p.ref === 'string') {
      return {
        id: String(p.id || 'p_' + Math.random().toString(36).slice(2, 10)),
        ref: p.ref,
        name: String(p.name || 'Shared page').slice(0, 60)
      };
    }
    return {
      id: String(p.id || 'p_' + Math.random().toString(36).slice(2, 10)),
      name: String(p.name || 'Untitled').slice(0, 60),
      widgets: (Array.isArray(p.widgets) ? p.widgets : []).slice(0, 100).map(w => ({
        id: String(w?.id || 'w_' + Math.random().toString(36).slice(2, 10)),
        title: String(w?.title || 'Untitled').slice(0, 60),
        color: w?.color in BM_COLORS ? w.color : "",
        collapsed: Boolean(w?.collapsed),
        links: (Array.isArray(w?.links) ? w.links : []).slice(0, 400).map(l => ({
          id: String(l?.id || 'l_' + Math.random().toString(36).slice(2, 10)),
          title: String(l?.title || '').slice(0, 120),
          url: normUrl(String(l?.url || '').slice(0, 2000))
        })).filter(l => l.url)
      }))
    };
  }).filter(Boolean);

  if (!pages.length) return starterBookmarks();
  const active = typeof v.active === 'string' && pages.some(p => p.id === v.active)
    ? v.active
    : pages[0].id;

  return {
    pages,
    active,
    shared: v.shared && typeof v.shared === 'object' ? v.shared : {}
  };
}
