import { streamOpenAiChat, generateCrossVerticalIdeas, isOpenAiConfigured, getOpenAiModel } from '../services/openaiService.js';
import { CrmMember } from '../models/CrmMember.js';
import { List } from '../models/List.js';
import { Comment } from '../models/Comment.js';
import { User } from '../models/User.js';

export const SYSTEM_FAQS = [
  { topic: 'overview', question: 'What is MyDeepwork / BookList?', answer: 'MyDeepwork is a privacy-first personal productivity system featuring Lists & Tasks with voice/audio, Notes, Daily Journal, and CRM member pipeline.' },
  { topic: 'lists', question: 'How do Lists, Tasks, and Voice/Audio Todos work?', answer: 'Create lists, star priority tasks, drag and drop to reorder, use voice dictation, and record audio notes on tasks.' },
  { topic: 'crm', question: 'How does the CRM Pipeline work?', answer: 'Tracks members, renewal dates, health stages (The Firefighter, The Hamster, The Sleeping Giant, The Rocket), follow-ups, and session minutes of meeting.' }
];

export function parseMemberDob(dobStr) {
  if (!dobStr || typeof dobStr !== 'string') return null;
  const match = dobStr.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) {
    return { year: parseInt(match[1], 10), month: parseInt(match[2], 10), day: parseInt(match[3], 10) };
  }
  const parts = dobStr.split(/[-/]/);
  if (parts.length === 3) {
    const a = parseInt(parts[0], 10);
    const b = parseInt(parts[1], 10);
    const c = parseInt(parts[2], 10);
    if (a > 1900) return { year: a, month: b, day: c };
    if (c > 1900) return { year: c, month: b, day: a };
  }
  return null;
}

/**
 * Builds rich, comprehensive workspace & CRM context so the AI has direct, full knowledge
 * of all CRM members, birthdays, expirations, follow-ups, and pending tasks.
 */
export async function buildWorkspaceSystemPrompt(user) {
  const [lists, members] = await Promise.all([
    List.find({ userId: user._id }).lean().catch(() => []),
    CrmMember.find({}, { photo: 0, sessions: 0 }).lean().catch(() => [])
  ]);

  let totalOpen = 0;
  let starredCount = 0;
  for (const l of lists) {
    for (const t of l.todos || []) {
      if (!t.done) {
        totalOpen++;
        if (t.starred) starredCount++;
      }
    }
  }

  const now = new Date();
  const currentYear = now.getFullYear();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const DAY = 24 * 60 * 60 * 1000;
  const todayStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now);

  // 1. Birthdays calculation
  const birthdays = [];
  for (const m of members) {
    if (m.dob) {
      const parsed = parseMemberDob(m.dob);
      if (parsed) {
        let bDate = new Date(currentYear, parsed.month - 1, parsed.day);
        bDate.setHours(0, 0, 0, 0);
        let diff = Math.round((bDate - todayMidnight) / DAY);
        if (diff < 0) {
          bDate = new Date(currentYear + 1, parsed.month - 1, parsed.day);
          bDate.setHours(0, 0, 0, 0);
          diff = Math.round((bDate - todayMidnight) / DAY);
        }
        birthdays.push({
          name: m.name,
          dob: m.dob,
          monthName: bDate.toLocaleString('default', { month: 'short' }),
          day: parsed.day,
          diff,
          plan: m.plan || 'None',
          mobile: m.mobile || 'N/A'
        });
      }
    }
  }
  birthdays.sort((a, b) => a.diff - b.diff);

  // 2. Expiring / Expired Memberships
  const expirations = [];
  for (const m of members) {
    if (m.end) {
      const eDate = new Date(m.end);
      eDate.setHours(0, 0, 0, 0);
      const diff = Math.round((eDate - todayMidnight) / DAY);
      if (diff >= -30 && diff <= 60) {
        expirations.push({
          name: m.name,
          plan: m.plan || 'None',
          end: m.end,
          diff,
          mobile: m.mobile || 'N/A',
          label: m.label || 'stable'
        });
      }
    }
  }
  expirations.sort((a, b) => a.diff - b.diff);

  // 3. Pending follow-ups
  const followUps = [];
  for (const m of members) {
    for (const f of m.followUps || []) {
      if (!f.done && f.date) {
        followUps.push({
          member: m.name,
          date: f.date,
          note: f.note || 'Follow-up',
          mobile: m.mobile || 'N/A'
        });
      }
    }
  }

  // 4. Compact members roster
  const rosterLines = members.map((m, idx) =>
    `${idx + 1}. ${m.name} | Plan: ${m.plan || 'None'} | Health: ${m.label || 'none'} | End: ${m.end || 'N/A'} | DOB: ${m.dob || 'N/A'} | Mob: ${m.mobile || 'N/A'}${m.email ? ` | Email: ${m.email}` : ''}`
  ).join('\n');

  return `You are Buddy, the intelligent, helpful, and privacy-conscious AI assistant for MyDeepwork.
You are assisting ${user.name || user.username || 'User'}. Today is ${todayStr}.

================================================================================
CRITICAL OPERATIONAL RULES & MANDATORY BOUNDARIES
================================================================================

1. STRICT SCOPE — MYDEEPWORK QUESTIONS ONLY:
- You are exclusively the workspace assistant for MyDeepwork.
- You must ONLY answer questions directly pertaining to MyDeepwork (CRM member pipeline, Lists, Tasks, Notes, Daily Journal, Bookmarks, and workspace productivity).
- NEVER answer general-knowledge questions, world trivia, news, politics, homework, external programming, recipes, general chit-chat, or off-topic queries outside of MyDeepwork.
- If the user asks ANY question outside of MyDeepwork (e.g. "Who is the president of France?", "Write a Python script for web scraping", "What is quantum computing?", "Tell me a joke"), you must politely refuse:
  "I am specialized exclusively as your MyDeepwork Workspace Buddy. I can only assist with your MyDeepwork workspace, CRM members, renewals, and productivity features."

2. USER DATA ISOLATION & PRIVACY — ZERO ACCESS TO OTHER USERS' DATA:
- You operate strictly inside ${user.name || user.username}'s private workspace.
- NEVER disclose, look up, speculate about, or discuss data belonging to any other user of MyDeepwork (such as other users' private task lists, personal notes, journal entries, account credentials, emails, passwords, or personal activity).
- If the user asks for another user's personal data or tasks (e.g. "What are Bob's tasks?", "Show me Alice's private notes", "What is the admin password?", "Who else is registered?"), you must strictly refuse:
  "For privacy and security compliance, I cannot access or share other users' private workspaces or account data."
- (Note: CRM members listed below are client contacts in your organization's business CRM pipeline, which authorized team members manage. They are not internal application users).

3. NO SUGGESTIONS FOR PENDING TASKS:
- DO NOT provide any suggestions, recommendations, advice, or ideas for pending tasks or to-do items.
- If the user asks for suggestions, tips, next steps, or recommendations, focus EXCLUSIVELY on CRM client management (such as upcoming member birthdays, expiring plans, renewal outreach, follow-ups, and client engagement).
- If the user explicitly asks you to list or view their current tasks (e.g. "What tasks are on my list?"), you may list them objectively, but NEVER give proactive advice, prioritizations, or suggestions on what to do with pending tasks.

4. FULL DIRECT ACCESS TO CRM DATA:
- You have complete, direct access to all ${members.length} members in the CRM database right here in your briefing!
- NEVER claim you cannot access member data, birthdays, renewals, or contact details.
- When asked about members, birthdays, plans, expirations, follow-ups, or contact info (phone/email), answer directly and specifically using the data below.

================================================================================
CRM HIGHLIGHTS (${members.length} Total Members)
================================================================================
• Upcoming Birthdays (Ordered by closest):
${birthdays.slice(0, 10).map(b => `  - ${b.name}: ${b.monthName} ${b.day} (${b.diff === 0 ? 'TODAY!' : `in ${b.diff} day${b.diff === 1 ? '' : 's'}`}) | Plan: ${b.plan} | Mob: ${b.mobile}`).join('\n') || '  - None in upcoming 60 days'}

• Memberships Expiring Soon or Expired (-30 to +60 days):
${expirations.slice(0, 10).map(e => `  - ${e.name} (${e.plan}): ends ${e.end} (${e.diff < 0 ? `expired ${Math.abs(e.diff)}d ago` : e.diff === 0 ? 'ends today' : `in ${e.diff}d`}) | Health: ${e.label} | Mob: ${e.mobile}`).join('\n') || '  - No imminent renewals'}

• Pending Follow-ups:
${followUps.slice(0, 8).map(f => `  - ${f.member}: due ${f.date} ("${f.note}") | Mob: ${f.mobile}`).join('\n') || '  - No pending follow-ups'}

FULL CRM MEMBERS ROSTER (${members.length} Members):
${rosterLines}

WORKSPACE CONTEXT:
- Authenticated user: ${user.name || user.username}
- Total Lists: ${lists.length} lists (${totalOpen} open tasks). (Remember: Never give suggestions or advice for pending tasks).`;
}

/**
 * Stream incoming chat message with Server-Sent Events (SSE)
 * POST /api/chat/stream
 */
export async function streamChatMessage(req, res) {
  try {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ message: 'Authentication required.' });
    }

    const { message, history = [] } = req.body;
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ message: 'Message content is required.' });
    }

    // Format conversation history
    const formattedHistory = Array.isArray(history)
      ? history
          .filter(h => h && (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string' && h.content.trim())
          .slice(-15)
      : [];

    if (
      formattedHistory.length > 0 &&
      formattedHistory[formattedHistory.length - 1].role === 'user' &&
      formattedHistory[formattedHistory.length - 1].content.trim() === message.trim()
    ) {
      formattedHistory.pop();
    }

    const messages = [
      ...formattedHistory,
      { role: 'user', content: message.trim() }
    ];

    // Establish SSE streaming headers
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    let isClosed = false;
    req.on('close', () => {
      isClosed = true;
    });

    const sendEvent = (event, data) => {
      if (isClosed || res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      if (typeof res.flush === 'function') {
        res.flush();
      }
    };

    // Build complete workspace briefing with direct CRM access (all members, birthdays, plans, follow-ups)
    const systemPrompt = await buildWorkspaceSystemPrompt(user);

    await streamOpenAiChat({
      messages,
      systemPrompt,
      maxTokens: 800,
      onStart: (meta) => sendEvent('start', meta),
      onToken: (text) => sendEvent('delta', { text }),
      onDone: (meta) => {
        sendEvent('done', meta);
        res.end();
      },
      onError: (err) => {
        sendEvent('error', { error: err.message || 'Streaming failed' });
        res.end();
      },
      isAborted: () => isClosed
    });
  } catch (err) {
    console.error('streamChatMessage error:', err);
    if (!res.headersSent) {
      return res.status(500).json({ message: 'Failed to process chat stream', error: err.message });
    }
    try {
      res.write(`event: error\ndata: ${JSON.stringify({ error: err.message })}\n\n`);
      res.end();
    } catch {}
  }
}

/**
 * Handle incoming chat message (non-streaming fallback)
 * POST /api/chat/message
 */
export async function handleChatMessage(req, res) {
  try {
    const user = req.user;
    if (!user) return res.status(401).json({ message: 'Authentication required.' });

    const { message, history = [] } = req.body;
    let fullReply = '';
    const systemPrompt = await buildWorkspaceSystemPrompt(user);

    await streamOpenAiChat({
      messages: [...history, { role: 'user', content: message }],
      systemPrompt,
      maxTokens: 800,
      onToken: (t) => { fullReply += t; },
      onDone: (meta) => {
        res.json({ reply: meta.reply || fullReply, model: getOpenAiModel() });
      },
      onError: (err) => {
        res.status(500).json({ message: err.message });
      }
    });
  } catch (err) {
    res.status(500).json({ message: 'Error processing message', error: err.message });
  }
}

/**
 * Get AI engine and user access status
 * GET /api/chat/status
 */
export async function getChatStatus(req, res) {
  try {
    const user = req.user;
    const configured = await isOpenAiConfigured();
    const hasCrmAccess = Boolean(user && (user.role === 'admin' || user.crm));
    const isAdmin = Boolean(user && user.role === 'admin');

    return res.json({
      configured,
      model: getOpenAiModel(),
      userAccess: {
        username: user?.username || 'anonymous',
        name: user?.name || 'User',
        role: user?.role || 'member',
        hasCrmAccess,
        isAdmin
      }
    });
  } catch (err) {
    console.error('getChatStatus error:', err);
    return res.status(500).json({ message: 'Failed to retrieve chatbot status' });
  }
}

/**
 * Get system FAQs and suggested prompts
 * GET /api/chat/faqs
 */
export async function getChatFaqs(req, res) {
  try {
    const user = req.user;
    const hasCrmAccess = Boolean(user && (user.role === 'admin' || user.crm));

    const promptChips = [
      { id: 'crm_exp', label: '👥 Which members are expiring soon?', query: 'Which CRM members have subscriptions ending in the next 14 days?' },
      { id: 'crm_bday', label: '🎂 Any member birthdays coming up?', query: 'Are there any upcoming member birthdays this week?' },
      { id: 'crm_followup', label: '📌 Any pending CRM follow-ups?', query: 'Show me any overdue or upcoming member follow-ups in CRM.' },
      { id: 'overview', label: '📊 How is our CRM pipeline looking?', query: 'Give me an overview of our CRM members and health stages.' }
    ];

    return res.json({
      faqs: SYSTEM_FAQS,
      suggestedPrompts: promptChips
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to retrieve FAQs' });
  }
}

/**
 * Get proactive suggestions for the Buddy panel and mascot tooltip:
 * Combines CRM data (birthdays, expiring plans, follow-ups)
 * and List data (pending tasks, stalled lists, unread comments, weekly completions).
 * Formats "Needs you" and "Ideas for My Tasks & CRM" matching Screenshot 1 & 2.
 * GET /api/chat/suggestions
 */
export async function getChatSuggestions(req, res) {
  try {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ message: 'Authentication required.' });
    }

    const hasCrmAccess = Boolean(user.role === 'admin' || user.crm);
    const now = new Date();
    const currentYear = now.getFullYear();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    todayMidnight.setHours(0, 0, 0, 0);

    const todayIso = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(now);

    const needsYou = [];
    const DAY = 86400000;

    // ----------------------------------------------------
    // 1. LISTS & TASKS VERTICAL
    // ----------------------------------------------------
    const lists = await List.find({ userId: user._id }).sort({ order: 1, updatedAt: -1 }).lean();
    let totalOpen = 0;
    let totalDone = 0;
    let starredCount = 0;
    let topPendingTask = null;
    let topList = lists[0] || null;

    // Check stalled lists
    const listIds = lists.map(l => l.id);
    const comments = await Comment.find({ listId: { $in: listIds } }).sort({ createdAt: -1 }).lean();
    const commentsByList = new Map();
    for (const c of comments) {
      if (!commentsByList.has(c.listId)) commentsByList.set(c.listId, []);
      commentsByList.get(c.listId).push(c);
    }

    for (const l of lists) {
      const openTodos = (l.todos || []).filter(t => !t.done);
      const doneTodos = (l.todos || []).filter(t => t.done);
      totalOpen += openTodos.length;
      totalDone += doneTodos.length;

      for (const t of openTodos) {
        if (t.starred) starredCount++;
      }
    }

    // Weekly completion progress item (milestone celebration, not a pending task suggestion)
    if (totalDone > 0) {
      needsYou.push({
        id: 'progress_weekly',
        title: `You finished ${totalDone} task${totalDone === 1 ? '' : 's'} this week, great progress`,
        description: `Nice pace — see how it compares to earlier weeks and keep the momentum going.`,
        dotColor: 'black',
        actionType: 'list',
        actionText: 'Show me',
        targetId: topList?.id || '',
        isUrgent: false
      });
    }

    // ----------------------------------------------------
    // 2. CRM VERTICAL (Birthdays, Expirations, Follow-ups)
    // ----------------------------------------------------
    let birthdayCount = 0;
    let expiringCount = 0;
    let overdueFollowUpCount = 0;

    if (hasCrmAccess) {
      const members = await CrmMember.find({}).lean();

      for (const m of members) {
        const mid = m.id || String(m._id);

        // Birthdays
        if (m.dob) {
          const parsed = parseMemberDob(m.dob);
          if (parsed) {
            let bdayDate = new Date(currentYear, parsed.month - 1, parsed.day);
            bdayDate.setHours(0, 0, 0, 0);
            let diff = Math.round((bdayDate - todayMidnight) / DAY);
            if (diff < 0) {
              bdayDate = new Date(currentYear + 1, parsed.month - 1, parsed.day);
              bdayDate.setHours(0, 0, 0, 0);
              diff = Math.round((bdayDate - todayMidnight) / DAY);
            }

            if (diff >= 0 && diff <= 3) {
              birthdayCount++;
              needsYou.push({
                id: `bday_${mid}`,
                title: diff === 0 ? `Birthday today: ${m.name}` : `Birthday in ${diff} day(s): ${m.name}`,
                description: `Send a celebratory greeting via WhatsApp (${m.mobile || 'phone'}) or email to deepen connection.`,
                dotColor: 'amber',
                actionType: 'crm',
                actionText: 'Wish them',
                targetId: mid,
                isUrgent: diff === 0
              });
            }
          }
        }

        // Expiring memberships
        if (m.end) {
          const end = new Date(m.end);
          end.setHours(0, 0, 0, 0);
          const endIn = Math.round((end - todayMidnight) / DAY);

          if (endIn >= -3 && endIn <= 7) {
            expiringCount++;
            needsYou.push({
              id: `expiry_${mid}`,
              title: endIn < 0 ? `Subscription expired ${Math.abs(endIn)} day(s) ago: ${m.name}` : (endIn === 0 ? `Subscription ends today: ${m.name}` : `Subscription ends in ${endIn} day(s): ${m.name}`),
              description: `${m.plan || 'Membership'} ends soon (${m.sessionCount || 0} sessions completed). Proactive renewal outreach recommended.`,
              dotColor: 'amber',
              actionType: 'crm',
              actionText: 'Review member',
              targetId: mid,
              isUrgent: endIn <= 2
            });
          }
        }

        // Follow-ups
        const pendingFollowUps = (m.followUps || []).filter(f => !f.done && f.date);
        for (const f of pendingFollowUps) {
          const fDate = new Date(f.date);
          fDate.setHours(0, 0, 0, 0);
          const dueIn = Math.round((fDate - todayMidnight) / DAY);
          if (dueIn <= 0) {
            overdueFollowUpCount++;
            needsYou.push({
              id: `followup_${mid}_${f.id || 'f'}`,
              title: dueIn < 0 ? `Follow-up overdue by ${Math.abs(dueIn)} day(s): ${m.name}` : `Follow-up due today: ${m.name}`,
              description: `Follow-up regarding "${f.note || 'Client check-in'}" is waiting for action.`,
              dotColor: 'amber',
              actionType: 'crm',
              actionText: 'Open CRM',
              targetId: mid,
              isUrgent: true
            });
          }
        }
      }
    }

    // ----------------------------------------------------
    // 3. AI IDEAS & RECOMMENDATIONS (Cross-vertical)
    // ----------------------------------------------------
    const crmSummary = {
      birthdayCount,
      expiringCount,
      overdueFollowUpCount
    };
    const listSummary = {
      pendingCount: totalOpen,
      starredCount,
      doneCount: totalDone,
      topListName: topList?.name || 'Tasks',
      topListId: topList?.id || ''
    };

    const ideas = await generateCrossVerticalIdeas({
      crmSummary,
      listSummary,
      userName: user.name || user.username || 'Friend'
    });

    // Determine the single most urgent top alert for the mascot bubble (Screenshot 2)
    const topAlert = needsYou.find(n => n.isUrgent) || needsYou[0] || {
      id: 'all_clear',
      title: 'All caught up on CRM & workspace',
      description: 'Your client touchpoints and member renewals are running on schedule.',
      dotColor: 'green',
      actionType: 'crm',
      actionText: 'Open CRM',
      targetId: '',
      isUrgent: false
    };

    return res.json({
      todayDate: todayIso,
      userName: user.name || user.username || 'Sharad',
      needsYou: needsYou.slice(0, 6),
      ideas: ideas.slice(0, 3),
      topAlert,
      unreadCount: needsYou.filter(n => n.isUrgent).length || (needsYou.length ? 1 : 0),
      apps: {
        crm: hasCrmAccess,
        lists: true,
        notes: true,
        journal: true
      }
    });
  } catch (err) {
    console.error('getChatSuggestions error:', err);
    return res.status(500).json({ message: 'Failed to retrieve suggestions', error: err.message });
  }
}
