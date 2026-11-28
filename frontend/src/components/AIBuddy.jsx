import { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { chatAPI } from '../services/api';
import './AIBuddy.css';

// Minimalist Robot Mascot Avatar matching user design
export const MascotSvg = ({
  size = 36,
  color = 'var(--ink, #111827)',
  eyeColor = 'var(--panel, #ffffff)'
}) => (
  <svg
    viewBox="0 0 100 88"
    width={size}
    height={size * 0.88}
    style={{ display: 'block', overflow: 'visible' }}
  >
    {/* Antenna Knob */}
    <circle cx="50" cy="13" r="7.5" fill={color} />
    {/* Antenna Stalk */}
    <rect x="47.5" y="19" width="5" height="14" rx="2" fill={color} />
    {/* Left Ear */}
    <path d="M 11 45 A 7 12 0 0 0 11 69 Z" fill={color} />
    {/* Right Ear */}
    <path d="M 89 45 A 7 12 0 0 1 89 69 Z" fill={color} />
    {/* Head */}
    <rect x="15" y="32" width="70" height="50" rx="16" fill={color} />
    {/* Left Eye */}
    <circle cx="35" cy="53" r="8" fill={eyeColor} />
    {/* Right Eye */}
    <circle cx="65" cy="53" r="8" fill={eyeColor} />
    {/* Smile */}
    <path
      d="M 42 69 Q 50 75 58 69"
      fill="none"
      stroke={eyeColor}
      strokeWidth="3.5"
      strokeLinecap="round"
    />
  </svg>
);

export const AIBuddy = () => {
  const { session, board, updateBoard, openCrmModal, navigate } = useApp();

  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [bubbleDismissed, setBubbleDismissed] = useState(false);
  const [showInitialBubble, setShowInitialBubble] = useState(false);
  const [isBubbleHovered, setIsBubbleHovered] = useState(false);
  const [snoozedUntil, setSnoozedUntil] = useState(() => {
    try {
      const saved = localStorage.getItem('ai_buddy_snoozed_until');
      return saved ? Number(saved) : null;
    } catch {
      return null;
    }
  });
  const [activeTab, setActiveTab] = useState('foryou'); // 'foryou' | 'chat'

  const hasShownInitialBubbleRef = useRef(false);

  const [suggestions, setSuggestions] = useState({
    needsYou: [],
    ideas: [],
    topAlert: null,
    stats: {}
  });
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  // Chat conversation state
  const [chatHistory, setChatHistory] = useState([
    {
      role: 'assistant',
      text: `Hi ${session?.name || 'there'}! I'm your workspace Buddy. I monitor your CRM, tasks, and comments to keep everything moving. Ask me anything or choose a quick action!`
    }
  ]);
  const [inputMessage, setInputMessage] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);

  const chatEndRef = useRef(null);
  const abortControllerRef = useRef(null);

  // Fetch suggestions
  const fetchSuggestions = useCallback(async () => {
    if (!session) return;
    try {
      setLoadingSuggestions(true);
      const data = await chatAPI.getSuggestions();
      if (data && (data.needsYou || data.ideas || data.topAlert)) {
        setSuggestions({
          needsYou: Array.isArray(data.needsYou) ? data.needsYou : [],
          ideas: Array.isArray(data.ideas) ? data.ideas : [],
          topAlert: data.topAlert || null,
          stats: data.stats || {}
        });
      }
    } catch (err) {
      console.warn('Failed to fetch AI Buddy suggestions:', err.message);
    } finally {
      setLoadingSuggestions(false);
    }
  }, [session]);

  // Initial load & periodic refresh (every 45s) for live changes
  useEffect(() => {
    fetchSuggestions();
    const timer = setInterval(fetchSuggestions, 45000);
    return () => clearInterval(timer);
  }, [fetchSuggestions]);

  // Re-fetch when active list or tab changes
  useEffect(() => {
    if (session) {
      const debounce = setTimeout(fetchSuggestions, 1000);
      return () => clearTimeout(debounce);
    }
  }, [board.activeId, board.tab, session, fetchSuggestions]);

  // Auto-scroll chat to bottom
  useEffect(() => {
    if (activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatHistory, streamingText, activeTab]);

  // Handle Snooze
  const handleSnooze = (e) => {
    e?.stopPropagation?.();
    e?.preventDefault?.();
    const until = Date.now() + 30 * 60 * 1000; // Snooze 30 mins
    setSnoozedUntil(until);
    try {
      localStorage.setItem('ai_buddy_snoozed_until', String(until));
    } catch {
      // ignore storage errors
    }
    setShowInitialBubble(false);
    setBubbleDismissed(true);
  };

  const handleCloseBubble = (e) => {
    e?.stopPropagation?.();
    e?.preventDefault?.();
    setShowInitialBubble(false);
    setBubbleDismissed(true);
  };

  const isSnoozed = snoozedUntil && Date.now() < snoozedUntil;

  // Show suggestions bubble once when user opens the app
  useEffect(() => {
    if (
      session &&
      !hasShownInitialBubbleRef.current &&
      !isOpen &&
      !bubbleDismissed &&
      !isSnoozed &&
      suggestions.topAlert
    ) {
      hasShownInitialBubbleRef.current = true;
      setShowInitialBubble(true);
    }
  }, [session, isOpen, bubbleDismissed, isSnoozed, suggestions.topAlert]);

  // Auto-hide the initial bubble after a few seconds (unless hovered)
  useEffect(() => {
    if (!showInitialBubble || isBubbleHovered) return;
    const hideTimer = setTimeout(() => {
      setShowInitialBubble(false);
      setBubbleDismissed(true);
    }, 6000);
    return () => clearTimeout(hideTimer);
  }, [showInitialBubble, isBubbleHovered]);

  const showBubble = showInitialBubble && !isOpen && !bubbleDismissed && !isSnoozed;

  const unreadCount = (suggestions.needsYou?.length || 0) + (suggestions.ideas?.length || 0);

  // Send message with streaming
  const handleSendMessage = async (textToSend) => {
    const query = (textToSend || inputMessage).trim();
    if (!query || isStreaming) return;

    // Switch to chat tab if currently on foryou
    if (activeTab !== 'chat') {
      setActiveTab('chat');
    }
    if (!isOpen) {
      setIsOpen(true);
    }

    const newUserMsg = { role: 'user', text: query };
    const nextHistory = [...chatHistory, newUserMsg];
    setChatHistory(nextHistory);
    setInputMessage('');
    setIsStreaming(true);
    setStreamingText('');

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    let accumulated = '';
    try {
      await chatAPI.streamMessage(
        query,
        nextHistory.map(m => ({ role: m.role, content: m.text })),
        {
          signal: controller.signal,
          onDelta: (delta) => {
            accumulated += delta;
            setStreamingText(accumulated);
          },
          onDone: () => {
            setChatHistory(prev => [...prev, { role: 'assistant', text: accumulated }]);
            setStreamingText('');
            setIsStreaming(false);
          },
          onError: (errMsg) => {
            const errFallback = accumulated
              ? `${accumulated}\n\n[Stream paused: ${errMsg}]`
              : `I ran into an issue connecting: ${errMsg}. Please try again in a moment.`;
            setChatHistory(prev => [...prev, { role: 'assistant', text: errFallback }]);
            setStreamingText('');
            setIsStreaming(false);
          }
        }
      );
    } catch (err) {
      if (err.name !== 'AbortError') {
        setChatHistory(prev => [
          ...prev,
          { role: 'assistant', text: `Sorry, I couldn't reach the assistant service: ${err.message}` }
        ]);
      }
      setStreamingText('');
      setIsStreaming(false);
    }
  };

  // Navigation handlers
  const handleItemNavigation = (item) => {
    if (!item) return;

    const listId = item.targetId || item.listId;
    const memberId = item.targetId || item.memberId;
    const isCrm = item.actionType === 'crm' || item.type === 'crm' || item.type === 'birthday' || item.type === 'expiring' || item.type === 'followup' || item.targetType === 'crm';
    const isList = item.actionType === 'list' || item.type === 'list' || item.type === 'stalled' || item.type === 'pending' || item.targetType === 'list';

    if (isList && listId) {
      updateBoard(b => ({ ...b, tab: 'lists', activeId: listId }));
      navigate('/lists');
    } else if (isCrm && memberId) {
      openCrmModal(memberId);
    } else if (isCrm) {
      updateBoard(b => ({ ...b, tab: 'crm' }));
      navigate('/crm');
    } else if (isList) {
      updateBoard(b => ({ ...b, tab: 'lists' }));
      navigate('/lists');
    } else if (item.type === 'notes') {
      updateBoard(b => ({ ...b, tab: 'notes' }));
      navigate('/notes');
    } else if (item.type === 'journal') {
      updateBoard(b => ({ ...b, tab: 'journal' }));
      navigate('/journal');
    } else {
      // Freeform item: open panel
      setIsOpen(true);
      setActiveTab('foryou');
    }
  };

  const handleReviewTopAlert = (e) => {
    e?.stopPropagation?.();
    e?.preventDefault?.();
    setShowInitialBubble(false);
    setBubbleDismissed(true);
    setIsOpen(true);
    setActiveTab('foryou');
  };

  const userName = session?.name || 'Sharad';
  const currentContextName = board.tab === 'crm'
    ? 'CRM'
    : board.tab === 'lists'
      ? (board.lists?.find(l => l.id === board.activeId)?.title || 'My Tasks')
      : board.tab === 'notes'
        ? 'Notes'
        : board.tab === 'journal'
          ? 'Journal'
          : 'My Tasks';

  return (
    <div className="ai-buddy-container">
      {/* ------------------------------------------------------------------ */}
      {/* 1. Floating Speech Bubble Tooltip (Screenshot 2)                  */}
      {/* ------------------------------------------------------------------ */}
      {showBubble && suggestions.topAlert && (
        <aside
          className="ai-buddy-bubble"
          role="region"
          aria-label="Daily Suggestion"
          tabIndex={-1}
          onMouseEnter={() => setIsBubbleHovered(true)}
          onMouseLeave={() => setIsBubbleHovered(false)}
        >
          <div className="abb-header">
            <div className="abb-icon-circle" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8L12 3z" />
                <path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z" />
              </svg>
            </div>
            <div className="abb-title-block">
              <h2 className="abb-title">{suggestions.topAlert.title || 'Your brief for today'}</h2>
              <p className="abb-desc">{suggestions.topAlert.description}</p>
            </div>
            <div className="abb-actions">
              <button
                type="button"
                className="abb-icon-btn"
                title="Snooze for 30 mins"
                onClick={handleSnooze}
                aria-label="Snooze suggestion"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{ pointerEvents: 'none' }}>
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                  <path d="M18.63 13A17.89 17.89 0 0 1 18 8" />
                  <path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14" />
                  <path d="M18 8a6 6 0 0 0-9.33-5" />
                  <line x1="2" y1="2" x2="22" y2="22" stroke="currentColor" strokeWidth="1.9" />
                </svg>
              </button>
              <button
                type="button"
                className="abb-icon-btn"
                title="Close"
                onClick={handleCloseBubble}
                aria-label="Close suggestion"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" style={{ pointerEvents: 'none' }}>
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          </div>
          <button
            type="button"
            className="abb-cta-btn"
            onClick={handleReviewTopAlert}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8L12 3z" />
              <path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z" />
            </svg>
            <span>AI insights</span>
          </button>
        </aside>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* 2. Floating Mascot Button (Screenshot 2)                          */}
      {/* ------------------------------------------------------------------ */}
      {!isOpen && (
        <div className="ai-buddy-mascot-wrapper">
          <button
            type="button"
            className="ai-buddy-mascot-btn"
            onClick={() => {
              setIsOpen(true);
              setBubbleDismissed(true);
            }}
            aria-label="Open AI Buddy"
            title="Chat with your AI Buddy"
          >
            <MascotSvg size={36} />
            {unreadCount > 0 && (
              <span className="ab-badge" aria-label={`${unreadCount} items needing attention`}>
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* 3. Full Buddy Panel (Screenshot 1)                                */}
      {/* ------------------------------------------------------------------ */}
      {isOpen && (
        <aside
          className={`ai-buddy-panel ${isExpanded ? 'expanded' : ''}`}
          role="region"
          aria-label="AI Buddy Panel"
          tabIndex={-1}
        >
          {/* Header */}
          <div className="abp-header">
            <div className="abp-header-left">
              <div className="abp-avatar-wrap">
                <MascotSvg size={24} />
              </div>
              <div className="abp-user-info">
                <span className="abp-greeting">Hi {userName}</span>
                <span className="abp-status">
                  <span className="abp-status-dot" aria-hidden="true" />
                  Ready to help with {currentContextName}
                </span>
              </div>
            </div>

            <div className="abp-header-right">
              <button
                type="button"
                className="abp-icon-btn"
                title={isExpanded ? 'Restore size' : 'Expand window'}
                onClick={() => setIsExpanded(prev => !prev)}
                aria-label="Toggle panel expand"
              >
                ⤢
              </button>
              <button
                type="button"
                className="abp-icon-btn"
                title="Close"
                onClick={() => setIsOpen(false)}
                aria-label="Close AI Buddy"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Tabs bar */}
          <div className="abp-tabs-bar">
            <div className="abp-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'foryou'}
                className={`abp-tab ${activeTab === 'foryou' ? 'active' : ''}`}
                onClick={() => setActiveTab('foryou')}
              >
                <span>📋 For you</span>
                {unreadCount > 0 && (
                  <span className="abp-tab-badge">{unreadCount}</span>
                )}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'chat'}
                className={`abp-tab ${activeTab === 'chat' ? 'active' : ''}`}
                onClick={() => setActiveTab('chat')}
              >
                <span>💬 Chat</span>
              </button>
            </div>
          </div>

          {/* Main Body */}
          <div className="abp-body">
            {activeTab === 'foryou' ? (
              <>
                {/* Section 1: Needs you */}
                <div className="abp-section">
                  <div className="abp-section-header">Needs you</div>
                  {suggestions.needsYou?.length === 0 ? (
                    <div style={{ fontSize: '0.82rem', color: 'var(--muted)', padding: '6px 0' }}>
                      All caught up! No urgent tasks or alerts right now.
                    </div>
                  ) : (
                    suggestions.needsYou.map((item) => (
                      <div
                        key={item.id}
                        className="abp-item-card"
                        onClick={() => handleItemNavigation(item)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => e.key === 'Enter' && handleItemNavigation(item)}
                      >
                        <span className={`abp-item-dot dot-${item.dotColor || item.dot || 'amber'}`} aria-hidden="true" />
                        <div className="abp-item-content">
                          <div className="abp-item-title">{item.title}</div>
                          <div className="abp-item-sub">{item.subtitle || item.description}</div>
                          {(item.linkText || item.actionText) && (
                            <span className="abp-item-link">{item.linkText || item.actionText} &gt;</span>
                          )}
                        </div>
                        <span className="abp-item-arrow" aria-hidden="true">›</span>
                      </div>
                    ))
                  )}
                </div>

                {/* Section 2: Ideas for My Tasks & CRM */}
                <div className="abp-section">
                  <div className="abp-section-header">
                    <span>✨</span>
                    <span>Ideas for {currentContextName}</span>
                  </div>
                  {suggestions.ideas?.length === 0 ? (
                    <div style={{ fontSize: '0.82rem', color: 'var(--muted)', padding: '6px 0' }}>
                      Gathering fresh ideas...
                    </div>
                  ) : (
                    suggestions.ideas.map((idea, idx) => (
                      <div
                        key={idea.id || idx}
                        className="abp-item-card"
                        onClick={() => handleItemNavigation(idea)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => e.key === 'Enter' && handleItemNavigation(idea)}
                      >
                        <span className="abp-item-icon" aria-hidden="true">🪄</span>
                        <div className="abp-item-content">
                          <div className="abp-item-title">{idea.title}</div>
                          <div className="abp-item-sub">{idea.description}</div>
                          {(idea.linkText || idea.actionLabel || idea.actionText) && (
                            <span className="abp-item-link">{idea.linkText || idea.actionLabel || idea.actionText} &gt;</span>
                          )}
                        </div>
                        <span className="abp-item-arrow" aria-hidden="true">›</span>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              /* Chat Tab */
              <div className="abp-chat-pane">
                <div className="abp-chat-history">
                  {chatHistory.map((msg, idx) => (
                    <div key={idx} className={`abp-chat-bubble ${msg.role}`}>
                      {msg.role === 'assistant' && (
                        <div className="abp-chat-avatar">
                          <MascotSvg size={18} />
                        </div>
                      )}
                      <div className="abp-chat-text">{msg.text}</div>
                    </div>
                  ))}

                  {/* Active Streaming Message */}
                  {isStreaming && (
                    <div className="abp-chat-bubble assistant">
                      <div className="abp-chat-avatar">
                        <MascotSvg size={18} />
                      </div>
                      <div className="abp-chat-text">
                        {streamingText || 'Thinking...'}
                        <span className="abp-chat-cursor" aria-hidden="true" />
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Quick Chips */}
                {!isStreaming && (
                  <div className="abp-quick-chips">
                    <button
                      type="button"
                      className="abp-quick-chip"
                      onClick={() => handleSendMessage('Which memberships are expiring soon in CRM?')}
                    >
                      ⏳ Expiring memberships
                    </button>
                    <button
                      type="button"
                      className="abp-quick-chip"
                      onClick={() => handleSendMessage('Any birthdays coming up this week?')}
                    >
                      🎂 Birthdays this week
                    </button>
                    <button
                      type="button"
                      className="abp-quick-chip"
                      onClick={() => handleSendMessage('Any pending member follow-ups in CRM?')}
                    >
                      📌 Follow-ups
                    </button>
                    <button
                      type="button"
                      className="abp-quick-chip"
                      onClick={() => handleSendMessage('Suggest client outreach ideas for upcoming renewals and birthdays.')}
                    >
                      💡 Outreach ideas
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Input Bar */}
          <div className="abp-input-bar">
            <form
              className="abp-input-form"
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
            >
              <span className="abp-input-icon" aria-hidden="true">✨</span>
              <input
                type="text"
                className="abp-input-field"
                placeholder={`Ask ${userName ? 'buddy' : 'buddy'} or tell it what to do...`}
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                disabled={isStreaming}
              />
              <button
                type="submit"
                className="abp-send-btn"
                disabled={!inputMessage.trim() || isStreaming}
                title="Send message"
                aria-label="Send message"
              >
                ➤
              </button>
            </form>
          </div>
        </aside>
      )}
    </div>
  );
};
