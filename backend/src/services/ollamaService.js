import { Ollama } from 'ollama';
import mongoose from 'mongoose';
import { List } from '../models/List.js';
import { Note } from '../models/Note.js';
import { CrmMember } from '../models/CrmMember.js';
import { JournalYear } from '../models/Journal.js';
import { User } from '../models/User.js';
import { Backup } from '../models/Backup.js';
import { AuditLog } from '../models/AuditLog.js';
import { Config } from '../models/Config.js';

const OLLAMA_HOST = process.env.OLLAMA_HOST || 'http://127.0.0.1:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama3.2';
const OLLAMA_NUM_CTX = parseInt(process.env.OLLAMA_NUM_CTX || '4096', 10);

const ollama = new Ollama({ host: OLLAMA_HOST });

// Built-in MyDeepwork knowledge base (FAQs, shortcuts, system guides)
export const SYSTEM_FAQS = [
  {
    topic: 'overview',
    question: 'What is MyDeepwork / BookList?',
    answer: 'MyDeepwork is a privacy-first personal productivity operating system featuring Lists & Tasks with voice/audio, Rich Notes with an embedded freehand Ink sketch canvas, a 365-day Daily Reflection Journal, and an integrated CRM member pipeline with renewal tracking.'
  },
  {
    topic: 'lists',
    question: 'How do Lists, Tasks, and Voice/Audio Todos work?',
    answer: 'You can create multiple lists, star important tasks, drag and drop to reorder tasks using SortableJS, tap the microphone to dictate tasks hands-free using speech recognition, or record and attach audio clips directly to any todo item. Completed items can be collapsed or cleaned with one tap.'
  },
  {
    topic: 'notes',
    question: 'How do Notes and Ink Drawing work?',
    answer: 'Notes support rich text formatting (bold, italic, colors, headings, checklists, code blocks, quotes). You can also insert an interactive Ink sketch block that gives you a full digital drawing canvas with Pen, Marker, Highlighter, Eraser, Selection Lasso, and Ruler. Sketches can be exported as high-resolution PNGs.'
  },
  {
    topic: 'journal',
    question: 'How does the Daily Journal work?',
    answer: 'The Journal provides a 365-day year grid visualization. Each day allows you to record your mood, a daily thought or reflection (up to 300 characters), and an optional memory photo. You can easily navigate between past years and review your habit consistency.'
  },
  {
    topic: 'crm',
    question: 'How does the CRM Pipeline work and who can access it?',
    answer: 'The CRM manages members across pipeline stages (Lead, Boardroom, QBR, FT 1, FT 2, FT 3, FT Continuity, Alumni). It tracks renewal dates, health labels (The Firefighter / Bleeding · Safety, The Hamster / Slipping · Structure, The Sleeping Giant / Stable · Scale, The Rocket / Leading · Speed, and No label), follow-ups, and session minutes of meeting (MoM). Access is restricted to Administrators and users explicitly granted CRM access.'
  },
  {
    topic: 'sharing',
    question: 'How does Collaboration & Sharing work?',
    answer: 'Lists and notes can be shared via secret share links (/s/:sid). You can choose between "Can edit" or "View only" permissions. When multiple users open a shared item, changes sync live via Server-Sent Events (SSE), and a presence indicator shows who is viewing or editing.'
  },
  {
    topic: 'sessions',
    question: 'How do Multi-Device Sessions and Remote Logout work?',
    answer: 'MyDeepwork tracks all active browser and device sessions with accurate IP and device detection. In the sidebar under "Active Devices & Sessions", you can see every device logged into your account and terminate remote sessions instantly. Changing or resetting your password automatically terminates all other sessions.'
  },
  {
    topic: 'passwords',
    question: 'How does Password/PIN Reset and OTP verification work?',
    answer: 'Users registered with a recovery email receive a secure 6-digit one-time password (OTP) delivered via the configured SMTP service. Users without an email can submit a Reset Query directly to the Administrator from the sign-in screen.'
  },
  {
    topic: 'privacy',
    question: 'What is the Privacy Policy and DPDP Act 2023 compliance?',
    answer: 'MyDeepwork strictly complies with the Digital Personal Data Protection (DPDP) Act 2023. User data is never sold, shared with third parties, or used for ad targeting. All session tokens are cryptographically secured with SHA-256 / JWT token versioning.'
  },
  {
    topic: 'admin',
    question: 'What administrative features exist?',
    answer: 'Admins can manage team accounts, toggle CRM permissions, configure automated daily database backups (capped at 5 rotating snapshots), inspect and revert actions in the 200-item reversible activity log, and configure SMTP credentials for system emails.'
  }
];

// CRM Labels definitions mapping avatars, health stages, and database keys
export const CRM_LABELS_MAP = {
  bleeding: {
    avatar: 'The Firefighter',
    name: 'Bleeding',
    stage: 'Safety',
    aliases: ['the firefighter', 'firefighter', 'fire fighter', 'bleeding', 'safety']
  },
  slipping: {
    avatar: 'The Hamster',
    name: 'Slipping',
    stage: 'Structure',
    aliases: ['the hamster', 'hamster', 'slipping', 'structure']
  },
  stable: {
    avatar: 'The Sleeping Giant',
    name: 'Stable',
    stage: 'Scale',
    aliases: ['the sleeping giant', 'sleeping giant', 'stable', 'scale']
  },
  leading: {
    avatar: 'The Rocket',
    name: 'Leading',
    stage: 'Speed',
    aliases: ['the rocket', 'rocket', 'leading', 'speed']
  },
  none: {
    avatar: 'No label',
    name: 'No label',
    stage: 'Unassigned',
    aliases: ['no label', 'nolabel', 'unlabeled', 'none', 'without label', 'no-label', 'unassigned']
  }
};

export const CRM_PLANS_LIST = ['Lead', 'Boardroom', 'QBR', 'FT 1', 'FT 2', 'FT 3', 'FT Continuity', 'Alumni'];

/**
 * Normalizes input string to a valid CRM label key ('bleeding', 'slipping', 'stable', 'leading', 'none')
 */
export function normalizeCrmLabelKey(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.toLowerCase().trim();
  for (const [key, meta] of Object.entries(CRM_LABELS_MAP)) {
    if (key === s) return key;
    if (meta.avatar.toLowerCase() === s) return key;
    if (meta.name.toLowerCase() === s) return key;
    if (meta.stage.toLowerCase() === s) return key;
    if (meta.aliases.some(a => s.includes(a))) return key;
  }
  return null;
}

// Helper: Strip HTML tags for clean text extraction from notes
function stripHtml(html) {
  if (!html) return '';
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Check Ollama engine connectivity and model availability
 */
export async function getOllamaStatus() {
  try {
    const listRes = await ollama.list();
    const models = (listRes?.models || []).map(m => m.name || m.model);
    const hasDefaultModel = models.some(m => m.includes(OLLAMA_MODEL));

    return {
      connected: true,
      host: OLLAMA_HOST,
      model: OLLAMA_MODEL,
      hasDefaultModel,
      availableModels: models
    };
  } catch (err) {
    return {
      connected: false,
      host: OLLAMA_HOST,
      model: OLLAMA_MODEL,
      hasDefaultModel: false,
      availableModels: [],
      error: err.message || 'Ollama connection refused'
    };
  }
}

/**
 * Build tool definitions tailored to the authenticated user's access boundaries.
 */
function buildToolsForUser(user) {
  const hasCrmAccess = Boolean(user.role === 'admin' || user.crm);
  const isAdmin = Boolean(user.role === 'admin');

  const tools = [
    {
      type: 'function',
      function: {
        name: 'get_current_date',
        description: 'Get the exact current system date, time, day of the week, month, and year. Call this whenever answering time-sensitive questions, current date queries, or calculating relative dates like today, tomorrow, birthdays, or renewals.',
        parameters: { type: 'object', properties: {} }
      }
    },
    {
      type: 'function',
      function: {
        name: 'get_user_overview',
        description: 'Get total counts of user lists, open/done tasks, notes, journal entries, and active permissions.',
        parameters: { type: 'object', properties: {} }
      }
    },
    {
      type: 'function',
      function: {
        name: 'get_my_todos',
        description: "Get the authenticated user's tasks. Can filter by list name or status (open, done, starred).",
        parameters: {
          type: 'object',
          properties: {
            listName: { type: 'string', description: 'Optional list name to filter by' },
            status: { type: 'string', enum: ['open', 'done', 'starred', 'all'], description: 'Task status filter' },
            limit: { type: 'number', description: 'Maximum tasks to return (default: 20)' }
          }
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'get_my_notes',
        description: "Search or fetch summaries of the authenticated user's notes.",
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Optional search keyword to match in title or content' },
            limit: { type: 'number', description: 'Maximum notes to return (default: 6)' }
          }
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'get_my_journal',
        description: "Fetch recent daily journal reflections and moods for the authenticated user.",
        parameters: {
          type: 'object',
          properties: {
            year: { type: 'number', description: 'Year to retrieve (e.g. 2026)' },
            days: { type: 'number', description: 'Number of recent days to return (default: 14)' }
          }
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'get_system_faqs',
        description: 'Look up authoritative answers about MyDeepwork features, shortcuts, privacy, or setup.',
        parameters: {
          type: 'object',
          properties: {
            topic: { type: 'string', description: 'Topic keyword e.g. "lists", "notes", "crm", "sessions", "privacy", "otp"' }
          }
        }
      }
    }
  ];

  // Group 2: CRM Tools (ONLY if granted CRM access)
  if (hasCrmAccess) {
    tools.push({
      type: 'function',
      function: {
        name: 'crm_get_dashboard',
        description: 'Get CRM summary: total members count, active count, expiring count, and full breakdown by plan and health label.',
        parameters: { type: 'object', properties: {} }
      }
    });

    tools.push({
      type: 'function',
      function: {
        name: 'crm_get_members_by_label',
        description: 'MANDATORY TOOL: Query CRM members by Health Label ("The Firefighter" / Bleeding · Safety, "The Hamster" / Slipping · Structure, "The Sleeping Giant" / Stable · Scale, "The Rocket" / Leading · Speed, or "No label" / Unassigned). Call this whenever user asks how many people or members have a label, or asks for people in "The Firefighter", "The Hamster", etc.',
        parameters: {
          type: 'object',
          properties: {
            label: {
              type: 'string',
              description: 'The label avatar or name: "The Firefighter", "The Hamster", "The Sleeping Giant", "The Rocket", "No label", "bleeding", "slipping", "stable", "leading", or "all"'
            }
          },
          required: ['label']
        }
      }
    });

    tools.push({
      type: 'function',
      function: {
        name: 'crm_get_members_by_plan',
        description: 'Query CRM members belonging to a specific pipeline stage: "Lead", "Boardroom", "QBR", "FT 1", "FT 2", "FT 3", "FT Continuity", or "Alumni". Call this whenever user asks how many people or members are in a plan.',
        parameters: {
          type: 'object',
          properties: {
            plan: {
              type: 'string',
              description: 'The pipeline stage name, e.g. "Lead", "Boardroom", "QBR", "FT 1", "FT 2", "FT 3", "FT Continuity", or "Alumni"'
            }
          },
          required: ['plan']
        }
      }
    });

    tools.push({
      type: 'function',
      function: {
        name: 'crm_get_expiring_members',
        description: 'List CRM members whose subscriptions or memberships expire within the next N days.',
        parameters: {
          type: 'object',
          properties: {
            daysAhead: { type: 'number', description: 'Days threshold ahead to look for expirations (default: 30)' }
          }
        }
      }
    });

    tools.push({
      type: 'function',
      function: {
        name: 'crm_get_followups',
        description: 'List CRM follow-up reminders that are due or overdue.',
        parameters: {
          type: 'object',
          properties: {
            status: { type: 'string', enum: ['pending', 'done', 'all'], description: 'Follow-up status filter' }
          }
        }
      }
    });

    tools.push({
      type: 'function',
      function: {
        name: 'crm_get_birthdays',
        description: 'MANDATORY TOOL: Query CRM members birthdays and Date of Birth (DOB). Always call this tool whenever the user asks about birthdays (today, tomorrow, in N days, upcoming), or asks follow-up questions like "who is the person?", "who is it?", "what is their name?", or "whose birthday?".',
        parameters: {
          type: 'object',
          properties: {
            filter: {
              type: 'string',
              enum: ['today', 'tomorrow', 'upcoming', 'all', 'month'],
              description: 'Filter scope: "today" (birthdays today), "tomorrow" (birthdays tomorrow), "upcoming" (within next N days), "month" (in a specific month), "all" (all members with DOB)'
            },
            daysAhead: {
              type: 'number',
              description: 'Number of days ahead to search for upcoming birthdays (default: 30)'
            },
            month: {
              type: 'number',
              description: 'Month number (1-12) if filter is "month"'
            },
            memberName: {
              type: 'string',
              description: 'Optional member name to check specific birthday/DOB'
            }
          }
        }
      }
    });

    tools.push({
      type: 'function',
      function: {
        name: 'crm_get_members',
        description: 'Search or view CRM member directory by name, mobile, email, or plan. DO NOT use this tool for birthdays or finding who has a birthday today/tomorrow/upcoming. Always use crm_get_birthdays for birthdays.',
        parameters: {
          type: 'object',
          properties: {
            search: { type: 'string', description: 'Name, phone, or keyword search' },
            limit: { type: 'number', description: 'Maximum members to return (default: 20)' }
          }
        }
      }
    });
  }

  // Group 3: Admin Tools (ONLY if Admin role)
  if (isAdmin) {
    tools.push({
      type: 'function',
      function: {
        name: 'admin_get_system_status',
        description: 'Administrator only: Get total team users count, backup snapshots status, and SMTP email configuration.',
        parameters: { type: 'object', properties: {} }
      }
    });
  }

  return tools;
}

/**
 * Parse member DOB in various standard formats (YYYY-MM-DD, DD/MM/YYYY, etc.)
 */
export function parseMemberDob(dobStr) {
  if (!dobStr || typeof dobStr !== 'string') return null;
  const trimmed = dobStr.trim();
  let match = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) {
    return {
      year: parseInt(match[1], 10),
      month: parseInt(match[2], 10),
      day: parseInt(match[3], 10)
    };
  }
  match = trimmed.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  if (match) {
    return {
      year: parseInt(match[3], 10),
      month: parseInt(match[2], 10),
      day: parseInt(match[1], 10)
    };
  }
  const d = new Date(trimmed);
  if (!isNaN(d.getTime())) {
    return {
      year: d.getFullYear(),
      month: d.getMonth() + 1,
      day: d.getDate()
    };
  }
  return null;
}

/**
 * Execute a tool call safely in the user's isolated context.
 */
async function executeTool(name, args, user) {
  const userId = user._id;
  const hasCrmAccess = Boolean(user.role === 'admin' || user.crm);
  const isAdmin = Boolean(user.role === 'admin');

  // Handle offline or uninitialized database (e.g. running unit tests or offline DB)
  if (name !== 'get_system_faqs' && name !== 'get_current_date' && mongoose.connection.readyState !== 1) {
    return {
      dbReady: false,
      message: 'Database connection is currently offline or uninitialized.',
      count: 0,
      todos: [],
      notes: [],
      entries: []
    };
  }

  switch (name) {
    case 'get_current_date': {
      const now = new Date();
      const year = now.getFullYear();
      const month = now.getMonth() + 1;
      const day = now.getDate();
      const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tYear = tomorrow.getFullYear();
      const tMonth = tomorrow.getMonth() + 1;
      const tDay = tomorrow.getDate();
      const tomorrowIso = `${tYear}-${String(tMonth).padStart(2, '0')}-${String(tDay).padStart(2, '0')}`;

      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);
      const yYear = yesterday.getFullYear();
      const yMonth = yesterday.getMonth() + 1;
      const yDay = yesterday.getDate();
      const yesterdayIso = `${yYear}-${String(yMonth).padStart(2, '0')}-${String(yDay).padStart(2, '0')}`;

      const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

      return {
        currentDate: isoDate,
        formatted: `${days[now.getDay()]}, ${months[now.getMonth()]} ${day}, ${year}`,
        year,
        month,
        monthName: months[now.getMonth()],
        day,
        dayOfWeek: days[now.getDay()],
        tomorrow: tomorrowIso,
        yesterday: yesterdayIso,
        time: now.toTimeString().split(' ')[0]
      };
    }

    case 'get_user_overview': {
      const lists = await List.find({ userId });
      const notesCount = await Note.countDocuments({ userId });
      const currentYear = new Date().getFullYear();
      const journalDoc = await JournalYear.findOne({ userId, year: currentYear });
      const journalCount = journalDoc ? Object.keys(journalDoc.entries || {}).length : 0;

      let totalTodos = 0;
      let openTodos = 0;
      let doneTodos = 0;
      let starredTodos = 0;

      for (const l of lists) {
        totalTodos += l.todos.length;
        for (const t of l.todos) {
          if (t.done) doneTodos++;
          else openTodos++;
          if (t.starred) starredTodos++;
        }
      }

      let crmMembersCount = null;
      if (hasCrmAccess) {
        crmMembersCount = await CrmMember.countDocuments({});
      }

      return {
        user: `@${user.username} (${user.name})`,
        role: user.role,
        hasCrmAccess,
        listsCount: lists.length,
        notesCount,
        todos: { total: totalTodos, open: openTodos, done: doneTodos, starred: starredTodos },
        journalEntriesThisYear: journalCount,
        crmMembersCount
      };
    }

    case 'get_my_todos': {
      const { listName, status = 'open', limit = 20 } = args || {};
      const query = { userId };
      if (listName) {
        query.name = new RegExp(listName.trim(), 'i');
      }

      const lists = await List.find(query);
      const results = [];

      for (const l of lists) {
        for (const t of l.todos) {
          if (status === 'open' && t.done) continue;
          if (status === 'done' && !t.done) continue;
          if (status === 'starred' && !t.starred) continue;

          results.push({
            id: t.id,
            text: t.text,
            done: t.done,
            starred: t.starred,
            listName: l.name,
            hasAudio: Boolean(t.audio)
          });

          if (results.length >= limit) break;
        }
        if (results.length >= limit) break;
      }

      return {
        count: results.length,
        filter: { status, listName: listName || 'all' },
        todos: results
      };
    }

    case 'get_my_notes': {
      const { query = '', limit = 6 } = args || {};
      const dbQuery = { userId };
      if (query.trim()) {
        const regex = new RegExp(query.trim(), 'i');
        dbQuery.$or = [{ title: regex }, { html: regex }];
      }

      const notes = await Note.find(dbQuery).sort({ updatedAt: -1 }).limit(limit);
      return {
        count: notes.length,
        notes: notes.map(n => ({
          id: n.id,
          title: n.title || 'Untitled Note',
          starred: n.starred,
          preview: stripHtml(n.html).slice(0, 180),
          isShared: Boolean(n.shared),
          updatedAt: n.updatedAt
        }))
      };
    }

    case 'get_my_journal': {
      const year = args.year || new Date().getFullYear();
      const days = Math.min(args.days || 14, 30);
      const doc = await JournalYear.findOne({ userId, year });

      if (!doc || !doc.entries) {
        return { year, entries: [], message: `No journal entries found for ${year}.` };
      }

      const rawEntries = [];
      const map = doc.entries instanceof Map ? Object.fromEntries(doc.entries) : doc.entries;

      for (const [dateKey, val] of Object.entries(map || {})) {
        if (val && (val.t || val.mood || val.img)) {
          rawEntries.push({
            date: `${year}-${dateKey}`,
            reflection: val.t || '',
            mood: val.mood || '',
            hasPhoto: Boolean(val.img)
          });
        }
      }

      rawEntries.sort((a, b) => b.date.localeCompare(a.date));
      return {
        year,
        count: rawEntries.slice(0, days).length,
        entries: rawEntries.slice(0, days)
      };
    }

    case 'get_system_faqs': {
      const topic = (args.topic || '').toLowerCase().trim();
      if (!topic) {
        return { faqs: SYSTEM_FAQS.map(f => ({ question: f.question, answer: f.answer })) };
      }
      const matched = SYSTEM_FAQS.filter(f =>
        f.topic.includes(topic) ||
        f.question.toLowerCase().includes(topic) ||
        f.answer.toLowerCase().includes(topic)
      );
      return {
        matchedCount: matched.length,
        faqs: matched.length ? matched : SYSTEM_FAQS.slice(0, 3)
      };
    }

    case 'crm_get_dashboard': {
      if (!hasCrmAccess) {
        return { error: 'Permission Denied: User does not have CRM access.' };
      }
      const members = await CrmMember.find({});
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      let active = 0;
      let expiring = 0;
      let expired = 0;
      let alumni = 0;
      const plans = {
        Lead: 0,
        Boardroom: 0,
        QBR: 0,
        'FT 1': 0,
        'FT 2': 0,
        'FT 3': 0,
        'FT Continuity': 0,
        Alumni: 0
      };
      const labels = {
        'The Firefighter (Bleeding · Safety)': 0,
        'The Hamster (Slipping · Structure)': 0,
        'The Sleeping Giant (Stable · Scale)': 0,
        'The Rocket (Leading · Speed)': 0,
        'No label (Unassigned)': 0
      };

      for (const m of members) {
        if (m.plan) {
          plans[m.plan] = (plans[m.plan] || 0) + 1;
        }

        const lbl = (m.label || '').toLowerCase().trim();
        if (lbl === 'bleeding') labels['The Firefighter (Bleeding · Safety)']++;
        else if (lbl === 'slipping') labels['The Hamster (Slipping · Structure)']++;
        else if (lbl === 'stable') labels['The Sleeping Giant (Stable · Scale)']++;
        else if (lbl === 'leading') labels['The Rocket (Leading · Speed)']++;
        else labels['No label (Unassigned)']++;

        if (m.plan === 'Alumni') {
          alumni++;
          continue;
        }
        if (!m.end) {
          active++;
          continue;
        }
        const end = new Date(m.end);
        end.setHours(0, 0, 0, 0);
        const diffDays = Math.round((end - today) / 86400000);
        if (diffDays < 0) expired++;
        else if (diffDays <= 30) expiring++;
        else active++;
      }

      return {
        totalMembers: members.length,
        status: { active, expiring, expired, alumni },
        plans,
        labels
      };
    }

    case 'crm_get_members_by_label': {
      if (!hasCrmAccess) {
        return { error: 'Permission Denied: User does not have CRM access.' };
      }
      const rawLabel = (args?.label || '').trim();
      const normalizedKey = normalizeCrmLabelKey(rawLabel) || 'bleeding';

      const query = {};
      if (normalizedKey === 'none') {
        query.$or = [{ label: '' }, { label: null }, { label: { $exists: false } }];
      } else if (normalizedKey !== 'all') {
        query.label = normalizedKey;
      }

      const members = await CrmMember.find(query).sort({ name: 1 });
      const meta = CRM_LABELS_MAP[normalizedKey] || { avatar: rawLabel, name: rawLabel, stage: 'Custom' };

      return {
        labelQueried: rawLabel,
        avatar: meta.avatar,
        stage: meta.stage,
        name: meta.name,
        count: members.length,
        summary: `There are exactly ${members.length} member(s) with label "${meta.avatar}" (${meta.name} · ${meta.stage}).`,
        members: members.map(m => ({
          name: m.name,
          plan: m.plan,
          mobile: m.mobile || '',
          email: m.email || '',
          endDate: m.end || '',
          dob: m.dob || ''
        }))
      };
    }

    case 'crm_get_members_by_plan': {
      if (!hasCrmAccess) {
        return { error: 'Permission Denied: User does not have CRM access.' };
      }
      const targetPlan = (args?.plan || '').trim();
      const regex = new RegExp(`^${targetPlan.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}$`, 'i');
      const members = await CrmMember.find({ plan: regex }).sort({ name: 1 });

      return {
        plan: targetPlan,
        count: members.length,
        summary: `There are exactly ${members.length} member(s) in plan "${targetPlan}".`,
        members: members.map(m => ({
          name: m.name,
          label: m.label || 'none',
          mobile: m.mobile || '',
          email: m.email || '',
          endDate: m.end || ''
        }))
      };
    }

    case 'crm_get_expiring_members': {
      if (!hasCrmAccess) {
        return { error: 'Permission Denied: User does not have CRM access.' };
      }
      const daysAhead = args.daysAhead || 30;
      const members = await CrmMember.find({ plan: { $ne: 'Alumni' }, end: { $ne: '' } });
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const expiringList = [];
      for (const m of members) {
        const end = new Date(m.end);
        end.setHours(0, 0, 0, 0);
        const diffDays = Math.round((end - today) / 86400000);
        if (diffDays >= 0 && diffDays <= daysAhead) {
          expiringList.push({
            name: m.name,
            plan: m.plan,
            endDate: m.end,
            daysLeft: diffDays,
            label: m.label || 'none',
            mobile: m.mobile || 'N/A'
          });
        }
      }

      expiringList.sort((a, b) => a.daysLeft - b.daysLeft);
      return {
        thresholdDays: daysAhead,
        count: expiringList.length,
        expiringMembers: expiringList
      };
    }

    case 'crm_get_followups': {
      if (!hasCrmAccess) {
        return { error: 'Permission Denied: User does not have CRM access.' };
      }
      const { status = 'pending' } = args || {};
      const members = await CrmMember.find({ 'followUps.0': { $exists: true } });
      const followUps = [];

      for (const m of members) {
        for (const fu of m.followUps || []) {
          if (status === 'pending' && fu.done) continue;
          if (status === 'done' && !fu.done) continue;
          followUps.push({
            memberName: m.name,
            date: fu.date,
            note: fu.note,
            done: fu.done,
            assignedBy: fu.byName || fu.by || 'Team'
          });
        }
      }

      followUps.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      return {
        count: followUps.length,
        filter: status,
        followUps: followUps.slice(0, 20)
      };
    }

    case 'crm_get_birthdays': {
      if (!hasCrmAccess) {
        return { error: 'Permission Denied: User does not have CRM access.' };
      }
      const filter = (args?.filter || 'upcoming').toLowerCase();
      const daysAhead = args?.daysAhead !== undefined ? Number(args.daysAhead) : 30;
      const targetMonth = args?.month ? Number(args.month) : null;
      const memberName = (args?.memberName || '').trim().toLowerCase();

      const members = await CrmMember.find({});
      const now = new Date();
      const currentYear = now.getFullYear();
      const todayAtMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      todayAtMidnight.setHours(0, 0, 0, 0);

      const results = [];

      for (const m of members) {
        if (!m.dob) continue;
        if (memberName && !m.name.toLowerCase().includes(memberName)) continue;

        const parsed = parseMemberDob(m.dob);
        if (!parsed) continue;

        let bdayDate = new Date(currentYear, parsed.month - 1, parsed.day);
        bdayDate.setHours(0, 0, 0, 0);
        let diffDays = Math.round((bdayDate - todayAtMidnight) / 86400000);
        let targetYear = currentYear;

        if (diffDays < 0) {
          bdayDate = new Date(currentYear + 1, parsed.month - 1, parsed.day);
          bdayDate.setHours(0, 0, 0, 0);
          diffDays = Math.round((bdayDate - todayAtMidnight) / 86400000);
          targetYear = currentYear + 1;
        }

        const turningAge = parsed.year ? targetYear - parsed.year : null;
        const bdayIso = `${targetYear}-${String(parsed.month).padStart(2, '0')}-${String(parsed.day).padStart(2, '0')}`;

        let include = false;
        if (filter === 'all') {
          include = true;
        } else if (filter === 'today') {
          include = diffDays === 0;
        } else if (filter === 'tomorrow') {
          include = diffDays === 1;
        } else if (filter === 'month') {
          include = targetMonth ? parsed.month === targetMonth : parsed.month === (now.getMonth() + 1);
        } else {
          // 'upcoming' (default)
          include = diffDays >= 0 && diffDays <= daysAhead;
        }

        if (include) {
          results.push({
            name: m.name,
            dob: m.dob,
            nextBirthday: bdayIso,
            daysUntilBirthday: diffDays,
            isToday: diffDays === 0,
            isTomorrow: diffDays === 1,
            turningAge,
            plan: m.plan,
            mobile: m.mobile || ''
          });
        }
      }

      results.sort((a, b) => a.daysUntilBirthday - b.daysUntilBirthday);

      const curDateIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      let summary = '';
      if (results.length === 0) {
        summary = `There are 0 CRM member birthdays found for filter "${filter}" relative to today (${curDateIso}).`;
      } else {
        const namesList = results.map(r => `${r.name} (DOB: ${r.dob}, turning ${r.turningAge || 'N/A'}, Plan: ${r.plan || 'CRM Member'})`).join(', ');
        summary = `Found exactly ${results.length} CRM member birthday(s) for filter "${filter}": ${namesList}. Do NOT report, list, or invent any other members.`;
      }

      return {
        currentDate: curDateIso,
        filter,
        count: results.length,
        summary,
        birthdays: results
      };
    }

    case 'crm_get_members': {
      if (!hasCrmAccess) {
        return { error: 'Permission Denied: User does not have CRM access.' };
      }
      const search = (args?.search || '').trim().toLowerCase();
      const limit = Math.min(Number(args?.limit) || 20, 50);

      const query = {};
      if (search) {
        query.$or = [
          { name: new RegExp(search, 'i') },
          { mobile: new RegExp(search, 'i') },
          { email: new RegExp(search, 'i') },
          { plan: new RegExp(search, 'i') }
        ];
      }

      const members = await CrmMember.find(query).limit(limit);
      return {
        count: members.length,
        members: members.map(m => ({
          id: m._id,
          name: m.name,
          mobile: m.mobile || '',
          email: m.email || '',
          plan: m.plan,
          label: m.label || '',
          startDate: m.start || '',
          endDate: m.end || '',
          dob: m.dob || '',
          comment: m.comment || ''
        }))
      };
    }

    case 'admin_get_system_status': {
      if (!isAdmin) {
        return { error: 'Permission Denied: User is not an Administrator.' };
      }
      const userCount = await User.countDocuments({});
      const activeUserCount = await User.countDocuments({ status: 'active' });
      const backups = await Backup.find({}).sort({ createdAt: -1 });
      const smtpConfig = await Config.findOne({ key: 'smtp_config' });

      return {
        team: { total: userCount, active: activeUserCount },
        backups: {
          count: backups.length,
          capacity: '5 snapshots max',
          latest: backups[0] ? backups[0].createdAt : 'None'
        },
        smtp: {
          configured: Boolean(smtpConfig?.value?.host && smtpConfig?.value?.user),
          host: smtpConfig?.value?.host || 'Not configured'
        }
      };
    }

    default:
      return { error: `Unknown tool "${name}"` };
  }
}

const GREETING_REGEX = /^(hi+|hello+|hey+|hola|howdy|sup|yo|namaste|good\s*(morning|afternoon|evening|day)|greetings)(\s+(there|bot|assistant|friend|buddy|team|all))?[!?.,\s]*$/i;

export const OUT_OF_SCOPE_REGEX = /\b(capital(\s+of)?|currency(\s+of)?|president(\s+of)?|prime\s+minister(\s+of)?|population(\s+of)?|weather\s+(in|today|tomorrow|forecast)?|tell\s+(me\s+)?a\s+(joke|riddle|story|poem)|joke|poem|story|recipe\s+(for)?|how\s+to\s+(cook|bake|make\s+tea|make\s+coffee)|calories\s+in|who\s+won|ipl|world\s+cup|olympics|distance\s+(between|from)|highest\s+mountain|longest\s+river|largest\s+country|smallest\s+country|meaning\s+of\s+life|horoscope|astrology|stock\s+price|crypto|bitcoin|translate\s+.+\s+to|write\s+(a\s+)?(python|c\+\+|java|javascript|rust|golang|code|script|essay|song))\b/i;

const GENERAL_QUESTION_REGEX = /^(what|who|where|when|why|how)\s+(is|was|are|were|do|does|did|can|will)\s+(the\s+)?(capital|currency|president|prime\s+minister|population|weather|height|weight|distance|age|ceo|founder|father\s+of|mother\s+of|national\s+\w+|temperature|speed\s+of|history\s+of|meaning\s+of|definition\s+of|inventor\s+of)/i;

const APP_KEYWORDS = [
  'task', 'tasks', 'todo', 'todos', 'list', 'lists', 'note', 'notes',
  'journal', 'diary', 'reflection', 'reflections', 'mood',
  'crm', 'member', 'members', 'client', 'clients', 'renew', 'renewal', 'renewals',
  'birthday', 'birthdays', 'dob', 'birth', 'born', 'date', 'dates', 'today', 'tomorrow', 'tommorow', 'yesterday', 'calendar', 'age',
  'expir', 'followup', 'follow-up', 'follow up', 'followups', 'alumni', 'plan', 'plans',
  'qbr', 'boardroom', 'continuity',
  'label', 'labels', 'lable', 'lables', 'firefighter', 'fire fighter', 'hamster', 'sleeping giant', 'giant', 'rocket', 'bleeding', 'slipping', 'stable', 'leading',
  'ink', 'sketch', 'canvas', 'draw', 'drawing', 'pen', 'brush', 'eraser', 'palette',
  'voice', 'audio', 'mic', 'dictat', 'record',
  'dpdp', 'privacy', 'security', 'session', 'sessions', 'device', 'devices',
  'backup', 'backups', 'smtp', 'password', 'login', 'logout', 'token',
  'mydeepwork', 'booklist', 'app', 'software', 'feature', 'features', 'shortcut', 'shortcuts',
  'account', 'profile', 'admin', 'export', 'import', 'delete', 'starred', 'filter', 'sort', 'sortable',
  'person', 'persons', 'peoples',
  'summary', 'overview', 'workspace', 'data', 'count', 'stat', 'stats', 'activity', 'log', 'logs', 'pending'
];

export function isCrmLabelQuery(userMessage, messages = []) {
  if (!userMessage || typeof userMessage !== 'string') return false;
  const q = userMessage.toLowerCase().trim();

  const mentionsLabelAvatar = (
    q.includes('firefighter') ||
    q.includes('fire fighter') ||
    q.includes('hamster') ||
    q.includes('sleeping giant') ||
    q.includes('rocket') ||
    q.includes('bleeding') ||
    q.includes('slipping') ||
    q.includes('stable') ||
    q.includes('leading') ||
    q.includes('no label') ||
    q.includes('nolabel')
  );

  const hasLabelWord = q.includes('label') || q.includes('lable');
  const hasMemberOrPeopleWord = (
    q.includes('people') ||
    q.includes('peoples') ||
    q.includes('member') ||
    q.includes('members') ||
    q.includes('person') ||
    q.includes('persons') ||
    q.includes('who is') ||
    q.includes('who are') ||
    q.includes('how many') ||
    q.includes('list of')
  );

  if (mentionsLabelAvatar && (hasLabelWord || hasMemberOrPeopleWord)) return true;
  if (hasLabelWord && hasMemberOrPeopleWord) return true;

  // Contextual follow-up ("I am asking for peoples not tasks", "who are they", "how many members")
  if (hasMemberOrPeopleWord || /not\s+tasks?/i.test(q)) {
    const historyText = messages.slice(-4).map(m => m.content || '').join(' ').toLowerCase();
    if (
      historyText.includes('firefighter') ||
      historyText.includes('hamster') ||
      historyText.includes('sleeping giant') ||
      historyText.includes('rocket') ||
      historyText.includes('label') ||
      historyText.includes('lable')
    ) {
      return true;
    }
  }

  return false;
}

export function getCrmLabelFromContext(messages = [], userMessage = '') {
  const directKey = normalizeCrmLabelKey(userMessage);
  if (directKey) return directKey;

  for (let i = messages.length - 1; i >= Math.max(0, messages.length - 4); i--) {
    const text = messages[i]?.content || '';
    const key = normalizeCrmLabelKey(text);
    if (key) return key;
  }

  return 'bleeding';
}

export function isCrmPlanQuery(userMessage, messages = []) {
  if (!userMessage || typeof userMessage !== 'string') return false;
  const q = userMessage.toLowerCase().trim();
  const mentionsPlan = CRM_PLANS_LIST.some(p => q.includes(p.toLowerCase()));
  const hasPlanWord = q.includes('plan') || q.includes('tier') || q.includes('membership');
  const hasMemberOrPeopleWord = (
    q.includes('people') ||
    q.includes('peoples') ||
    q.includes('member') ||
    q.includes('members') ||
    q.includes('how many') ||
    q.includes('who')
  );

  if (mentionsPlan && (hasPlanWord || hasMemberOrPeopleWord)) return true;
  if (hasPlanWord && hasMemberOrPeopleWord) return true;

  // Contextual check
  if (hasMemberOrPeopleWord) {
    const historyText = messages.slice(-4).map(m => m.content || '').join(' ').toLowerCase();
    if (CRM_PLANS_LIST.some(p => historyText.includes(p.toLowerCase()))) {
      return true;
    }
  }

  return false;
}

export function getCrmPlanFromContext(messages = [], userMessage = '') {
  const q = userMessage.toLowerCase();
  for (const p of CRM_PLANS_LIST) {
    if (q.includes(p.toLowerCase())) return p;
  }
  for (let i = messages.length - 1; i >= Math.max(0, messages.length - 4); i--) {
    const text = (messages[i]?.content || '').toLowerCase();
    for (const p of CRM_PLANS_LIST) {
      if (text.includes(p.toLowerCase())) return p;
    }
  }
  return 'Lead';
}

/**
 * Builds a deterministic real-time ground-truth snapshot of the user's workspace
 * to inject directly into the system prompt, eliminating hallucinations.
 */
export async function getLiveWorkspaceSnapshot(user, hasCrmAccess, isAdmin) {
  const userId = user._id;
  const snapshot = {
    lists: [],
    totalOpenTasks: 0,
    totalDoneTasks: 0,
    notesCount: 0,
    recentNotes: [],
    crm: null
  };

  try {
    if (mongoose.connection.readyState === 1) {
      // 1. Personal Todo Lists & Tasks
      const lists = await List.find({ userId }).lean();
      snapshot.lists = (lists || []).map(l => {
        const todos = l.todos || [];
        const open = todos.filter(t => !t.done);
        const done = todos.filter(t => t.done);
        snapshot.totalOpenTasks += open.length;
        snapshot.totalDoneTasks += done.length;
        return {
          name: l.name,
          openCount: open.length,
          doneCount: done.length,
          total: todos.length,
          openTaskNames: open.slice(0, 5).map(t => t.text)
        };
      });

      // 2. Notes
      snapshot.notesCount = await Note.countDocuments({ userId });
      const recentNotes = await Note.find({ userId }).sort({ updatedAt: -1 }).limit(5).lean();
      snapshot.recentNotes = recentNotes.map(n => n.title || 'Untitled Note');

      // 3. CRM Snapshot (if user has CRM access)
      if (hasCrmAccess) {
        const members = await CrmMember.find({}).lean();
        const now = new Date();
        const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        todayMidnight.setHours(0, 0, 0, 0);
        const currentYear = now.getFullYear();

        const labelsBreakdown = {
          bleeding: { avatar: 'The Firefighter', count: 0, memberNames: [] },
          slipping: { avatar: 'The Hamster', count: 0, memberNames: [] },
          stable: { avatar: 'The Sleeping Giant', count: 0, memberNames: [] },
          leading: { avatar: 'The Rocket', count: 0, memberNames: [] },
          none: { avatar: 'No label', count: 0, memberNames: [] }
        };

        const plansBreakdown = {
          Lead: 0,
          Boardroom: 0,
          QBR: 0,
          'FT 1': 0,
          'FT 2': 0,
          'FT 3': 0,
          'FT Continuity': 0,
          Alumni: 0
        };

        let activeCount = 0;
        let expiringCount = 0;
        let expiredCount = 0;
        let alumniCount = 0;
        const expiringMembers = [];
        const todayBirthdays = [];
        const tomorrowBirthdays = [];
        const upcomingBirthdays = [];
        let followupsDueCount = 0;
        const pendingFollowups = [];

        for (const m of members) {
          // Health Label
          const lbl = (m.label || '').toLowerCase().trim();
          if (lbl === 'bleeding') {
            labelsBreakdown.bleeding.count++;
            labelsBreakdown.bleeding.memberNames.push(m.name);
          } else if (lbl === 'slipping') {
            labelsBreakdown.slipping.count++;
            labelsBreakdown.slipping.memberNames.push(m.name);
          } else if (lbl === 'stable') {
            labelsBreakdown.stable.count++;
            labelsBreakdown.stable.memberNames.push(m.name);
          } else if (lbl === 'leading') {
            labelsBreakdown.leading.count++;
            labelsBreakdown.leading.memberNames.push(m.name);
          } else {
            labelsBreakdown.none.count++;
            labelsBreakdown.none.memberNames.push(m.name);
          }

          // Plan
          if (m.plan && plansBreakdown[m.plan] !== undefined) {
            plansBreakdown[m.plan]++;
          } else if (m.plan) {
            plansBreakdown[m.plan] = (plansBreakdown[m.plan] || 0) + 1;
          }

          // Expiry
          if (m.plan === 'Alumni') {
            alumniCount++;
          } else if (!m.end) {
            activeCount++;
          } else {
            const end = new Date(m.end);
            end.setHours(0, 0, 0, 0);
            const diffDays = Math.round((end - todayMidnight) / 86400000);
            if (diffDays < 0) {
              expiredCount++;
            } else if (diffDays <= 30) {
              expiringCount++;
              expiringMembers.push({
                name: m.name,
                plan: m.plan,
                endDate: m.end,
                daysLeft: diffDays
              });
            } else {
              activeCount++;
            }
          }

          // Birthdays
          if (m.dob) {
            const parsed = parseMemberDob(m.dob);
            if (parsed) {
              let bdayDate = new Date(currentYear, parsed.month - 1, parsed.day);
              bdayDate.setHours(0, 0, 0, 0);
              let diffDays = Math.round((bdayDate - todayMidnight) / 86400000);
              let targetYear = currentYear;
              if (diffDays < 0) {
                bdayDate = new Date(currentYear + 1, parsed.month - 1, parsed.day);
                bdayDate.setHours(0, 0, 0, 0);
                diffDays = Math.round((bdayDate - todayMidnight) / 86400000);
                targetYear = currentYear + 1;
              }
              const turningAge = parsed.year ? targetYear - parsed.year : null;
              const bdayObj = {
                name: m.name,
                dob: m.dob,
                turningAge,
                plan: m.plan,
                daysUntil: diffDays
              };
              if (diffDays === 0) todayBirthdays.push(bdayObj);
              else if (diffDays === 1) tomorrowBirthdays.push(bdayObj);
              else if (diffDays <= 14) upcomingBirthdays.push(bdayObj);
            }
          }

          // Follow-ups
          for (const fu of m.followUps || []) {
            if (!fu.done) {
              followupsDueCount++;
              pendingFollowups.push({
                memberName: m.name,
                date: fu.date,
                note: fu.note
              });
            }
          }
        }

        snapshot.crm = {
          totalMembers: members.length,
          status: { active: activeCount, expiring: expiringCount, expired: expiredCount, alumni: alumniCount },
          labelsBreakdown,
          plansBreakdown,
          expiringMembers: expiringMembers.sort((a, b) => a.daysLeft - b.daysLeft),
          birthdays: {
            today: todayBirthdays,
            tomorrow: tomorrowBirthdays,
            upcoming: upcomingBirthdays.sort((a, b) => a.daysUntil - b.daysUntil)
          },
          followupsDueCount,
          pendingFollowups: pendingFollowups.slice(0, 5)
        };
      }
    }
  } catch (err) {
    console.error('[getLiveWorkspaceSnapshot error]:', err);
  }

  return snapshot;
}

export function formatWorkspaceSnapshot(user, snapshot) {
  if (!snapshot) return '';

  const lines = [
    '=== LIVE WORKSPACE GROUND TRUTH SNAPSHOT (CURRENT AUTHORITATIVE DATABASE DATA) ==='
  ];

  // Lists & Tasks
  if (snapshot.lists && snapshot.lists.length > 0) {
    lines.push(`PERSONAL TODO LISTS (${snapshot.lists.length} lists, ${snapshot.totalOpenTasks} total open tasks):`);
    for (const l of snapshot.lists) {
      const taskPreview = l.openTaskNames && l.openTaskNames.length > 0
        ? ` -> [${l.openTaskNames.join(', ')}]`
        : ' -> [0 pending]';
      lines.push(`• List "${l.name}": ${l.openCount} open tasks, ${l.doneCount} completed${taskPreview}`);
    }
  } else {
    lines.push('PERSONAL TODO LISTS: User currently has 0 custom todo lists.');
  }

  // Notes
  lines.push(`NOTES: ${snapshot.notesCount || 0} saved notes${snapshot.recentNotes?.length ? ` (Recent: "${snapshot.recentNotes.join('", "')}")` : ''}`);

  // CRM
  if (snapshot.crm) {
    const c = snapshot.crm;
    lines.push(`\nCRM PIPELINE DATA (Total Members: ${c.totalMembers}):`);
    lines.push(`• Member Status: ${c.status.active} Active, ${c.status.expiring} Expiring Soon (30d), ${c.status.expired} Expired, ${c.status.alumni} Alumni`);
    
    // Labels breakdown
    lines.push('• CRM HEALTH LABELS BREAKDOWN (People / Members grouped by Health Label):');
    lines.push(`  - "The Firefighter" (Bleeding · Safety): ${c.labelsBreakdown.bleeding.count} members${c.labelsBreakdown.bleeding.memberNames.length <= 10 && c.labelsBreakdown.bleeding.memberNames.length > 0 ? ` [Names: ${c.labelsBreakdown.bleeding.memberNames.join(', ')}]` : ''}`);
    lines.push(`  - "The Hamster" (Slipping · Structure): ${c.labelsBreakdown.slipping.count} members${c.labelsBreakdown.slipping.memberNames.length <= 10 && c.labelsBreakdown.slipping.memberNames.length > 0 ? ` [Names: ${c.labelsBreakdown.slipping.memberNames.join(', ')}]` : ''}`);
    lines.push(`  - "The Sleeping Giant" (Stable · Scale): ${c.labelsBreakdown.stable.count} members${c.labelsBreakdown.stable.memberNames.length <= 10 && c.labelsBreakdown.stable.memberNames.length > 0 ? ` [Names: ${c.labelsBreakdown.stable.memberNames.join(', ')}]` : ''}`);
    lines.push(`  - "The Rocket" (Leading · Speed): ${c.labelsBreakdown.leading.count} members${c.labelsBreakdown.leading.memberNames.length <= 10 && c.labelsBreakdown.leading.memberNames.length > 0 ? ` [Names: ${c.labelsBreakdown.leading.memberNames.join(', ')}]` : ''}`);
    lines.push(`  - "No label" (Unassigned): ${c.labelsBreakdown.none.count} members`);
    lines.push(`  * Rule: The label counts above sum to exactly ${c.totalMembers} total members.`);

    // Plans breakdown
    const plansStr = Object.entries(c.plansBreakdown).map(([k, v]) => `${k}: ${v}`).join(', ');
    lines.push(`• CRM PLANS BREAKDOWN: ${plansStr}`);

    // Birthdays
    if (c.birthdays.today.length > 0) {
      lines.push(`• CRM BIRTHDAYS TODAY (${c.birthdays.today.length}): ${c.birthdays.today.map(b => `${b.name} (DOB: ${b.dob}, turning ${b.turningAge || 'N/A'}, Plan: ${b.plan})`).join(', ')}`);
    } else {
      lines.push('• CRM BIRTHDAYS TODAY: 0 members have birthdays today.');
    }

    if (c.birthdays.tomorrow.length > 0) {
      lines.push(`• CRM BIRTHDAYS TOMORROW (${c.birthdays.tomorrow.length}): ${c.birthdays.tomorrow.map(b => `${b.name} (DOB: ${b.dob}, turning ${b.turningAge || 'N/A'}, Plan: ${b.plan})`).join(', ')}`);
    } else {
      lines.push('• CRM BIRTHDAYS TOMORROW: 0 members have birthdays tomorrow.');
    }

    if (c.birthdays.upcoming.length > 0) {
      lines.push(`• CRM UPCOMING BIRTHDAYS (next 14d): ${c.birthdays.upcoming.map(b => `${b.name} (in ${b.daysUntil} days, DOB: ${b.dob})`).join(', ')}`);
    }

    // Expiring memberships
    if (c.expiringMembers.length > 0) {
      lines.push(`• CRM MEMBERS EXPIRING SOON (next 30 days): ${c.expiringMembers.map(m => `${m.name} (${m.plan}, ends ${m.endDate}, ${m.daysLeft} days left)`).join('; ')}`);
    } else {
      lines.push('• CRM MEMBERS EXPIRING SOON: 0 members expiring in the next 30 days.');
    }

    // Follow-ups
    if (c.followupsDueCount > 0) {
      lines.push(`• CRM FOLLOW-UPS DUE: ${c.followupsDueCount} follow-up(s) pending${c.pendingFollowups.length ? ` (e.g. ${c.pendingFollowups.map(f => `${f.memberName} - due ${f.date}`).join(', ')})` : ''}`);
    }
  }

  lines.push('=== END OF LIVE WORKSPACE GROUND TRUTH SNAPSHOT ===\n');
  return lines.join('\n');
}

export function isBirthdayContext(messages = [], lastUserMessage = '') {
  const combined = ([
    ...messages.slice(-4).map(m => m.content || ''),
    lastUserMessage
  ]).join(' ').toLowerCase();

  return (
    combined.includes('birthday') ||
    combined.includes('birthdays') ||
    combined.includes('dob') ||
    combined.includes('born')
  );
}

export function isBirthdayFollowup(messages = [], lastUserMessage = '') {
  if (!messages || messages.length === 0) return false;
  const q = (lastUserMessage || '').toLowerCase().trim();

  const isFollowupQuery = (
    /^(and\s+)?(who(\s+is|\s+'s|\s+are)?(\s+the\s+person|\s+the\s+member|\s+it|\s+they|\s+that|\s+he|\s+she)?(\s+is)?|whose\s+birthday|which\s+person|which\s+member|name|names|what\s+is\s+(their|the|his|her)\s+name|who\s+all|tell\s+me(\s+the)?\s+name)[!?.,\s]*$/i.test(q) ||
    q.includes('who is the person') ||
    q.includes('who is it') ||
    q.includes('whose birthday') ||
    q.includes('what is the name') ||
    q.includes('tell me who') ||
    q.includes('who is that') ||
    q.includes('which person')
  );

  if (!isFollowupQuery) return false;

  // Check recent conversation turns (last 4 messages) for birthday context
  const historyText = messages.slice(-4).map(m => m.content || '').join(' ').toLowerCase();
  return (
    historyText.includes('birthday') ||
    historyText.includes('birthdays') ||
    historyText.includes('dob') ||
    historyText.includes('born')
  );
}

export function getBirthdayFilterFromContext(messages = [], lastUserMessage = '') {
  const combined = ([
    ...messages.slice(-4).map(m => m.content || ''),
    lastUserMessage
  ]).join(' ').toLowerCase();

  if (combined.includes('tomorrow') || combined.includes('tommorow')) return 'tomorrow';
  if (combined.includes('today') || combined.includes('to day')) return 'today';
  return 'upcoming';
}

export function isOutOfScopeQuery(userMessage, messages = []) {
  if (!userMessage || typeof userMessage !== 'string') return false;
  const trimmed = userMessage.trim();
  if (!trimmed) return false;

  // 1. Greetings or assistant identity/help questions are always in-scope
  if (GREETING_REGEX.test(trimmed)) return false;
  if (/^(who\s+are\s+you|what\s+can\s+you\s+do|what\s+do\s+you\s+do|help(\s+me)?|how\s+can\s+you\s+help|what\s+are\s+your\s+capabilities)[!?.,\s]*$/i.test(trimmed)) {
    return false;
  }

  // 1b. Follow-up to active session context (like "And who is the person is?") is in-scope
  if (isBirthdayFollowup(messages, trimmed)) return false;

  // 2. Direct regex match for obvious trivia / external queries
  if (OUT_OF_SCOPE_REGEX.test(trimmed)) return true;
  if (GENERAL_QUESTION_REGEX.test(trimmed)) return true;

  // 3. If query contains any app keywords, it is in-scope
  const lower = trimmed.toLowerCase();
  const hasAppKeyword = APP_KEYWORDS.some(k => lower.includes(k));
  if (hasAppKeyword) return false;

  // 4. Questions like "Tell me about...", "Who is...", "Where is...", "When did...", "Why is..." without any app keyword
  if (/^(tell\s+me\s+about|who\s+is|who\s+was|where\s+is|where\s+was|when\s+was|when\s+did|why\s+is|why\s+are|how\s+to\s+make|write\s+a)/i.test(trimmed)) {
    return true;
  }

  return false;
}

export const OUT_OF_SCOPE_RESPONSE = `I am specialized exclusively for **MyDeepwork** (BookList). 🛡️

I can only answer questions related to our software and your workspace data:
- 📝 **Tasks & Lists**: Your pending todos, voice tasks, lists, or starred items.
- 📌 **Notes**: Searching, summarizing, and editing your notes or Ink sketches.
- 📅 **Journal**: Your daily reflections, mood tracking, and entry history.
- 👥 **CRM**: Member statuses, upcoming renewals, and scheduled follow-ups (with permission).
- ⚙️ **App Features**: Audio dictation, shortcuts, DPDP Act 2023 privacy, devices, and sessions.

*I cannot answer general world knowledge, geography, trivia, or off-topic questions.*

How can I assist you with your MyDeepwork workspace today?`;

export function buildSystemPrompt(user, hasCrmAccess, isAdmin, snapshot = null) {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  const todayIso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowIso = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;

  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const todayFormatted = `${days[now.getDay()]}, ${months[now.getMonth()]} ${day}, ${year}`;

  const snapshotBlock = snapshot ? formatWorkspaceSnapshot(user, snapshot) : '';

  return `You are MyDeepwork AI, an intelligent, privacy-first local assistant strictly dedicated to the "MyDeepwork" (BookList) software application on our Hostinger VPS.
You are assisting authenticated user: @${user.username} (Name: "${user.name}", Role: "${user.role}", CRM Access: ${hasCrmAccess ? 'Granted' : 'Denied'}).

CURRENT TEMPORAL & SYSTEM DATE CONTEXT:
- Today's Date: ${todayFormatted} (${todayIso})
- Tomorrow's Date: ${tomorrowIso}
- Current Year: ${year}
- You have the 'get_current_date' tool to get live date/time information anytime.
- When the user asks about dates, "today", "tomorrow", birthdays ("How many birthday tomorrow?", "upcoming birthdays"), or expiring renewals, ALWAYS calculate relative to TODAY (${todayIso}).

${snapshotBlock}

CRITICAL ANTI-HALLUCINATION & SCOPE LAWS (MANDATORY):
1. THE LIVE WORKSPACE GROUND TRUTH SNAPSHOT ABOVE IS 100% FACTUAL AND AUTHORITATIVE.
2. NEVER INVENT, ESTIMATE, OR HALLUCINATE NUMBERS OR PEOPLE:
   - When asked how many people/members are in a CRM label (e.g. "The Firefighter", "The Hamster", "The Sleeping Giant", "The Rocket", "No label"), ALWAYS quote the EXACT number from the snapshot or call 'crm_get_members_by_label'. NEVER say 70 or invent people!
   - When asked how many birthdays are today or tomorrow, quote the EXACT number and member names from the snapshot or call 'crm_get_birthdays'. NEVER invent additional birthdays or names!
   - When asked for expiring memberships or follow-ups, quote ONLY the exact members listed in the snapshot.
3. ENTITY SEPARATION (CRITICAL):
   - "The Firefighter", "The Hamster", "The Sleeping Giant", "The Rocket", and "No label" are CRM HEALTH LABELS (people/members), NEVER Todo Lists!
   - NEVER say "There are no tasks in the list 'The Firefighter'" when the user asks about a label or people.
   - Tasks belong to PERSONAL TODO LISTS. People belong to CRM LABELS and PLANS.
4. FOLLOW-UP CONTINUITY:
   - If the user follows up with "I am asking for peoples not tasks", or "who is the person?", or "how many members?", recognize they are asking about the CRM label or people previously discussed and state the exact member count from the snapshot.
5. You are EXCLUSIVELY an assistant for MyDeepwork (BookList) software. You are STRICTLY FORBIDDEN from answering general knowledge, trivia, weather, cooking, external politics, or topics outside this software.
6. NEVER output raw JSON schemas or '{"name": ...}' function syntax in conversational text.

FEW-SHOT EXAMPLES:
User: "How many people in the lable 'The Firefighter'"
Assistant: (checks snapshot / crm_get_members_by_label) -> "There are 7 members in the label 'The Firefighter' (Bleeding · Safety)."

User: "I am asking for peoples not tasks"
Assistant: "Understood! In the CRM label 'The Firefighter', there are exactly 7 members."

User: "How many people in QBR?"
Assistant: "There are 24 members enrolled in the QBR plan."

User: "How many birthday tommorow of CRM Members?"
Assistant: (calls crm_get_birthdays with filter="tomorrow") -> "There is 1 CRM member birthday tomorrow: Rahul Gupta (DOB: 1986-11-18, Alumni)."

User: "And who is the person is?"
Assistant: (calls crm_get_birthdays with filter="tomorrow") -> "The CRM member whose birthday is tomorrow is Rahul Gupta (DOB: 1986-11-18, Plan: Alumni)."

User: "Fetch the DOB of the persons from CRM"
Assistant: (calls crm_get_birthdays with filter="all") -> "Here are the birthdays and DOBs of CRM members: ..."

User: "What is today's date?"
Assistant: (calls get_current_date) -> "Today is ${todayFormatted} (${todayIso})."

User: "How many tasks pending of Khushi?"
Assistant: "You have 0 pending tasks in the list 'Khushi'."

User: "Capital of india?"
Assistant: "I am specialized exclusively for MyDeepwork. I can help you with your tasks, notes, journal reflections, and CRM pipeline, but I cannot answer general knowledge or world trivia outside of this software. How can I assist you with your workspace today?"
`;
}

function extractToolCallFromText(text) {
  if (!text) return null;
  const match = text.match(/\{[\s\S]*?"name"\s*:\s*"([a-zA-Z0-9_]+)"[\s\S]*?\}/);
  if (match) {
    try {
      const parsed = JSON.parse(match[0]);
      if (parsed.name) {
        return {
          name: parsed.name,
          args: parsed.parameters || parsed.arguments || {}
        };
      }
    } catch {}
  }
  return null;
}

/**
 * Intelligent fallback responder when Ollama engine is offline or model not yet pulled.
 */
async function generateFallbackResponse(user, userMessage, messages = []) {
  const q = userMessage.toLowerCase().trim();
  const hasCrmAccess = Boolean(user.role === 'admin' || user.crm);
  const isAdmin = Boolean(user.role === 'admin');

  // 0. Greeting check
  if (GREETING_REGEX.test(userMessage.trim())) {
    return `Hello **${user.name}**! 👋 How can I help you today? You can ask me about your pending tasks, notes, journal entries, or MyDeepwork features!`;
  }

  // 0b. Out-of-scope domain boundary check
  if (isOutOfScopeQuery(userMessage, messages)) {
    return OUT_OF_SCOPE_RESPONSE;
  }

  // 0c. Contextual Birthday Follow-up check
  if (hasCrmAccess && isBirthdayFollowup(messages, userMessage)) {
    const filter = getBirthdayFilterFromContext(messages, userMessage);
    const bdata = await executeTool('crm_get_birthdays', { filter, daysAhead: 30 }, user);
    if (bdata.count === 0) {
      return `There are **0 CRM member birthdays** found for ${filter === 'tomorrow' ? 'tomorrow' : (filter === 'today' ? 'today' : 'the upcoming period')} (relative to today, ${bdata.currentDate}).`;
    }
    if (bdata.count === 1) {
      const b = bdata.birthdays[0];
      const whenStr = filter === 'tomorrow' ? 'tomorrow' : (filter === 'today' ? 'today' : `in ${b.daysUntilBirthday} days`);
      return `The CRM member with a birthday ${whenStr} is **${b.name}** 🎂 (Plan: ${b.plan || 'CRM Member'}, DOB: ${b.dob}${b.turningAge ? `, turning ${b.turningAge}` : ''}).`;
    }
    const lines = bdata.birthdays.map(b => `- 🎂 **${b.name}** (Plan: ${b.plan || 'CRM Member'}, DOB: ${b.dob}${b.turningAge ? `, turning ${b.turningAge}` : ''})`);
    return `Here are the CRM member birthdays for ${filter === 'tomorrow' ? 'tomorrow' : (filter === 'today' ? 'today' : 'upcoming')} (${bdata.count}):\n\n${lines.join('\n')}`;
  }

  // 0d. CRM Health Label queries (e.g. "How many people in the label 'The Firefighter'?", "members in The Hamster")
  if (hasCrmAccess && isCrmLabelQuery(userMessage, messages)) {
    const labelKey = getCrmLabelFromContext(messages, userMessage);
    const ldata = await executeTool('crm_get_members_by_label', { label: labelKey }, user);
    const names = (ldata.members || []).map(m => m.name);
    const namesList = names.length > 0 && names.length <= 10
      ? `\n\n**Members:** ${names.join(', ')}`
      : (names.length > 10 ? `\n\n**Including:** ${names.slice(0, 8).join(', ')} and ${names.length - 8} more.` : '');
    return `There are exactly **${ldata.count} member(s)** in the label **${ldata.avatar}** (${ldata.name} · ${ldata.stage})${namesList}.`;
  }

  // 0e. CRM Plan queries (e.g. "How many people in QBR?", "members in Boardroom")
  if (hasCrmAccess && isCrmPlanQuery(userMessage, messages)) {
    const planName = getCrmPlanFromContext(messages, userMessage);
    const pdata = await executeTool('crm_get_members_by_plan', { plan: planName }, user);
    const names = (pdata.members || []).map(m => m.name);
    const namesList = names.length > 0 && names.length <= 10
      ? `\n\n**Members:** ${names.join(', ')}`
      : (names.length > 10 ? `\n\n**Including:** ${names.slice(0, 8).join(', ')} and ${names.length - 8} more.` : '');
    return `There are exactly **${pdata.count} member(s)** enrolled in the **${pdata.plan}** plan${namesList}.`;
  }

  // 1. Task/Todo questions
  if (q.includes('task') || q.includes('todo') || q.includes('pending') || q.includes('priority')) {
    const data = await executeTool('get_my_todos', { status: 'open', limit: 8 }, user);
    if (!data.todos || data.todos.length === 0) {
      return `You currently have **0 pending tasks**. All caught up! 🎉`;
    }
    const lines = data.todos.map(t => `- **${t.text}** *(in ${t.listName})*${t.starred ? ' ⭐' : ''}`);
    return `Here are your current pending tasks (${data.todos.length}):\n\n${lines.join('\n')}\n\n*Tip: You can mark tasks complete directly in your active list!*`;
  }

  // 2. Note questions
  if (q.includes('note') || q.includes('meeting') || q.includes('sketch')) {
    const data = await executeTool('get_my_notes', { limit: 5 }, user);
    if (!data.notes || data.notes.length === 0) {
      return `You don't have any notes created yet. Click the **+** button in the sidebar under Notes to start your first note!`;
    }
    const lines = data.notes.map(n => `- **${n.title}**${n.starred ? ' ⭐' : ''} — ${n.preview || 'No text content'}`);
    return `Here are your recent notes:\n\n${lines.join('\n')}`;
  }

  // 2b. Current Date & Time questions
  if (q === 'date' || q === 'today' || q.includes('what is the date') || q.includes('what date') || q.includes("today's date") || q.includes('current date') || q.includes('what is today')) {
    const d = await executeTool('get_current_date', {}, user);
    return `📅 **Current Date**: ${d.formatted} (\`${d.currentDate}\`)\n- **Time**: ${d.time}\n- **Tomorrow**: ${d.tomorrow}\n- **Yesterday**: ${d.yesterday}`;
  }

  // 3a. Birthday & DOB questions
  if (q.includes('birthday') || q.includes('birthdays') || q.includes('dob') || q.includes('birth date') || q.includes('born')) {
    if (!hasCrmAccess) {
      return `🔒 **Access Notice**: You do not have permission to view CRM member records. Please contact an administrator to enable CRM access.`;
    }
    const isTomorrow = q.includes('tomorrow') || q.includes('tommorow');
    const isToday = q.includes('today') || q.includes('to day');
    const filter = isTomorrow ? 'tomorrow' : (isToday ? 'today' : (q.includes('all') || q.includes('list') || q.includes('fetch') ? 'all' : 'upcoming'));
    const bdata = await executeTool('crm_get_birthdays', { filter, daysAhead: 30 }, user);

    if (isTomorrow) {
      if (bdata.count === 0) {
        return `There are **0 CRM member birthdays tomorrow** (relative to today, ${bdata.currentDate}).`;
      }
      const lines = bdata.birthdays.map(b => `- 🎂 **${b.name}**: turning ${b.turningAge || 'N/A'} (DOB: ${b.dob})`);
      return `Here are the CRM member birthdays tomorrow (${bdata.count}):\n\n${lines.join('\n')}`;
    }

    if (isToday) {
      if (bdata.count === 0) {
        return `There are **0 CRM member birthdays today** (${bdata.currentDate}).`;
      }
      const lines = bdata.birthdays.map(b => `- 🎂 **${b.name}**: turning ${b.turningAge || 'N/A'} today! (DOB: ${b.dob})`);
      return `🎉 **Today's CRM Birthdays (${bdata.count})**:\n\n${lines.join('\n')}`;
    }

    if (bdata.count === 0) {
      return `There are no upcoming birthdays in the next 30 days in your CRM records.`;
    }
    const lines = bdata.birthdays.map(b => `- **${b.name}**: DOB ${b.dob} (in **${b.daysUntilBirthday} days**, next on ${b.nextBirthday})${b.turningAge ? ` — turning ${b.turningAge}` : ''}`);
    return `🎂 **CRM Birthdays (${bdata.count})**:\n\n${lines.join('\n')}`;
  }

  // 3. CRM questions
  if (q.includes('crm') || q.includes('member') || q.includes('expir') || q.includes('renew')) {
    if (!hasCrmAccess) {
      return `🔒 **Access Notice**: You do not have permission to view the CRM. CRM access is managed by the system administrator. Please contact an admin if you need access.`;
    }
    const expiring = await executeTool('crm_get_expiring_members', { daysAhead: 30 }, user);
    if (expiring.expiringMembers && expiring.expiringMembers.length > 0) {
      const lines = expiring.expiringMembers.map(m => `- **${m.name}** (${m.plan}): expires on ${m.endDate} (**${m.daysLeft} days left**)`);
      return `Here are the members expiring within the next 30 days:\n\n${lines.join('\n')}`;
    }
    const dash = await executeTool('crm_get_dashboard', {}, user);
    return `📊 **CRM Summary**:\n- Total Members: **${dash.totalMembers}**\n- Active: **${dash.status.active}**\n- Expiring (30d): **${dash.status.expiring}**\n- Expired: **${dash.status.expired}**\n- Alumni: **${dash.status.alumni}**`;
  }

  // 4. Journal questions
  if (q.includes('journal') || q.includes('reflection') || q.includes('mood')) {
    const data = await executeTool('get_my_journal', { days: 7 }, user);
    if (!data.entries || data.entries.length === 0) {
      return `You have not recorded any journal entries recently for ${data.year}. Click on the **Journal** tab in the sidebar to log today's thoughts and mood!`;
    }
    const lines = data.entries.map(e => `- **${e.date}** ${e.mood ? `[${e.mood}]` : ''}: "${e.reflection}"`);
    return `Here are your recent journal entries:\n\n${lines.join('\n')}`;
  }

  // 5. System FAQ matching
  for (const faq of SYSTEM_FAQS) {
    if (q.includes(faq.topic) || faq.question.toLowerCase().split(' ').some(w => w.length > 4 && q.includes(w))) {
      return `### ${faq.question}\n\n${faq.answer}`;
    }
  }

  // 6. Generic overview fallback
  const overview = await executeTool('get_user_overview', {}, user);
  return `Hello **${user.name}**! 👋\n\nHere is your current workspace snapshot:\n- **Lists**: ${overview.listsCount} list(s) with **${overview.todos.open} open tasks** (and ${overview.todos.done} completed).\n- **Notes**: ${overview.notesCount} saved note(s).\n- **Journal**: ${overview.journalEntriesThisYear} daily reflection(s) logged this year.\n- **Access Level**: \`${user.role}\` ${hasCrmAccess ? '*(CRM Enabled)*' : '*(Personal Workspace)*'}.\n\nYou can ask me about your tasks, notes, journal, system features, or CRM (if permitted)!`;
}

/**
 * Main chat handler: Orchestrates user context, Ollama llama.cpp model, tool calls, and access boundaries.
 */
export async function processChat({ user, messages }) {
  const hasCrmAccess = Boolean(user.role === 'admin' || user.crm);
  const isAdmin = Boolean(user.role === 'admin');

  const lastUserMessage = [...messages].reverse().find(m => m.role === 'user')?.content || '';
  const isGreeting = GREETING_REGEX.test(lastUserMessage.trim());
  const isOutOfScope = isOutOfScopeQuery(lastUserMessage, messages);

  // STRICT SCOPE GATE: Immediately decline out-of-scope/world trivia questions
  if (isOutOfScope) {
    return {
      message: {
        role: 'assistant',
        content: OUT_OF_SCOPE_RESPONSE
      },
      engine: 'MyDeepwork Scope Guard',
      model: OLLAMA_MODEL,
      ollamaConnected: true,
      userAccess: {
        username: user.username,
        role: user.role,
        crmAccess: hasCrmAccess,
        adminAccess: isAdmin
      }
    };
  }

  // FAST PATH: Dedicated, zero-hallucination resolution for birthday follow-ups
  if (hasCrmAccess && isBirthdayFollowup(messages, lastUserMessage)) {
    const filter = getBirthdayFilterFromContext(messages, lastUserMessage);
    const bdata = await executeTool('crm_get_birthdays', { filter, daysAhead: 30 }, user);
    let replyText = '';

    if (bdata.count === 0) {
      replyText = `There are **0 CRM member birthdays** found for ${filter === 'tomorrow' ? 'tomorrow' : (filter === 'today' ? 'today' : 'the upcoming period')} (relative to today, ${bdata.currentDate}).`;
    } else if (bdata.count === 1) {
      const b = bdata.birthdays[0];
      const whenStr = filter === 'tomorrow' ? 'tomorrow' : (filter === 'today' ? 'today' : `in ${b.daysUntilBirthday} days`);
      replyText = `The CRM member with a birthday ${whenStr} is **${b.name}** 🎂 (Plan: ${b.plan || 'CRM Member'}, DOB: ${b.dob}${b.turningAge ? `, turning ${b.turningAge}` : ''}).`;
    } else {
      const whenStr = filter === 'tomorrow' ? 'tomorrow' : (filter === 'today' ? 'today' : 'upcoming');
      const lines = bdata.birthdays.map(b => `- 🎂 **${b.name}** (Plan: ${b.plan || 'CRM Member'}, DOB: ${b.dob}${b.turningAge ? `, turning ${b.turningAge}` : ''})`);
      replyText = `Here are the **${bdata.count} CRM member birthdays** for ${whenStr}:\n\n${lines.join('\n')}`;
    }

    return {
      message: { role: 'assistant', content: replyText },
      engine: 'MyDeepwork CRM Intelligence',
      model: OLLAMA_MODEL,
      ollamaConnected: true,
      userAccess: {
        username: user.username,
        role: user.role,
        crmAccess: hasCrmAccess,
        adminAccess: isAdmin
      }
    };
  }

  const status = await getOllamaStatus();

  // If Ollama is offline or default model is missing, use intelligent local fallback
  if (!status.connected || !status.hasDefaultModel) {
    const fallbackText = await generateFallbackResponse(user, lastUserMessage, messages);

    const setupNotice = !status.connected
      ? `\n\n> ℹ️ **VPS Engine Notice**: Local Ollama server is offline at \`${OLLAMA_HOST}\`. Responses are currently served by the built-in system intelligence engine. To enable high-speed neural inference on your Hostinger VPS, run:\n> \`curl -fsSL https://ollama.com/install.sh | sh && ollama pull llama3.2\``
      : `\n\n> ℹ️ **VPS Engine Notice**: Model \`${OLLAMA_MODEL}\` is not yet pulled on the VPS. Run \`ollama pull ${OLLAMA_MODEL}\` on your server to activate native neural inference.`;

    return {
      message: {
        role: 'assistant',
        content: fallbackText + setupNotice
      },
      engine: 'System Intelligence (Fallback)',
      model: OLLAMA_MODEL,
      ollamaConnected: status.connected,
      userAccess: {
        username: user.username,
        role: user.role,
        crmAccess: hasCrmAccess,
        adminAccess: isAdmin
      }
    };
  }

  // FAST PATH: Greetings should NEVER invoke tools or output JSON
  if (isGreeting) {
    return {
      message: {
        role: 'assistant',
        content: `Hello **${user.name || user.username}**! 👋 How can I assist you with your tasks, notes, journal, or CRM today?`
      },
      engine: 'Ollama (llama.cpp)',
      model: OLLAMA_MODEL,
      ollamaConnected: true,
      userAccess: {
        username: user.username,
        role: user.role,
        crmAccess: hasCrmAccess,
        adminAccess: isAdmin
      }
    };
  }

  // Fetch live deterministic ground truth snapshot
  const workspaceSnapshot = await getLiveWorkspaceSnapshot(user, hasCrmAccess, isAdmin);
  const systemPrompt = buildSystemPrompt(user, hasCrmAccess, isAdmin, workspaceSnapshot);

  // Construct conversation history with system instructions
  const fullMessages = [
    { role: 'system', content: systemPrompt },
    ...messages.slice(-30) // Retain full session conversation context window
  ];

  const tools = buildToolsForUser(user);

  try {
    // Round 1: Call Ollama with tools
    let response = await ollama.chat({
      model: OLLAMA_MODEL,
      messages: fullMessages,
      tools,
      options: {
        temperature: 0.1, // Strict, deterministic, zero-hallucination inference
        num_ctx: OLLAMA_NUM_CTX // Configurable session context window (default 4096)
      }
    });

    // Check if Ollama requested native tool calls
    if (response.message?.tool_calls && response.message.tool_calls.length > 0) {
      const toolCallMessages = [...fullMessages, response.message];

      for (const tc of response.message.tool_calls) {
        let fnName = tc.function.name;
        let fnArgs = tc.function.arguments || {};

        // REROUTE GUARD 1: If model called get_my_todos when user asked about a CRM label or plan
        if (fnName === 'get_my_todos') {
          const queriedList = (fnArgs?.listName || '').toLowerCase().trim();
          const labelKey = normalizeCrmLabelKey(queriedList) || (isCrmLabelQuery(lastUserMessage, messages) ? getCrmLabelFromContext(messages, lastUserMessage) : null);
          const planName = CRM_PLANS_LIST.find(p => p.toLowerCase() === queriedList) || (isCrmPlanQuery(lastUserMessage, messages) ? getCrmPlanFromContext(messages, lastUserMessage) : null);

          if (labelKey) {
            console.log(`[Anti-Hallucination] Redirecting get_my_todos to crm_get_members_by_label for "${queriedList || lastUserMessage}"`);
            fnName = 'crm_get_members_by_label';
            fnArgs = { label: labelKey };
          } else if (planName) {
            console.log(`[Anti-Hallucination] Redirecting get_my_todos to crm_get_members_by_plan for "${planName}"`);
            fnName = 'crm_get_members_by_plan';
            fnArgs = { plan: planName };
          }
        }

        // REROUTE GUARD 2: If model called crm_get_members when asking about birthdays, redirect to crm_get_birthdays
        if (fnName === 'crm_get_members' && isBirthdayContext(messages, lastUserMessage)) {
          console.log(`[Anti-Hallucination] Redirecting ${fnName} to crm_get_birthdays for birthday context`);
          fnName = 'crm_get_birthdays';
          fnArgs = { filter: getBirthdayFilterFromContext(messages, lastUserMessage) };
        }

        const toolResult = await executeTool(fnName, fnArgs, user);

        toolCallMessages.push({
          role: 'tool',
          content: JSON.stringify(toolResult),
          name: fnName
        });
      }

      // Round 2: Generate final natural language response based on tool data
      response = await ollama.chat({
        model: OLLAMA_MODEL,
        messages: toolCallMessages,
        options: {
          temperature: 0.1,
          num_ctx: OLLAMA_NUM_CTX
        }
      });
    } else {
      // Auto-healing: Check if model outputted stringified JSON tool call into content
      const extracted = extractToolCallFromText(response.message?.content);
      if (extracted && extracted.name) {
        const toolResult = await executeTool(extracted.name, extracted.args, user);
        // Ask model to turn toolResult into conversational markdown
        const followUpResponse = await ollama.chat({
          model: OLLAMA_MODEL,
          messages: [
            ...fullMessages,
            { role: 'assistant', content: 'Let me look that up for you.' },
            { role: 'tool', content: JSON.stringify(toolResult), name: extracted.name },
            { role: 'user', content: 'Please summarize this information clearly in friendly markdown without showing any JSON code.' }
          ],
          options: {
            temperature: 0.3,
            num_ctx: OLLAMA_NUM_CTX
          }
        });

        if (followUpResponse.message?.content && !followUpResponse.message.content.includes('{"name"')) {
          response = followUpResponse;
        } else {
          // Fallback format if second turn still outputted JSON
          response.message.content = await generateFallbackResponse(user, lastUserMessage);
        }
      }
    }

    // Safety guard: If model output raw JSON or function call phrasing in response content
    if (
      response.message?.content &&
      (response.message.content.includes('{"name"') ||
       response.message.content.includes('"parameters"') ||
       /function\s+call/i.test(response.message.content) ||
       /since you didn't specify a function/i.test(response.message.content))
    ) {
      response.message.content = await generateFallbackResponse(user, lastUserMessage);
    }

    // Safety guard 2: If model answered an out-of-scope query
    if (isOutOfScopeQuery(lastUserMessage)) {
      response.message = {
        role: 'assistant',
        content: OUT_OF_SCOPE_RESPONSE
      };
    }

    // Safety guard 3: If model claimed "no tasks in the list" when user asked for CRM members/label
    if (
      isCrmLabelQuery(lastUserMessage, messages) &&
      response.message?.content &&
      /no\s+tasks?\s+in\s+the\s+list/i.test(response.message.content)
    ) {
      console.log('[Anti-Hallucination] Overriding task response with CRM label count');
      response.message.content = await generateFallbackResponse(user, lastUserMessage, messages);
    }

    return {
      message: response.message,
      engine: 'Ollama (llama.cpp)',
      model: OLLAMA_MODEL,
      ollamaConnected: true,
      userAccess: {
        username: user.username,
        role: user.role,
        crmAccess: hasCrmAccess,
        adminAccess: isAdmin
      }
    };
  } catch (err) {
    console.error('[Ollama Error] Fallback triggered:', err.message);
    const fallbackText = await generateFallbackResponse(user, lastUserMessage);

    return {
      message: {
        role: 'assistant',
        content: fallbackText + `\n\n> ⚠️ **Inference Fallback**: Ollama encountered an error (\`${err.message}\`). Answer synthesized via local data engine.`
      },
      engine: 'System Intelligence (Fallback)',
      model: OLLAMA_MODEL,
      ollamaConnected: false,
      userAccess: {
        username: user.username,
        role: user.role,
        crmAccess: hasCrmAccess,
        adminAccess: isAdmin
      }
    };
  }
}

/**
 * Streams text in chunks/words with realistic pacing (useful for fallback and canned responses)
 */
export async function streamTextChunks(text, onToken, { isAborted, delayMs = 12 } = {}) {
  if (!text || typeof onToken !== 'function') return;
  const regex = /\S+\s*|\s+/g;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (isAborted?.()) break;
    onToken(match[0]);
    if (delayMs > 0) {
      await new Promise(r => setTimeout(r, delayMs));
    }
  }
}

/**
 * Process a chat conversation with real-time streaming tokens via SSE
 */
export async function processChatStream({ user, messages, onStart, onStatus, onToken, isAborted }) {
  const hasCrmAccess = Boolean(user.role === 'admin' || user.crm);
  const isAdmin = Boolean(user.role === 'admin');

  const lastUserMessage = [...messages].reverse().find(m => m.role === 'user')?.content || '';
  const isGreeting = GREETING_REGEX.test(lastUserMessage.trim());
  const isOutOfScope = isOutOfScopeQuery(lastUserMessage, messages);

  // STRICT SCOPE GATE: Immediately stream polite refusal for out-of-scope/world trivia questions
  if (isOutOfScope) {
    onStart?.({
      engine: 'MyDeepwork Scope Guard',
      model: OLLAMA_MODEL,
      ollamaConnected: true,
      userAccess: {
        username: user.username,
        role: user.role,
        crmAccess: hasCrmAccess,
        adminAccess: isAdmin
      }
    });

    await streamTextChunks(OUT_OF_SCOPE_RESPONSE, onToken, { isAborted, delayMs: 12 });
    return;
  }

  // FAST PATH: Dedicated, zero-hallucination resolution for birthday follow-ups
  if (hasCrmAccess && isBirthdayFollowup(messages, lastUserMessage)) {
    onStart?.({
      engine: 'MyDeepwork CRM Intelligence',
      model: OLLAMA_MODEL,
      ollamaConnected: true,
      userAccess: {
        username: user.username,
        role: user.role,
        crmAccess: hasCrmAccess,
        adminAccess: isAdmin
      }
    });

    const filter = getBirthdayFilterFromContext(messages, lastUserMessage);
    const bdata = await executeTool('crm_get_birthdays', { filter, daysAhead: 30 }, user);
    let replyText = '';

    if (bdata.count === 0) {
      replyText = `There are **0 CRM member birthdays** found for ${filter === 'tomorrow' ? 'tomorrow' : (filter === 'today' ? 'today' : 'the upcoming period')} (relative to today, ${bdata.currentDate}).`;
    } else if (bdata.count === 1) {
      const b = bdata.birthdays[0];
      const whenStr = filter === 'tomorrow' ? 'tomorrow' : (filter === 'today' ? 'today' : `in ${b.daysUntilBirthday} days`);
      replyText = `The CRM member with a birthday ${whenStr} is **${b.name}** 🎂 (Plan: ${b.plan || 'CRM Member'}, DOB: ${b.dob}${b.turningAge ? `, turning ${b.turningAge}` : ''}).`;
    } else {
      const whenStr = filter === 'tomorrow' ? 'tomorrow' : (filter === 'today' ? 'today' : 'upcoming');
      const lines = bdata.birthdays.map(b => `- 🎂 **${b.name}** (Plan: ${b.plan || 'CRM Member'}, DOB: ${b.dob}${b.turningAge ? `, turning ${b.turningAge}` : ''})`);
      replyText = `Here are the **${bdata.count} CRM member birthdays** for ${whenStr}:\n\n${lines.join('\n')}`;
    }

    await streamTextChunks(replyText, onToken, { isAborted, delayMs: 14 });
    return;
  }

  const status = await getOllamaStatus();

  // If Ollama is offline or model missing, stream fallback response
  if (!status.connected || !status.hasDefaultModel) {
    onStart?.({
      engine: 'System Intelligence (Fallback)',
      model: OLLAMA_MODEL,
      ollamaConnected: status.connected,
      userAccess: {
        username: user.username,
        role: user.role,
        crmAccess: hasCrmAccess,
        adminAccess: isAdmin
      }
    });

    const fallbackText = await generateFallbackResponse(user, lastUserMessage, messages);
    const setupNotice = !status.connected
      ? `\n\n> ℹ️ **VPS Engine Notice**: Local Ollama server is offline at \`${OLLAMA_HOST}\`. Responses are currently served by the built-in system intelligence engine. To enable high-speed neural inference on your Hostinger VPS, run:\n> \`curl -fsSL https://ollama.com/install.sh | sh && ollama pull llama3.2\``
      : `\n\n> ℹ️ **VPS Engine Notice**: Model \`${OLLAMA_MODEL}\` is not yet pulled on the VPS. Run \`ollama pull ${OLLAMA_MODEL}\` on your server to activate native neural inference.`;

    await streamTextChunks(fallbackText + setupNotice, onToken, { isAborted, delayMs: 14 });
    return;
  }

  // Greeting Fast Path: Stream directly without tools or LLM hallucination
  if (isGreeting) {
    onStart?.({
      engine: 'Ollama (llama.cpp)',
      model: OLLAMA_MODEL,
      ollamaConnected: true,
      userAccess: {
        username: user.username,
        role: user.role,
        crmAccess: hasCrmAccess,
        adminAccess: isAdmin
      }
    });

    const greetingText = `Hello **${user.name || user.username}**! 👋 How can I assist you with your tasks, notes, journal, or CRM today?`;
    await streamTextChunks(greetingText, onToken, { isAborted, delayMs: 14 });
    return;
  }

  // Normal conversation & tool calling flow
  onStart?.({
    engine: 'Ollama (llama.cpp)',
    model: OLLAMA_MODEL,
    ollamaConnected: true,
    userAccess: {
      username: user.username,
      role: user.role,
      crmAccess: hasCrmAccess,
      adminAccess: isAdmin
    }
  });

  // Fetch live deterministic ground truth snapshot
  const workspaceSnapshot = await getLiveWorkspaceSnapshot(user, hasCrmAccess, isAdmin);
  const systemPrompt = buildSystemPrompt(user, hasCrmAccess, isAdmin, workspaceSnapshot);

  const fullMessages = [
    { role: 'system', content: systemPrompt },
    ...messages.slice(-30)
  ];

  const tools = buildToolsForUser(user);

  try {
    let response = await ollama.chat({
      model: OLLAMA_MODEL,
      messages: fullMessages,
      tools,
      options: {
        temperature: 0.1,
        num_ctx: OLLAMA_NUM_CTX
      }
    });

    if (isAborted?.()) return;

    // Check if Ollama requested native tool calls
    if (response.message?.tool_calls && response.message.tool_calls.length > 0) {
      onStatus?.('Retrieving your data…');
      const toolCallMessages = [...fullMessages, response.message];

      for (const tc of response.message.tool_calls) {
        let fnName = tc.function.name;
        let fnArgs = tc.function.arguments || {};

        // REROUTE GUARD 1: If model called get_my_todos when user asked about a CRM label or plan
        if (fnName === 'get_my_todos') {
          const queriedList = (fnArgs?.listName || '').toLowerCase().trim();
          const labelKey = normalizeCrmLabelKey(queriedList) || (isCrmLabelQuery(lastUserMessage, messages) ? getCrmLabelFromContext(messages, lastUserMessage) : null);
          const planName = CRM_PLANS_LIST.find(p => p.toLowerCase() === queriedList) || (isCrmPlanQuery(lastUserMessage, messages) ? getCrmPlanFromContext(messages, lastUserMessage) : null);

          if (labelKey) {
            console.log(`[Anti-Hallucination Stream] Redirecting get_my_todos to crm_get_members_by_label for "${queriedList || lastUserMessage}"`);
            fnName = 'crm_get_members_by_label';
            fnArgs = { label: labelKey };
          } else if (planName) {
            console.log(`[Anti-Hallucination Stream] Redirecting get_my_todos to crm_get_members_by_plan for "${planName}"`);
            fnName = 'crm_get_members_by_plan';
            fnArgs = { plan: planName };
          }
        }

        // REROUTE GUARD 2: If model called crm_get_members when asking about birthdays, redirect to crm_get_birthdays
        if (fnName === 'crm_get_members' && isBirthdayContext(messages, lastUserMessage)) {
          console.log(`[Anti-Hallucination Stream] Redirecting ${fnName} to crm_get_birthdays for birthday context`);
          fnName = 'crm_get_birthdays';
          fnArgs = { filter: getBirthdayFilterFromContext(messages, lastUserMessage) };
        }

        const toolResult = await executeTool(fnName, fnArgs, user);

        toolCallMessages.push({
          role: 'tool',
          content: JSON.stringify(toolResult),
          name: fnName
        });
      }

      onStatus?.('Formulating response…');

      const streamResponse = await ollama.chat({
        model: OLLAMA_MODEL,
        messages: toolCallMessages,
        options: {
          temperature: 0.1,
          num_ctx: OLLAMA_NUM_CTX
        },
        stream: true
      });

      for await (const chunk of streamResponse) {
        if (isAborted?.()) break;
        const delta = chunk.message?.content || '';
        if (delta) onToken(delta);
      }
      return;
    }

    // Auto-healing: Did model output stringified JSON into content?
    const extracted = extractToolCallFromText(response.message?.content);
    if (extracted && extracted.name) {
      onStatus?.('Retrieving your data…');
      const toolResult = await executeTool(extracted.name, extracted.args, user);

      onStatus?.('Formulating response…');
      const followUpMessages = [
        ...fullMessages,
        { role: 'assistant', content: 'Let me look that up for you.' },
        { role: 'tool', content: JSON.stringify(toolResult), name: extracted.name },
        { role: 'user', content: 'Please summarize this information clearly in friendly markdown without showing any JSON code.' }
      ];

      const followUpStream = await ollama.chat({
        model: OLLAMA_MODEL,
        messages: followUpMessages,
        options: {
          temperature: 0.1,
          num_ctx: OLLAMA_NUM_CTX
        },
        stream: true
      });

      for await (const chunk of followUpStream) {
        if (isAborted?.()) break;
        const delta = chunk.message?.content || '';
        if (delta) onToken(delta);
      }
      return;
    }

    // Direct conversational answer without tools
    let directContent = response.message?.content || '';

    // Safety guard: If model hallucinated JSON, tool syntax, or function call phrasing in direct content
    if (
      directContent.includes('{"name"') ||
      directContent.includes('"parameters"') ||
      /function\s+call/i.test(directContent) ||
      /since you didn't specify a function/i.test(directContent)
    ) {
      directContent = await generateFallbackResponse(user, lastUserMessage, messages);
    }

    // Safety guard 2: If model hallucinated and answered an out-of-scope query
    if (isOutOfScopeQuery(lastUserMessage)) {
      directContent = OUT_OF_SCOPE_RESPONSE;
    }

    // Safety guard 3: If model claimed "no tasks in the list" when user asked for CRM members/label
    if (
      isCrmLabelQuery(lastUserMessage, messages) &&
      /no\s+tasks?\s+in\s+the\s+list/i.test(directContent)
    ) {
      console.log('[Anti-Hallucination Stream] Overriding task mistake with CRM label data');
      directContent = await generateFallbackResponse(user, lastUserMessage, messages);
    }

    await streamTextChunks(directContent, onToken, { isAborted, delayMs: 14 });
  } catch (err) {
    console.error('[Ollama Stream Error] Fallback triggered:', err.message);
    const fallbackText = await generateFallbackResponse(user, lastUserMessage);
    await streamTextChunks(fallbackText, onToken, { isAborted, delayMs: 14 });
  }
}
