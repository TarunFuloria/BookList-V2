import { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { chatAPI } from '../services/api';
import { SparklesIcon, XIcon } from './Icons';

/**
 * Format markdown bold text inside greeting strings
 */
function renderHighlightedText(text) {
  if (!text) return null;
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} className="ai-speech-bold">{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

/**
 * Generates first-person conversational dialogue from the AI
 */
function getAiSpeechGreeting(displayName, suggestions) {
  const { todayBirthdays = [], upcomingBirthdays = [], expiringMembers = [], oldPendingTasks = [] } = suggestions;
  const name = displayName || 'there';

  // 1. Birthday Today takes highest priority
  if (todayBirthdays.length > 0) {
    const b = todayBirthdays[0];
    const planText = b.plan ? ` (${b.plan})` : '';
    const otherText = todayBirthdays.length > 1
      ? ` and ${todayBirthdays.length - 1} other member${todayBirthdays.length > 2 ? 's' : ''}`
      : '';

    return {
      headline: `Today is ${b.name}'s Birthday!`,
      body: `🎉 Hey ${name}! Today is **${b.name}**'s birthday${planText}${otherText}! 🎂 Would you like me to draft a warm, personalized greeting for them?`,
      primaryAction: `Draft Wish for ${b.name} ✨`,
      prompt: `Today is ${b.name}'s birthday! 🎉 (Plan: ${b.plan || 'CRM Member'}, DOB: ${b.dob}). Please draft a warm, heartfelt birthday greeting message I can send them.`
    };
  }

  // 2. Upcoming Birthdays (within next 7-14 days)
  if (upcomingBirthdays.length > 0) {
    const b = upcomingBirthdays[0];
    const dayStr = b.daysUntil === 1 ? 'tomorrow' : `in ${b.daysUntil} days`;
    let body = `👋 Hey ${name}! Just a heads-up that **${b.name}**'s birthday is ${dayStr} (🎂 ${b.dob})!`;

    if (expiringMembers.length > 0) {
      body += ` Also, **${expiringMembers[0].name}**'s ${expiringMembers[0].plan} plan expires in ${expiringMembers[0].daysLeft}d.`;
    }

    return {
      headline: `Upcoming Birthday: ${b.name} (${dayStr})`,
      body,
      primaryAction: `Prepare Wish for ${b.name} ✨`,
      prompt: `CRM member ${b.name}'s birthday is coming up ${dayStr} (DOB: ${b.dob}, Plan: ${b.plan || 'CRM Member'}). What should we prepare? Please draft a friendly birthday greeting.`
    };
  }

  // 3. Expiring CRM Memberships
  if (expiringMembers.length > 0) {
    const m = expiringMembers[0];
    const leftStr = m.daysLeft === 0 ? 'today' : `in ${m.daysLeft} days`;
    return {
      headline: `CRM Renewal: ${m.name}`,
      body: `⏳ Hey ${name}! **${m.name}**'s ${m.plan} membership expires ${leftStr}. Shall I help draft a polite renewal follow-up?`,
      primaryAction: `Draft Renewal Reminder ✨`,
      prompt: `CRM member ${m.name}'s ${m.plan} plan is expiring ${leftStr}. Please draft a polite, professional renewal reminder message.`
    };
  }

  // 4. Old Unfinished Tasks
  if (oldPendingTasks.length > 0) {
    const t = oldPendingTasks[0];
    return {
      headline: `Task Needs Attention`,
      body: `📝 Hey ${name}! You have an older task **"${t.text}"** open for ${t.ageDays} days in **${t.listName}**. Want help prioritizing or wrapping it up?`,
      primaryAction: `Prioritize Task ✨`,
      prompt: `I have an older unfinished task "${t.text}" in list "${t.listName}" that has been open for ${t.ageDays} days. Help me break it down or prioritize it.`
    };
  }

  return null;
}

/**
 * Illustrated AI Robot Mascot matching the user's reference design:
 * - Antenna with round ball and subtle signal pulse
 * - Pill-shaped robot head with screen visor and friendly blinking eyes
 * - Floating thought bubble with 3 animated bouncing dots
 * - Soft organic circular mint/emerald backdrop
 */
const AiMascotIllustration = () => {
  return (
    <div className="ai-mascot-wrapper" aria-hidden="true">
      {/* Soft circular pastel background */}
      <div className="ai-mascot-circle">
        {/* Floating thought bubble with dots "..." */}
        <div className="ai-floating-thought-bubble">
          <span className="ai-bubble-dot dot-1" />
          <span className="ai-bubble-dot dot-2" />
          <span className="ai-bubble-dot dot-3" />
          <div className="ai-bubble-tail" />
        </div>

        {/* Cute Robot Vector */}
        <svg
          className="ai-robot-svg"
          viewBox="0 0 100 110"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Antenna stem & ball */}
          <line x1="50" y1="22" x2="50" y2="10" stroke="#1e293b" strokeWidth="3.5" strokeLinecap="round" className="robot-antenna-stem" />
          <circle cx="50" cy="8" r="5" fill="#1e293b" className="robot-antenna-ball" />
          <circle cx="50" cy="8" r="8.5" stroke="#10b981" strokeWidth="1.5" className="robot-antenna-ring" />

          {/* Robot Head Outline */}
          <rect
            x="18"
            y="22"
            width="64"
            height="52"
            rx="22"
            fill="#ffffff"
            stroke="#1e293b"
            strokeWidth="3.5"
            className="robot-head"
          />

          {/* Dark Visor Screen */}
          <rect
            x="26"
            y="32"
            width="48"
            height="32"
            rx="14"
            fill="#1e293b"
            className="robot-visor"
          />

          {/* Eyes (Blinking animation) */}
          <g className="robot-eyes-group">
            <ellipse cx="39" cy="48" rx="5.5" ry="5.5" fill="#ffffff" />
            <ellipse cx="61" cy="48" rx="5.5" ry="5.5" fill="#ffffff" />
            <circle cx="41.5" cy="46" r="1.5" fill="#10b981" />
            <circle cx="63.5" cy="46" r="1.5" fill="#10b981" />
          </g>

          {/* Body / Shoulders */}
          <path
            d="M 28 80 C 28 88 18 96 12 108 L 88 108 C 82 96 72 88 72 80 Z"
            fill="#ffffff"
            stroke="#1e293b"
            strokeWidth="3.5"
            strokeLinejoin="round"
            className="robot-body"
          />
          {/* Detail Line on Torso */}
          <path
            d="M 42 92 L 58 92"
            stroke="#94a3b8"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
};

/**
 * AI Suggestion Mascot & Speech Bubble Popup
 * Appears when user opens the app, speaking directly to the user
 * with timely intel on birthdays, renewals, and tasks.
 */
export const BirthdayBanner = () => {
  const { session } = useApp();
  const [greeting, setGreeting] = useState(null);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!session) return;

    const checkSuggestions = async () => {
      try {
        const today = new Date();
        const todayIso = today.toISOString().slice(0, 10);
        const seenKey = `ai_suggestions_popup_seen_${session._id || session.username}_${todayIso}`;

        // Don't show again if already dismissed in this browser session today
        if (sessionStorage.getItem(seenKey)) return;

        const data = await chatAPI.getSuggestions();
        if (!data) return;

        const displayName = session.name || (session.username ? session.username.charAt(0).toUpperCase() + session.username.slice(1) : 'there');
        const speech = getAiSpeechGreeting(displayName, data);

        if (speech) {
          setGreeting(speech);
          setVisible(true);

          // Auto-hide after 12 seconds if not interacted
          timerRef.current = setTimeout(() => {
            setVisible(false);
            sessionStorage.setItem(seenKey, 'true');
          }, 12000);
        }
      } catch (err) {
        console.warn('AI suggestions popup check:', err.message);
      }
    };

    // Small delay on app open so page layout settles smoothly
    const timeout = setTimeout(checkSuggestions, 1400);
    return () => {
      clearTimeout(timeout);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [session]);

  const handleClose = () => {
    setVisible(false);
    if (session) {
      const todayIso = new Date().toISOString().slice(0, 10);
      sessionStorage.setItem(`ai_suggestions_popup_seen_${session._id || session.username}_${todayIso}`, 'true');
    }
    if (timerRef.current) clearTimeout(timerRef.current);
  };

  const handleTriggerAiPrompt = (prompt) => {
    handleClose();
    window.dispatchEvent(
      new CustomEvent('mydeepwork:ask-ai', {
        detail: { prompt }
      })
    );
  };

  if (!visible || !greeting) return null;

  return (
    <div
      className="ai-speech-popup-container animate-ai-pop-in"
      role="alert"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* 1. Cute Illustrated AI Mascot (Image 2) */}
      <AiMascotIllustration />

      {/* 2. Speech Bubble with Pointer Tail, Message, and Close Cross Icon */}
      <div className="ai-speech-bubble-box">
        {/* Tail pointing toward the robot */}
        <div className="ai-speech-bubble-tail" />
        <div className="ai-speech-bubble-tail-inner" />

        {/* Bubble Header */}
        <div className="ai-speech-header">
          <div className="ai-speech-title-tag">
            <span className="ai-speech-status-dot" />
            <span className="ai-speech-title-text">MyDeepwork AI</span>
          </div>
          <button
            type="button"
            className="ai-speech-close-btn"
            onClick={handleClose}
            aria-label="Dismiss AI suggestion"
            title="Dismiss suggestion (12s)"
          >
            <XIcon size={14} />
          </button>
        </div>

        {/* Bubble Conversational Dialogue */}
        <div className="ai-speech-body">
          <div className="ai-speech-headline">{greeting.headline}</div>
          <div className="ai-speech-text">
            {renderHighlightedText(greeting.body)}
          </div>
        </div>

        {/* Quick Action Buttons */}
        <div className="ai-speech-actions">
          <button
            type="button"
            className="btn sm ai-speech-btn-primary"
            onClick={() => handleTriggerAiPrompt(greeting.prompt)}
          >
            <SparklesIcon size={13} />
            <span>{greeting.primaryAction}</span>
          </button>
          <button
            type="button"
            className="btn ghost sm ai-speech-btn-secondary"
            onClick={handleClose}
          >
            Dismiss
          </button>
        </div>

        {/* 12-Second Progress Countdown Bar */}
        <div className="ai-speech-timer-track">
          <div className={`ai-speech-timer-bar ${paused ? 'paused' : 'running'}`} />
        </div>
      </div>
    </div>
  );
};

export const AiSuggestionsPopup = BirthdayBanner;
