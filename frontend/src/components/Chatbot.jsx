import { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { chatAPI } from '../services/api';
import { BotIcon, SparklesIcon, XIcon, SendIcon, RefreshIcon, SpinnerIcon, ChevronRightIcon } from './Icons';
import { SkeletonBox } from './Skeletons';

// Lightweight Markdown Renderer for Chat bubbles
function renderMarkdown(content) {
  if (!content) return null;

  // Split into lines
  const lines = content.split('\n');
  const elements = [];
  let inCodeBlock = false;
  let codeBuffer = [];

  lines.forEach((line, idx) => {
    // Code blocks
    if (line.trim().startsWith('```')) {
      if (inCodeBlock) {
        elements.push(
          <pre key={`code-${idx}`} className="chat-code-block">
            <code>{codeBuffer.join('\n')}</code>
          </pre>
        );
        codeBuffer = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      return;
    }

    if (inCodeBlock) {
      codeBuffer.push(line);
      return;
    }

    // Empty lines
    if (!line.trim()) {
      elements.push(<div key={`sp-${idx}`} style={{ height: '8px' }} />);
      return;
    }

    // Headers
    if (line.startsWith('### ')) {
      elements.push(<h4 key={`h-${idx}`} className="chat-h3">{line.slice(4)}</h4>);
      return;
    }
    if (line.startsWith('## ')) {
      elements.push(<h3 key={`h-${idx}`} className="chat-h2">{line.slice(3)}</h3>);
      return;
    }

    // Blockquote
    if (line.startsWith('> ')) {
      elements.push(
        <blockquote key={`bq-${idx}`} className="chat-quote">
          {formatInline(line.slice(2))}
        </blockquote>
      );
      return;
    }

    // Bullet points
    if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
      elements.push(
        <div key={`li-${idx}`} className="chat-bullet">
          <span className="bullet-dot">•</span>
          <span>{formatInline(line.trim().slice(2))}</span>
        </div>
      );
      return;
    }

    // Regular paragraph
    elements.push(
      <p key={`p-${idx}`} className="chat-p">
        {formatInline(line)}
      </p>
    );
  });

  if (inCodeBlock && codeBuffer.length > 0) {
    elements.push(
      <pre key="code-tail" className="chat-code-block">
        <code>{codeBuffer.join('\n')}</code>
      </pre>
    );
  }

  return elements;
}

// Inline formatting: **bold**, *italic*, `code`, URLs
function formatInline(text) {
  const parts = [];
  let remaining = text;
  let keyIndex = 0;

  while (remaining) {
    // Bold: **text**
    const boldMatch = remaining.match(/\*\*(.*?)\*\*/);
    // Inline code: `text`
    const codeMatch = remaining.match(/`([^`]+)`/);

    let match = null;
    let type = null;

    if (boldMatch && (!codeMatch || boldMatch.index < codeMatch.index)) {
      match = boldMatch;
      type = 'bold';
    } else if (codeMatch) {
      match = codeMatch;
      type = 'code';
    }

    if (!match) {
      parts.push(remaining);
      break;
    }

    if (match.index > 0) {
      parts.push(remaining.slice(0, match.index));
    }

    if (type === 'bold') {
      parts.push(<strong key={`b-${keyIndex++}`}>{match[1]}</strong>);
    } else if (type === 'code') {
      parts.push(<code key={`c-${keyIndex++}`} className="chat-inline-code">{match[1]}</code>);
    }

    remaining = remaining.slice(match.index + match[0].length);
  }

  return parts;
}

export const Chatbot = () => {
  const { session } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [streamStatus, setStreamStatus] = useState('');
  const [status, setStatus] = useState(null);
  const [suggestedPrompts, setSuggestedPrompts] = useState([]);
  const [suggestions, setSuggestions] = useState(null);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const [mobileTab, setMobileTab] = useState('chat');
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const abortControllerRef = useRef(null);
  const messagesRef = useRef(messages);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // FAQ Chips mouse drag and wheel slide state
  const chipsBarRef = useRef(null);
  const isDraggingChipsRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragScrollLeftRef = useRef(0);
  const hasDraggedRef = useRef(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [isChipsDragging, setIsChipsDragging] = useState(false);

  const updateChipsScrollState = useCallback(() => {
    const el = chipsBarRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 4);
  }, []);

  // Mouse wheel horizontal sliding on the FAQs bar
  useEffect(() => {
    updateChipsScrollState();
    const el = chipsBarRef.current;
    if (!el) return;

    el.addEventListener('scroll', updateChipsScrollState, { passive: true });
    window.addEventListener('resize', updateChipsScrollState);

    const onWheel = (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        el.scrollLeft += e.deltaY * 0.9;
        updateChipsScrollState();
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      el.removeEventListener('scroll', updateChipsScrollState);
      window.removeEventListener('resize', updateChipsScrollState);
      el.removeEventListener('wheel', onWheel);
    };
  }, [suggestedPrompts, updateChipsScrollState]);

  // Global mouse move & up listeners so dragging anywhere slides smoothly
  useEffect(() => {
    const handleGlobalMouseMove = (e) => {
      if (!isDraggingChipsRef.current || !chipsBarRef.current) return;
      const x = e.pageX - chipsBarRef.current.offsetLeft;
      const walk = (x - dragStartXRef.current) * 1.5;
      if (Math.abs(x - dragStartXRef.current) > 4) {
        hasDraggedRef.current = true;
      }
      chipsBarRef.current.scrollLeft = dragScrollLeftRef.current - walk;
      updateChipsScrollState();
    };

    const handleGlobalMouseUp = () => {
      if (isDraggingChipsRef.current) {
        isDraggingChipsRef.current = false;
        setIsChipsDragging(false);
        setTimeout(() => {
          hasDraggedRef.current = false;
        }, 60);
      }
    };

    window.addEventListener('mousemove', handleGlobalMouseMove);
    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, [updateChipsScrollState]);

  const handleChipsMouseDown = (e) => {
    if (!chipsBarRef.current) return;
    if (e.button !== 0) return; // left click only
    isDraggingChipsRef.current = true;
    hasDraggedRef.current = false;
    dragStartXRef.current = e.pageX - chipsBarRef.current.offsetLeft;
    dragScrollLeftRef.current = chipsBarRef.current.scrollLeft;
    setIsChipsDragging(true);
  };

  const slideChips = (direction) => {
    if (!chipsBarRef.current) return;
    const offset = direction === 'left' ? -200 : 200;
    chipsBarRef.current.scrollBy({ left: offset, behavior: 'smooth' });
  };

  const hasCrmAccess = Boolean(session && (session.role === 'admin' || session.crm));
  const isAdmin = Boolean(session && session.role === 'admin');

  // Load chat status & FAQs on mount
  useEffect(() => {
    if (!session) return;
    chatAPI.getStatus()
      .then(res => setStatus(res))
      .catch(() => {});

    chatAPI.getFaqs()
      .then(res => {
        if (res?.suggestedPrompts) {
          setSuggestedPrompts(res.suggestedPrompts);
        }
      })
      .catch(() => {});
  }, [session]);

  const loadSuggestions = async () => {
    if (!session) return;
    setLoadingSuggestions(true);
    try {
      const data = await chatAPI.getSuggestions();
      setSuggestions(data);
    } catch (err) {
      console.warn('Failed to load suggestions:', err);
    } finally {
      setLoadingSuggestions(false);
    }
  };

  // Load suggestions on mount and when chatbot opens
  useEffect(() => {
    if (session) {
      loadSuggestions();
    }
  }, [session, isOpen]);

  // Listen for custom event to open chat with prefilled prompt (e.g. from birthday banner)
  useEffect(() => {
    const handleAskAiEvent = (e) => {
      const prompt = e.detail?.prompt;
      if (prompt) {
        setIsOpen(true);
        setMobileTab('chat');
        setTimeout(() => {
          handleSend(prompt);
        }, 80);
      }
    };
    window.addEventListener('mydeepwork:ask-ai', handleAskAiEvent);
    return () => window.removeEventListener('mydeepwork:ask-ai', handleAskAiEvent);
  }, []);

  const sessionChatKey = session ? `mydeepwork_ai_convo_${session._id || session.username}` : null;

  // Initialize conversation from sessionStorage for current session or create welcome message
  useEffect(() => {
    if (!session) return;
    if (sessionChatKey) {
      try {
        const saved = sessionStorage.getItem(sessionChatKey);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setMessages(parsed);
            return;
          }
        }
      } catch {}
    }

    if (messages.length === 0) {
      const welcome = {
        role: 'assistant',
        content: `👋 Hello **${session.name || session.username}**! I am your **MyDeepwork Assistant**, running locally on our Hostinger VPS with **Llama 3.2** via Ollama.\n\n🔒 **Your Permission Boundary**:\n- **Identity**: @${session.username} (${session.role === 'admin' ? 'Administrator' : 'Standard User'})\n- **Workspace**: Direct access to your personal lists, tasks, notes, and journal.\n- **CRM Access**: ${hasCrmAccess ? '✅ **Enabled** (You can view and query CRM member renewals & follow-ups)' : '🔒 **Restricted** (Contact an administrator to enable CRM access)'}\n- **System Data**: ${isAdmin ? '✅ **Full Admin Access** (Backups, team users, audit logs)' : '🔒 **Restricted** (Standard user isolation)'}\n\nAsk me anything about your tasks, notes, journal, or MyDeepwork features!`
      };
      setMessages([welcome]);
    }
  }, [session, sessionChatKey, hasCrmAccess, isAdmin]);

  // Persist conversation history in session storage across the active session
  useEffect(() => {
    if (sessionChatKey && messages.length > 0) {
      try {
        sessionStorage.setItem(sessionChatKey, JSON.stringify(messages));
      } catch {}
    }
  }, [messages, sessionChatKey]);

  // Auto-scroll to bottom of messages
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, isOpen]);

  // Focus input when window opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [isOpen]);

  // Global keyboard shortcut: Ctrl+K or Cmd+K or Ctrl+/ to toggle chat
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === '/')) {
        e.preventDefault();
        setIsOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Cleanup abort controller on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const handleStopStreaming = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setLoading(false);
    setStreamStatus('');
    setMessages(prev => {
      const lastIdx = prev.length - 1;
      const current = prev[lastIdx];
      if (current?.role === 'assistant' && current.isStreaming) {
        return [...prev.slice(0, lastIdx), { ...current, isStreaming: false }];
      }
      return prev;
    });
  };

  const handleSend = async (textToSend) => {
    const query = (textToSend || input).trim();
    if (!query || loading) return;

    setInput('');
    const userMsg = { role: 'user', content: query };
    const initialAssistantMsg = {
      role: 'assistant',
      content: '',
      isStreaming: true
    };
    const nextMessages = [...messages, userMsg];
    setMessages([...nextMessages, initialAssistantMsg]);
    setLoading(true);
    setStreamStatus('');

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const history = (messagesRef.current || messages)
        .slice(1)
        .filter(m => m && m.content && (m.role === 'user' || m.role === 'assistant') && !m.isStreaming)
        .slice(-30)
        .map(m => ({ role: m.role, content: m.content }));

      await chatAPI.streamMessage(query, history, {
        signal: controller.signal,
        onStart: (meta) => {
          if (meta?.ollamaConnected !== undefined && status) {
            setStatus(prev => ({
              ...prev,
              ollama: { ...(prev?.ollama || {}), connected: meta.ollamaConnected, model: meta.model || prev?.ollama?.model }
            }));
          }
        },
        onStatus: (newStatus) => {
          setStreamStatus(newStatus);
        },
        onDelta: (chunk) => {
          setMessages(prev => {
            const lastIdx = prev.length - 1;
            const current = prev[lastIdx];
            if (!current || current.role !== 'assistant') return prev;
            return [
              ...prev.slice(0, lastIdx),
              {
                ...current,
                content: current.content + chunk,
                isStreaming: true
              }
            ];
          });
        },
        onDone: (finalData) => {
          setMessages(prev => {
            const lastIdx = prev.length - 1;
            const current = prev[lastIdx];
            if (!current || current.role !== 'assistant') return prev;
            return [
              ...prev.slice(0, lastIdx),
              {
                ...current,
                content: finalData?.reply || current.content,
                isStreaming: false
              }
            ];
          });
        },
        onError: (errMsg) => {
          setMessages(prev => {
            const lastIdx = prev.length - 1;
            const current = prev[lastIdx];
            if (!current || current.role !== 'assistant') return prev;
            return [
              ...prev.slice(0, lastIdx),
              {
                ...current,
                content: current.content ? `${current.content}\n\n⚠️ ${errMsg}` : `⚠️ ${errMsg}`,
                isStreaming: false
              }
            ];
          });
        }
      });
    } catch (err) {
      if (err.name === 'AbortError') {
        // User clicked stop
        return;
      }
      setMessages(prev => {
        const lastIdx = prev.length - 1;
        const current = prev[lastIdx];
        if (current && current.role === 'assistant' && current.isStreaming) {
          return [
            ...prev.slice(0, lastIdx),
            {
              ...current,
              content: current.content || `⚠️ Error connecting to AI service: ${err.message || 'Server error'}`,
              isStreaming: false
            }
          ];
        }
        return [
          ...prev,
          { role: 'assistant', content: `⚠️ Error connecting to AI service: ${err.message || 'Server error'}` }
        ];
      });
    } finally {
      setLoading(false);
      setStreamStatus('');
      abortControllerRef.current = null;
    }
  };

  const handleClearHistory = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setLoading(false);
    setStreamStatus('');
    if (sessionChatKey) {
      try {
        sessionStorage.removeItem(sessionChatKey);
      } catch {}
    }
    setMessages([
      {
        role: 'assistant',
        content: `🧹 Conversation cleared. How can I assist you with your tasks, notes, or CRM today?`
      }
    ]);
  };

  if (!session) return null;

  const isOllamaConnected = Boolean(status?.ollama?.connected);
  const modelName = status?.ollama?.model || 'Llama 3.2';
  const suggestionsCount = (suggestions?.todayBirthdays?.length || 0) +
    (suggestions?.upcomingBirthdays?.length || 0) +
    (suggestions?.oldPendingTasks?.length || 0) +
    (suggestions?.expiringMembers?.length || 0);

  return (
    <>
      {/* Floating Action Trigger Button */}
      {!isOpen && (
        <button
          type="button"
          className="chatbot-fab"
          onClick={() => setIsOpen(true)}
          title="Open AI Chatbot (Ctrl + K)"
          aria-label="Open AI Chatbot"
        >
          <div className="chatbot-fab-inner">
            <BotIcon size={22} />
            <span className="chatbot-fab-sparkle">
              <SparklesIcon size={12} />
            </span>
          </div>
          <span className="chatbot-fab-label">Ask AI</span>
          <span className={`chatbot-fab-dot ${isOllamaConnected ? 'online' : 'fallback'}`} />
        </button>
      )}

      {/* Floating Chatbot Window */}
      {isOpen && (
        <div
          className={`chatbot-window ${showSuggestions ? 'has-suggestions' : 'no-suggestions'}`}
          role="dialog"
          aria-label="MyDeepwork AI Assistant"
        >
          {/* Header */}
          <div className="chatbot-head">
            <div className="chatbot-head-info">
              <div className="chatbot-head-avatar">
                <BotIcon size={20} />
              </div>
              <div>
                <div className="chatbot-title-row">
                  <span className="chatbot-title">MyDeepwork AI</span>
                  <span className={`chatbot-status-pill ${isOllamaConnected ? 'online' : 'fallback'}`}>
                    <span className="chatbot-dot" />
                    {isOllamaConnected ? `Ollama (${modelName})` : 'System Intelligence'}
                  </span>
                </div>
                <div className="chatbot-access-sub">
                  <span>@{session.username}</span>
                  <span>•</span>
                  <span>{isAdmin ? 'Admin' : hasCrmAccess ? 'Member + CRM' : 'Standard'}</span>
                </div>
              </div>
            </div>

            <div className="chatbot-head-actions">
              <button
                type="button"
                className={`icon-btn sm suggestions-toggle-btn ${showSuggestions ? 'active' : ''}`}
                onClick={() => {
                  setShowSuggestions(prev => {
                    const next = !prev;
                    if (next) setMobileTab('suggestions');
                    return next;
                  });
                }}
                title={showSuggestions ? "Hide AI suggestions panel" : "Show AI suggestions"}
                aria-label="Toggle AI suggestions panel"
              >
                <SparklesIcon size={15} />
                {suggestionsCount > 0 && !showSuggestions && (
                  <span className="suggestions-badge-pill">{suggestionsCount}</span>
                )}
              </button>
              <button
                type="button"
                className="icon-btn sm"
                onClick={handleClearHistory}
                title="Clear conversation"
                aria-label="Clear conversation"
              >
                <RefreshIcon size={15} />
              </button>
              <button
                type="button"
                className="icon-btn sm"
                onClick={() => setIsOpen(false)}
                title="Close AI Assistant"
                aria-label="Close AI Assistant"
              >
                <XIcon size={18} />
              </button>
            </div>
          </div>

          {/* Mobile Tab Switcher */}
          {showSuggestions && (
            <div className="chatbot-mobile-tabs">
              <button
                type="button"
                className={`chatbot-mobile-tab ${mobileTab === 'chat' ? 'active' : ''}`}
                onClick={() => setMobileTab('chat')}
              >
                <BotIcon size={14} />
                <span>Chat</span>
              </button>
              <button
                type="button"
                className={`chatbot-mobile-tab ${mobileTab === 'suggestions' ? 'active' : ''}`}
                onClick={() => setMobileTab('suggestions')}
              >
                <SparklesIcon size={14} />
                <span>AI Suggestions</span>
                {suggestionsCount > 0 && (
                  <span className="tab-pill">{suggestionsCount}</span>
                )}
              </button>
            </div>
          )}

          {/* Body 2-Column Layout */}
          <div className="chatbot-body-layout">
            {/* Left Column: Chat Conversation */}
            <div className={`chatbot-main-col ${showSuggestions && mobileTab !== 'chat' ? 'hidden-mobile' : ''}`}>
              {/* Prompt Chips Bar with Mouse Drag & Wheel Sliding */}
              {suggestedPrompts.length > 0 && (
                <div className={`chatbot-chips-wrapper ${isChipsDragging ? 'is-dragging' : ''} ${canScrollLeft ? 'has-left-overflow' : ''} ${canScrollRight ? 'has-right-overflow' : ''}`}>
                  {canScrollLeft && (
                    <button
                      type="button"
                      className="chips-slide-btn left"
                      onClick={() => slideChips('left')}
                      aria-label="Slide FAQs left"
                      title="Slide FAQs left"
                    >
                      <ChevronRightIcon size={12} className="rotate-180" />
                    </button>
                  )}
                  <div
                    ref={chipsBarRef}
                    className="chatbot-chips-bar"
                    onMouseDown={handleChipsMouseDown}
                    role="region"
                    aria-label="Suggested FAQ prompts - drag or scroll with mouse to slide"
                    title="Slide FAQs with mouse drag or scroll wheel"
                  >
                    {suggestedPrompts.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        className="chatbot-chip"
                        onClick={(e) => {
                          if (hasDraggedRef.current) {
                            e.preventDefault();
                            e.stopPropagation();
                            return;
                          }
                          handleSend(p.query);
                        }}
                        disabled={loading}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  {canScrollRight && (
                    <button
                      type="button"
                      className="chips-slide-btn right"
                      onClick={() => slideChips('right')}
                      aria-label="Slide FAQs right"
                      title="Slide FAQs right"
                    >
                      <ChevronRightIcon size={12} />
                    </button>
                  )}
                </div>
              )}

              {/* Messages Container */}
              <div className="chatbot-messages">
                {messages.map((m, idx) => {
                  const isUser = m.role === 'user';
                  return (
                    <div key={idx} className={`chat-bubble-row ${isUser ? 'user' : 'assistant'}`}>
                      {!isUser && (
                        <div className="chat-bubble-avatar">
                          <BotIcon size={16} />
                        </div>
                      )}
                      <div className={`chat-bubble ${isUser ? 'user' : 'assistant'}`}>
                        {m.isStreaming && !m.content ? (
                          <div className="chat-streaming-wait">
                            <SpinnerIcon size={13} />
                            <span>{streamStatus || 'Consulting Ask AI & user records…'}</span>
                          </div>
                        ) : (
                          <>
                            {renderMarkdown(m.content)}
                            {m.isStreaming && <span className="chat-cursor" />}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Footer Input Form */}
              <form
                className="chatbot-foot"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
              >
                <input
                  ref={inputRef}
                  type="text"
                  className="chatbot-input"
                  placeholder="Ask about tasks, notes, CRM, or MyDeepwork…"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={loading}
                />
                {loading ? (
                  <button
                    type="button"
                    className="chatbot-stop-btn"
                    onClick={handleStopStreaming}
                    title="Stop generating"
                    aria-label="Stop generating"
                  >
                    <span className="stop-square" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="chatbot-send-btn"
                    disabled={!input.trim()}
                    title="Send message"
                    aria-label="Send message"
                  >
                    <SendIcon size={16} />
                  </button>
                )}
              </form>
            </div>

            {/* Right Column: AI Suggestions Section */}
            {showSuggestions && (
              <div className={`chatbot-suggestions-col ${mobileTab !== 'suggestions' ? 'hidden-mobile' : ''}`}>
                <div className="suggestions-header">
                  <div className="suggestions-title">
                    <div className="ai-speaking-badge">
                      <BotIcon size={14} />
                    </div>
                    <span>AI Suggestions</span>
                  </div>
                  <div className="suggestions-header-actions">
                    <button
                      type="button"
                      className="icon-btn sm"
                      onClick={loadSuggestions}
                      title="Refresh AI suggestions"
                      disabled={loadingSuggestions}
                    >
                      <RefreshIcon size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn sm suggestions-close-btn"
                      onClick={() => setShowSuggestions(false)}
                      title="Remove suggestion window"
                      aria-label="Remove suggestion window"
                    >
                      <XIcon size={15} />
                    </button>
                  </div>
                </div>

                <div className="suggestions-body">
                  {/* AI Speech Bubble Card */}
                  <div className="ai-speech-card">
                    <div className="ai-speech-card-head">
                      <div className="ai-mini-bot">
                        <BotIcon size={12} />
                      </div>
                      <span className="ai-speech-speaker">MyDeepwork AI</span>
                      <span className="ai-speech-time">Notice</span>
                    </div>
                    <p className="ai-speech-msg">
                      {suggestions?.todayBirthdays?.length > 0
                        ? "🎉 I noticed CRM member birthdays today! Here are recommendations and overdue tasks:"
                        : "💡 Here are upcoming birthdays and long-pending tasks I suggest reviewing:"}
                    </p>
                  </div>

                  {loadingSuggestions && !suggestions ? (
                  <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <SkeletonBox height="36px" borderRadius="8px" />
                    <SkeletonBox height="50px" borderRadius="8px" />
                    <SkeletonBox height="50px" borderRadius="8px" />
                  </div>
                ) : (
                  <>
                    {/* 1. Today's Birthdays (High Priority) */}
                    {suggestions?.todayBirthdays?.length > 0 && (
                      <div className="suggestion-group">
                        <div className="group-heading gold">
                          <span>🎂 Birthday Today</span>
                          <span className="badge-count gold">{suggestions.todayBirthdays.length}</span>
                        </div>
                        {suggestions.todayBirthdays.map((b) => (
                          <div key={b.id} className="suggestion-card bday-card today">
                            <div className="card-top">
                              <span>{b.name}</span>
                              {b.turningAge && <span className="age-tag">Age {b.turningAge}</span>}
                            </div>
                            <div className="card-sub">
                              {b.plan ? `${b.plan} • ` : ''}Born {b.dob}
                            </div>
                            <button
                              type="button"
                              className="card-action-btn"
                              onClick={() => {
                                setMobileTab('chat');
                                handleSend(`Today is ${b.name}'s birthday! 🎉 (Plan: ${b.plan}, DOB: ${b.dob}). Please draft a warm, personalized birthday greeting for them and suggest next steps.`);
                              }}
                            >
                              <SparklesIcon size={12} />
                              <span>Draft Birthday Wish</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* 2. Upcoming Birthdays */}
                    {suggestions?.upcomingBirthdays?.length > 0 && (
                      <div className="suggestion-group">
                        <div className="group-heading">
                          <span>Upcoming Birthdays</span>
                          <span className="badge-count">{suggestions.upcomingBirthdays.length}</span>
                        </div>
                        {suggestions.upcomingBirthdays.map((b) => (
                          <div
                            key={b.id}
                            className="suggestion-card clickable"
                            onClick={() => {
                              setMobileTab('chat');
                              handleSend(`Tell me about CRM member ${b.name}'s upcoming birthday in ${b.daysUntil} days (DOB: ${b.dob}, Plan: ${b.plan}).`);
                            }}
                            title="Click to ask AI about this member"
                          >
                            <div className="card-top">
                              <span>{b.name}</span>
                              <span className="time-tag">in {b.daysUntil}d</span>
                            </div>
                            <div className="card-sub">
                              {b.plan ? `${b.plan} • ` : ''}Born {b.dob}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* 3. Old Pending Tasks */}
                    {suggestions?.oldPendingTasks?.length > 0 && (
                      <div className="suggestion-group">
                        <div className="group-heading">
                          <span>Old Pending Tasks</span>
                          <span className="badge-count">{suggestions.oldPendingTasks.length}</span>
                        </div>
                        {suggestions.oldPendingTasks.map((t) => (
                          <div
                            key={t.id}
                            className="suggestion-card clickable"
                            onClick={() => {
                              setMobileTab('chat');
                              handleSend(`I have an older unfinished task "${t.text}" in list "${t.listName}" (${t.ageDays} days old). Help me prioritize it, break it down into simple steps, or schedule it.`);
                            }}
                            title="Click to ask AI to help break down or finish this task"
                          >
                            <div className="card-top">
                              <span className="task-text">{t.text}</span>
                              <span className="age-tag">{t.ageDays}d old</span>
                            </div>
                            <div className="card-sub">
                              📁 {t.listName}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* 4. Expiring CRM Members */}
                    {suggestions?.expiringMembers?.length > 0 && (
                      <div className="suggestion-group">
                        <div className="group-heading">
                          <span>Expiring Memberships</span>
                          <span className="badge-count">{suggestions.expiringMembers.length}</span>
                        </div>
                        {suggestions.expiringMembers.map((m) => (
                          <div
                            key={m.id}
                            className="suggestion-card clickable"
                            onClick={() => {
                              setMobileTab('chat');
                              handleSend(`Member ${m.name}'s ${m.plan} plan is expiring in ${m.daysLeft} days (ends ${m.endDate}). Can you draft a polite renewal reminder message?`);
                            }}
                            title="Click to draft renewal reminder"
                          >
                            <div className="card-top">
                              <span>{m.name}</span>
                              <span className="days-tag warn">{m.daysLeft === 0 ? 'Today' : `${m.daysLeft}d left`}</span>
                            </div>
                            <div className="card-sub">
                              {m.plan} • Ends {m.endDate}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Empty State */}
                    {(!suggestions?.todayBirthdays?.length &&
                      !suggestions?.upcomingBirthdays?.length &&
                      !suggestions?.oldPendingTasks?.length &&
                      !suggestions?.expiringMembers?.length) && (
                      <div className="suggestions-empty">
                        <SparklesIcon size={24} />
                        <p>Everything looks up to date! No urgent birthdays or overdue tasks.</p>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
          </div>
        </div>
      )}
    </>
  );
};
