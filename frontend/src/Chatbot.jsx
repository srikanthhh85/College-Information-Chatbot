import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Bot,
  BookOpen,
  GraduationCap,
  Send,
  Sparkles,
  UserRound,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  MessageSquare,
  Copy,
  Check,
  ChevronDown,
  ExternalLink,
  Menu,
  X,
} from "lucide-react";

import "./App.css";

const API_URL = "http://127.0.0.1:5000/api/chat";

const SUGGESTIONS = [
  {
    icon: GraduationCap,
    title: "Admissions",
    question: "What admission information is available?",
    description: "Explore admission details",
  },
  {
    icon: BookOpen,
    title: "Academic regulations",
    question: "What academic regulations are mentioned in the available documents?",
    description: "Find academic policies",
  },
  {
    icon: Sparkles,
    title: "Campus facilities",
    question: "What facilities does the college provide?",
    description: "Discover campus facilities",
  },
  {
    icon: MessageSquare,
    title: "College information",
    question: "Give me an overview of the college based on the available documents.",
    description: "Learn about the college",
  },
];

function createMessage(role, content, extra = {}) {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    role,
    content,
    timestamp: new Date(),
    ...extra,
  };
}

function formatTime(date) {
  return new Intl.DateTimeFormat("en", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function getSourcePages(source) {
  if (Array.isArray(source.pages)) {
    return source.pages;
  }

  if (source.page_number) {
    return [source.page_number];
  }

  if (source.page) {
    return [source.page];
  }

  return [];
}

function SourceCards({ sources = [] }) {
  const [expanded, setExpanded] = useState(false);

  if (!Array.isArray(sources) || sources.length === 0) {
    return null;
  }

  return (
    <section className="sources-section">
      <button
        className="sources-heading"
        onClick={() => setExpanded((current) => !current)}
        aria-expanded={expanded}
      >
        <span className="sources-heading-left">
          <BookOpen size={16} />
          <span>Sources</span>
          <span className="source-count">{sources.length}</span>
        </span>

        <ChevronDown
          size={17}
          className={`source-chevron ${expanded ? "expanded" : ""}`}
        />
      </button>

      {expanded && (
        <div className="sources-list">
          {sources.map((source, index) => {
            const name =
              source.name ||
              source.source ||
              source.filename ||
              `Document ${index + 1}`;

            const pages = getSourcePages(source);

            return (
              <div className="source-card" key={`${name}-${index}`}>
                <div className="source-file-icon">
                  <BookOpen size={18} />
                </div>

                <div className="source-card-content">
                  <p className="source-name">{name}</p>

                  {pages.length > 0 ? (
                    <p className="source-meta">
                      Page{pages.length > 1 ? "s" : ""}:{" "}
                      {pages.join(", ")}
                    </p>
                  ) : Array.isArray(source.chunks) &&
                    source.chunks.length > 0 ? (
                    <p className="source-meta">
                      Reference chunks: {source.chunks.join(", ")}
                    </p>
                  ) : (
                    <p className="source-meta">
                      Retrieved from the college knowledge base
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function AssistantMessage({ message }) {
  const [copied, setCopied] = useState(false);

  async function copyAnswer() {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard access may be unavailable in some browser contexts.
      setCopied(false);
    }
  }

  return (
    <article className="assistant-message">
      <div className="assistant-avatar">
        <Bot size={21} strokeWidth={1.9} />
      </div>

      <div className="assistant-message-main">
        <div className="message-author-row">
          <span className="message-author">CampusAI</span>
          <span className="assistant-badge">
            <Sparkles size={11} />
            AI Assistant
          </span>
        </div>

        <div className="markdown-content">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>
            {message.content}
          </ReactMarkdown>
        </div>

        <SourceCards sources={message.sources || []} />

        <div className="message-footer">
          <span className="message-time">
            {formatTime(message.timestamp)}
          </span>

          <button
            className="message-action"
            onClick={copyAnswer}
            title="Copy answer"
            aria-label="Copy answer"
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>
      </div>
    </article>
  );
}

function UserMessage({ message }) {
  return (
    <article className="user-message">
      <div className="user-message-content">
        <p>{message.content}</p>
        <span className="user-message-time">
          {formatTime(message.timestamp)}
        </span>
      </div>

      <div className="user-avatar">
        <UserRound size={20} />
      </div>
    </article>
  );
}

function TypingIndicator() {
  return (
    <article className="assistant-message typing-message">
      <div className="assistant-avatar">
        <Bot size={21} />
      </div>

      <div className="assistant-message-main">
        <div className="message-author-row">
          <span className="message-author">CampusAI</span>
          <span className="assistant-badge">
            <Sparkles size={11} />
            Thinking
          </span>
        </div>

        <div className="typing-indicator" aria-label="CampusAI is typing">
          <span />
          <span />
          <span />
          <p>Searching college documents...</p>
        </div>
      </div>
    </article>
  );
}

function WelcomeScreen({ onSuggestionClick }) {
  return (
    <section className="welcome-screen">
      <div className="welcome-emblem">
        <div className="welcome-emblem-inner">
          <GraduationCap size={34} strokeWidth={1.6} />
        </div>
        <span className="emblem-sparkle sparkle-one">✦</span>
        <span className="emblem-sparkle sparkle-two">✧</span>
      </div>

      <div className="welcome-label">
        <span className="status-dot" />
        YOUR COLLEGE AI ASSISTANT
      </div>

      <h1>
        Your campus.
        <br />
        <span>One conversation away.</span>
      </h1>

      <p className="welcome-description">
        Ask questions about academics, admissions, campus facilities,
        and college information. CampusAI finds relevant information
        in the available documents to help you.
      </p>

      <div className="suggestion-grid">
        {SUGGESTIONS.map((item) => {
          const Icon = item.icon;

          return (
            <button
              key={item.title}
              className="suggestion-card"
              onClick={() => onSuggestionClick(item.question)}
            >
              <span className="suggestion-icon">
                <Icon size={19} />
              </span>

              <span className="suggestion-text">
                <strong>{item.title}</strong>
                <span>{item.description}</span>
              </span>

              <span className="suggestion-arrow">↗</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function App() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [backendStatus, setBackendStatus] = useState("checking");

  const inputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const requestInProgress = useRef(false);

  const hasMessages = messages.length > 0;

  useEffect(() => {
    async function checkBackend() {
      try {
        const response = await fetch(
          "http://127.0.0.1:5000/api/health"
        );

        if (!response.ok) {
          throw new Error("Backend health check failed");
        }

        setBackendStatus("online");
      } catch {
        setBackendStatus("offline");
      }
    }

    checkBackend();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages, loading]);

  async function sendMessage(text = input) {
    const question = text.trim();

    if (!question || requestInProgress.current) {
      return;
    }

    requestInProgress.current = true;
    setLoading(true);
    setInput("");

    const userMessage = createMessage("user", question);

    setMessages((current) => [...current, userMessage]);
    setSidebarOpen(false);

    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          question,
        }),
      });

      let data;

      try {
        data = await response.json();
      } catch {
        throw new Error("The server returned an invalid response.");
      }

      if (!response.ok || data.success === false) {
        throw new Error(
          data.error || "CampusAI could not process your question."
        );
      }

      // Remove the appended plain-text source line when the backend
      // provides structured source objects separately.
      let answer = data.answer || "I couldn't generate an answer.";

      if (Array.isArray(data.sources) && data.sources.length > 0) {
        answer = answer.replace(
          /\n{1,2}Sources:\s*.+$/is,
          ""
        ).trim();
      }

      const assistantMessage = createMessage("assistant", answer, {
        sources: Array.isArray(data.sources) ? data.sources : [],
      });

      setMessages((current) => [...current, assistantMessage]);
      setBackendStatus("online");
    } catch (error) {
      setMessages((current) => [
        ...current,
        createMessage(
          "assistant",
          `**I couldn't connect to CampusAI.**\n\n${error.message}\n\nPlease check that your Flask backend is running and try again.`
        ),
      ]);
    } finally {
      setLoading(false);
      requestInProgress.current = false;
      inputRef.current?.focus();
    }
  }

  function startNewChat() {
    if (loading) {
      return;
    }

    setMessages([]);
    setInput("");
    setSidebarOpen(false);
    inputRef.current?.focus();
  }

  function handleKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  }

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <button
          className="mobile-overlay"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-top">
          <div className="brand">
            <div className="brand-icon">
              <GraduationCap size={25} />
            </div>

            <div className="brand-copy">
              <span className="brand-name">CampusAI</span>
              <span className="brand-caption">CAMPUS INTELLIGENCE</span>
            </div>
          </div>

          <button
            className="icon-button sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={19} />
          </button>
        </div>

        <button
          className="new-chat-button"
          onClick={startNewChat}
          disabled={loading}
        >
          <Plus size={18} />
          <span>New conversation</span>
          <span className="new-chat-shortcut">+</span>
        </button>

        <div className="sidebar-section-label">YOUR ASSISTANT</div>

        <div className="sidebar-nav-item active">
          <MessageSquare size={17} />
          <span>College information</span>
          <span className="nav-active-dot" />
        </div>

        <div className="sidebar-section-label resources-label">
          KNOWLEDGE BASE
        </div>

        <div className="sidebar-info-card">
          <div className="sidebar-info-icon">
            <BookOpen size={19} />
          </div>

          <div>
            <strong>College documents</strong>
            <p>Brochures, regulations &amp; more</p>
          </div>
        </div>

        <div className="sidebar-spacer" />

        <div className="sidebar-status-card">
          <span
            className={`status-indicator ${
              backendStatus === "online"
                ? "status-online"
                : backendStatus === "offline"
                  ? "status-offline"
                  : "status-checking"
            }`}
          />

          <div>
            <strong>
              {backendStatus === "online"
                ? "System operational"
                : backendStatus === "offline"
                  ? "Backend unavailable"
                  : "Checking connection"}
            </strong>
            <p>
              {backendStatus === "online"
                ? "Ready to answer your questions"
                : backendStatus === "offline"
                  ? "Check your Flask server"
                  : "Connecting to CampusAI"}
            </p>
          </div>
        </div>

        <div className="sidebar-footer">
          <span className="sidebar-footer-mark">
            <GraduationCap size={16} />
          </span>
          <span>Built for students, powered by AI.</span>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-button menu-button"
              onClick={() => setSidebarOpen((current) => !current)}
              aria-label="Toggle sidebar"
            >
              {sidebarOpen ? (
                <PanelLeftClose size={20} />
              ) : (
                <Menu size={20} />
              )}
            </button>

            <div className="topbar-title-group">
              <span className="topbar-title">College Assistant</span>
              <span className="topbar-subtitle">
                Ask. Discover. Understand.
              </span>
            </div>
          </div>

          <div className="topbar-right">
            <div className="topbar-status">
              <span
                className={`status-indicator ${
                  backendStatus === "online"
                    ? "status-online"
                    : backendStatus === "offline"
                      ? "status-offline"
                      : "status-checking"
                }`}
              />
              <span>
                {backendStatus === "online" ? "Connected" : "CampusAI"}
              </span>
            </div>

            <button
              className="new-chat-icon-button"
              onClick={startNewChat}
              disabled={loading}
              title="New conversation"
              aria-label="New conversation"
            >
              <Plus size={19} />
            </button>
          </div>
        </header>

        <div className={`chat-area ${hasMessages ? "has-messages" : ""}`}>
          {!hasMessages ? (
            <WelcomeScreen onSuggestionClick={sendMessage} />
          ) : (
            <div className="conversation-container">
              <div className="conversation-intro">
                <span className="conversation-date">
                  <Sparkles size={13} />
                  YOUR CONVERSATION
                </span>
                <h2>Let's figure it out.</h2>
              </div>

              <div className="messages-list">
                {messages.map((message) =>
                  message.role === "user" ? (
                    <UserMessage key={message.id} message={message} />
                  ) : (
                    <AssistantMessage
                      key={message.id}
                      message={message}
                    />
                  )
                )}

                {loading && <TypingIndicator />}

                <div ref={messagesEndRef} />
              </div>
            </div>
          )}
        </div>

        <footer className="composer-area">
          <div className="composer-wrapper">
            <form
              className="composer"
              onSubmit={(event) => {
                event.preventDefault();
                sendMessage();
              }}
            >
              <textarea
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask anything about your college..."
                rows={1}
                maxLength={2000}
                disabled={loading}
                aria-label="Ask CampusAI a question"
              />

              <div className="composer-bottom">
                <div className="composer-hint">
                  <Sparkles size={14} />
                  <span>Answers grounded in college documents</span>
                </div>

                <div className="composer-actions">
                  <span className="character-count">
                    {input.length}/2000
                  </span>

                  <button
                    type="submit"
                    className="send-button"
                    disabled={!input.trim() || loading}
                    aria-label="Send message"
                  >
                    <Send size={17} />
                    <span>Send</span>
                  </button>
                </div>
              </div>
            </form>

            <p className="disclaimer">
              CampusAI can make mistakes. Verify important academic
              information against official college documents.
            </p>
          </div>
        </footer>
      </main>
    </div>
  );
}

export default App;