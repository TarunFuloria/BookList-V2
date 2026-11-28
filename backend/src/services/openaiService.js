import { Config } from '../models/Config.js';

let cachedDbKey = null;
let lastKeyFetchTime = 0;

/**
 * Retrieves the OpenAI API key from process.env or MongoDB Config
 */
export async function getOpenAiApiKey() {
  if (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim()) {
    return process.env.OPENAI_API_KEY.trim();
  }

  const now = Date.now();
  if (cachedDbKey !== null && now - lastKeyFetchTime < 60000) {
    return cachedDbKey;
  }

  try {
    const cfg = await Config.findOne({ key: 'app' }).lean();
    cachedDbKey = cfg?.openaiConfig?.apiKey || '';
    lastKeyFetchTime = now;
    return cachedDbKey;
  } catch {
    return '';
  }
}

/**
 * Returns the configured OpenAI model, defaulting to cost-efficient gpt-4o-mini
 */
export function getOpenAiModel() {
  return process.env.OPENAI_MODEL || 'gpt-4o-mini';
}

/**
 * Checks if OpenAI is configured
 */
export async function isOpenAiConfigured() {
  const key = await getOpenAiApiKey();
  return Boolean(key && key.startsWith('sk-'));
}

/**
 * Stream chat completions using native fetch and Server-Sent Events (SSE)
 * Designed for low latency and ultra cost-friendly token usage
 */
export async function streamOpenAiChat({
  messages = [],
  systemPrompt = '',
  onStart,
  onToken,
  onDone,
  onError,
  isAborted,
  maxTokens = 350,
  temperature = 0.4
}) {
  const apiKey = await getOpenAiApiKey();
  const model = getOpenAiModel();

  if (!apiKey) {
    // If OpenAI key is not set, provide helpful guidance fallback
    const fallbackText = "Hello! I'm your MyDeepwork Buddy. To unlock live AI streaming suggestions and chat, please set your OPENAI_API_KEY in backend/.env. In the meantime, I'm actively tracking your CRM birthdays, expiring plans, and pending list tasks in the 'For you' tab!";
    onStart?.({ model: 'local-fallback', timestamp: Date.now() });
    for (const word of fallbackText.split(' ')) {
      if (isAborted?.()) return;
      onToken?.(word + ' ');
      await new Promise(r => setTimeout(r, 25));
    }
    onDone?.({ reply: fallbackText });
    return;
  }

  const formattedMessages = [];
  if (systemPrompt) {
    formattedMessages.push({ role: 'system', content: systemPrompt });
  }

  for (const m of messages) {
    if (m && typeof m.content === 'string' && m.content.trim()) {
      formattedMessages.push({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content.trim()
      });
    }
  }

  onStart?.({ model, timestamp: Date.now() });

  try {
    const controller = new AbortController();
    const abortCheckInterval = setInterval(() => {
      if (isAborted?.()) {
        controller.abort();
        clearInterval(abortCheckInterval);
      }
    }, 100);

    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: formattedMessages,
        stream: true,
        max_tokens: maxTokens,
        temperature
      }),
      signal: controller.signal
    });

    clearInterval(abortCheckInterval);

    if (!res.ok) {
      let errBody = '';
      try {
        errBody = await res.text();
      } catch {}
      throw new Error(`OpenAI API error ${res.status}: ${errBody}`);
    }

    if (!res.body) {
      throw new Error('ReadableStream not supported on response');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let fullReply = '';

    while (true) {
      if (isAborted?.()) {
        await reader.cancel();
        break;
      }

      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(':')) continue;

        if (trimmed === 'data: [DONE]') {
          onDone?.({ reply: fullReply });
          return;
        }

        if (trimmed.startsWith('data: ')) {
          try {
            const parsed = JSON.parse(trimmed.slice(6));
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              fullReply += delta;
              onToken?.(delta);
            }
          } catch {}
        }
      }
    }

    onDone?.({ reply: fullReply });
  } catch (err) {
    if (isAborted?.()) return;
    console.error('[OpenAI Service] Streaming error:', err);
    onError?.(err);
  }
}

// In-memory cache for generated ideas to prevent repetitive OpenAI token usage
const ideasCache = new Map();

/**
 * Generate 2-3 cross-vertical AI suggestions using minimal tokens
 * Caches results for 10 minutes per context signature
 */
export async function generateCrossVerticalIdeas({ crmSummary = {}, listSummary = {}, userName = 'User' }) {
  const cacheKey = JSON.stringify({
    u: userName,
    bCount: crmSummary.birthdayCount || 0,
    eCount: crmSummary.expiringCount || 0,
    pCount: listSummary.pendingCount || 0,
    dCount: listSummary.doneCount || 0,
    date: new Date().toISOString().slice(0, 10)
  });

  const cached = ideasCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 10 * 60 * 1000) {
    return cached.ideas;
  }

  const apiKey = await getOpenAiApiKey();
  const model = getOpenAiModel();

  // If no OpenAI key, return fast deterministic recommendations immediately ($0 tokens)
  if (!apiKey) {
    const fallbackIdeas = [];
    if (crmSummary.expiringCount > 0) {
      fallbackIdeas.push({
        title: 'Plan proactive renewal outreach',
        description: `${crmSummary.expiringCount} CRM subscription(s) are nearing expiration. Initiate contact before renewal dates.`,
        actionLabel: 'Check CRM',
        targetType: 'crm',
        targetId: ''
      });
    }
    if (crmSummary.birthdayCount > 0) {
      fallbackIdeas.push({
        title: 'Celebrate upcoming member birthdays',
        description: `${crmSummary.birthdayCount} member birthday(s) coming up. A personalized wish deepens client loyalty.`,
        actionLabel: 'View birthdays',
        targetType: 'crm',
        targetId: ''
      });
    }
    if (crmSummary.overdueFollowUpCount > 0) {
      fallbackIdeas.push({
        title: 'Follow up on member check-ins',
        description: `${crmSummary.overdueFollowUpCount} CRM follow-up(s) are due or overdue. Reconnect to keep client satisfaction high.`,
        actionLabel: 'Open follow-ups',
        targetType: 'crm',
        targetId: ''
      });
    }
    if (fallbackIdeas.length === 0) {
      fallbackIdeas.push(
        {
          title: 'Plan proactive renewal outreach',
          description: 'Keep in touch with members whose plans are up for renewal to ensure smooth continuity.',
          actionLabel: 'Check CRM',
          targetType: 'crm',
          targetId: ''
        },
        {
          title: 'Celebrate member milestones',
          description: 'Track upcoming member birthdays and session milestones to deepen client loyalty.',
          actionLabel: 'View CRM',
          targetType: 'crm',
          targetId: ''
        }
      );
    }
    return fallbackIdeas.slice(0, 3);
  }

  // Cost-effective single prompt call with ~150 max tokens
  try {
    const compactContext = {
      user: userName,
      pendingTasks: listSummary.pendingCount || 0,
      starredTasks: listSummary.starredCount || 0,
      recentDone: listSummary.doneCount || 0,
      topListName: listSummary.topListName || 'Tasks',
      crmExpiring: crmSummary.expiringCount || 0,
      crmBirthdays: crmSummary.birthdayCount || 0,
      overdueFollowUps: crmSummary.overdueFollowUpCount || 0
    };

    const prompt = `Return a JSON array of exactly 2 actionable CRM client relationship and outreach ideas for ${userName}. Format: [{"title":"string (3-5 words)","description":"string (1-2 sentences)","actionLabel":"string (2-3 words)"}]. Context: ${JSON.stringify(compactContext)}. STRICT RULE: Do NOT suggest or recommend anything regarding pending tasks or todo items. Focus strictly on member renewals, birthdays, outreach, and CRM health. Reply ONLY with valid JSON.`;

    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 180,
        temperature: 0.3
      })
    });

    if (res.ok) {
      const data = await res.json();
      const content = data.choices?.[0]?.message?.content?.trim();
      const cleanJson = content.replace(/^```json/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleanJson);
      if (Array.isArray(parsed) && parsed.length > 0) {
        ideasCache.set(cacheKey, { ideas: parsed, ts: Date.now() });
        return parsed;
      }
    }
  } catch (err) {
    console.error('[OpenAI Service] Idea synthesis error:', err.message);
  }

  // Fallback if call fails
  const fallbackIdeas = [
    {
      title: 'Plan proactive renewal outreach',
      description: 'Keep in touch with members whose plans are up for renewal to ensure smooth continuity.',
      actionLabel: 'Check CRM',
      targetType: 'crm',
      targetId: ''
    },
    {
      title: 'Celebrate member milestones',
      description: 'Track upcoming member birthdays and session milestones to deepen client loyalty.',
      actionLabel: 'View CRM',
      targetType: 'crm',
      targetId: ''
    }
  ];
  return fallbackIdeas;
}
