"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { MessageCircle, X, Send, RotateCcw } from "lucide-react";
import { getClientBackendBaseUrl } from "@/lib/backend-origin.client";

type PortalContextRole = "public" | "applicant" | "student" | "faculty" | "admin";

interface Message {
  id: string;
  role: "user" | "bot";
  content: string;
  timestamp: Date | null;
  isOutOfScope?: boolean;
}

interface ChatApiResponse {
  reply?: string;
  error?: string;
  isOutOfScope?: boolean;
}

const EARIST_SEAL_SRC = "/images/landing/earist-logo.jpg";

const ROLE_LABELS: Record<PortalContextRole, string> = {
  public: "Office of the Graduate School",
  applicant: "Applicant Portal",
  student: "Graduate Student Portal",
  faculty: "Faculty Portal",
  admin: "Administrator Portal",
};

const QUICK_QUESTIONS_BY_ROLE: Record<PortalContextRole, string[]> = {
  public: [
    "What graduate programs are offered by EARIST?",
    "How do I apply and take the entrance examination?",
    "What learning modalities are available?",
    "How can I contact the Graduate School Office?",
  ],
  applicant: [
    "How do I schedule my entrance examination?",
    "What is the format of the entrance examination?",
    "How do I upload my Certificate of Registration?",
    "What are the admission requirements for graduate studies?",
  ],
  student: [
    "What is the maximum academic load per semester?",
    "What are the Written Comprehensive Examination rules?",
    "What are the thesis and dissertation defense stages?",
    "What are the official academic gown colors?",
  ],
  faculty: [
    "How do I use the Defense Workspace?",
    "Where do I evaluate applicant entrance exam essays?",
    "What is the faculty adviser load limit?",
    "Where do I manage my e-signature and sign reports?",
  ],
  admin: [
    "What operational workflows are managed in the Admin Portal?",
    "How does the Email Manager work?",
    "Where are curricula and institutional officials configured?",
    "What are my current pending tasks?",
  ],
};

function generateId(): string {
  // Only called after client interaction — never for SSR initial markup.
  return Math.random().toString(36).substring(2, 9);
}

function getWelcomeMessage(portalRole: PortalContextRole): string {
  switch (portalRole) {
    case "applicant":
      return "Good day. Welcome to the EARIST Graduate School Assistant. How may I assist you with entrance examination scheduling, examination results, or Certificate of Registration submission?";
    case "student":
      return "Good day. Welcome to the EARIST Graduate School Assistant. How may I assist you with academic policies, the Written Comprehensive Examination, thesis milestones, or graduation requirements?";
    case "faculty":
      return "Good day. Welcome to the EARIST Graduate School Assistant. How may I assist you with your assigned defenses, Defense Workspace, advisees, or entrance examination essay evaluations?";
    case "admin":
      return "Good day. Welcome to the EARIST Graduate School Assistant. How may I assist you with Graduate School policies, operational workflows, System Settings, or the Email Manager?";
    default:
      return "Good day. Welcome to the EARIST Graduate School Assistant. How may I assist you with our graduate programs, entrance examination guidelines, or academic policies?";
  }
}

export function ChatbotWidget() {
  const pathname = usePathname() || "/";
  const { data: session } = useSession();

  // Exam Integrity Guard: hide chatbot completely during the online Entrance Examination
  const isExamExecutionRoute = pathname.startsWith("/applicant/exam");

  const portalRole: PortalContextRole = useMemo(() => {
    if (pathname.startsWith("/applicant")) return "applicant";
    if (pathname.startsWith("/student")) return "student";
    if (pathname.startsWith("/panelist") || pathname.startsWith("/faculty")) {
      return "faculty";
    }
    if (pathname.startsWith("/admin")) return "admin";
    return "public";
  }, [pathname]);

  const [isOpen, setIsOpen] = useState(false);
  const [welcomeTimestamp, setWelcomeTimestamp] = useState<Date | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const displayedMessages = useMemo<Message[]>(
    () => [
      {
        id: "welcome",
        role: "bot",
        content: getWelcomeMessage(portalRole),
        timestamp: welcomeTimestamp,
      },
      ...messages,
    ],
    [portalRole, welcomeTimestamp, messages],
  );

  const visibleOpen = isOpen && !isExamExecutionRoute;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [displayedMessages, isTyping]);

  useEffect(() => {
    if (visibleOpen) {
      inputRef.current?.focus();
    }
  }, [visibleOpen]);

  if (isExamExecutionRoute) {
    return null;
  }

  const openChat = () => {
    setIsOpen(true);
    setWelcomeTimestamp((prev) => prev ?? new Date());
  };

  const resetChat = () => {
    setMessages([]);
    setWelcomeTimestamp(new Date());
    setInput("");
  };

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isTyping) return;

    const userMessage: Message = {
      id: generateId(),
      role: "user",
      content: trimmed,
      timestamp: new Date(),
    };

    const historySnapshot = messages
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsTyping(true);

    try {
      const apiBase = getClientBackendBaseUrl();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      // Only attach the authenticated session token on authenticated portal routes;
      // public pages strictly operate under unauthenticated public RBAC scope.
      if (portalRole !== "public" && session?.user?.accessToken) {
        headers.Authorization = `Bearer ${session.user.accessToken}`;
      }

      const response = await fetch(`${apiBase}/api/chat`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          message: trimmed,
          pathname,
          history: historySnapshot,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as ChatApiResponse;

      if (!response.ok) {
        const errorReply =
          data.error ||
          "We could not process your inquiry at the moment. Please try again shortly.";
        setMessages((prev) => [
          ...prev,
          {
            id: generateId(),
            role: "bot",
            content: errorReply,
            timestamp: new Date(),
            isOutOfScope: false,
          },
        ]);
        return;
      }

      const botMessage: Message = {
        id: generateId(),
        role: "bot",
        content:
          data.reply ||
          "No response was received. Please try submitting your inquiry again.",
        timestamp: new Date(),
        isOutOfScope: data.isOutOfScope ?? false,
      };
      setMessages((prev) => [...prev, botMessage]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: generateId(),
          role: "bot",
          content:
            "The Graduate School Assistant is temporarily unavailable. Please try again shortly or contact the Graduate School Office at gs@earist.edu.ph or (02) 8534-8267.",
          timestamp: new Date(),
          isOutOfScope: false,
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleSend = () => {
    void sendMessage(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const quickQuestions = QUICK_QUESTIONS_BY_ROLE[portalRole];

  return (
    <>
      {/* Floating Trigger Button */}
      {!visibleOpen && (
        <button
          onClick={openChat}
          className="group fixed right-5 bottom-5 z-50 flex items-center gap-2.5 rounded-full border border-[#D4A843]/70 bg-[#8B1A1A] py-2 pr-4 pl-2 text-white shadow-lg transition-all hover:bg-[#721414] hover:shadow-xl focus-visible:ring-2 focus-visible:ring-[#D4A843] focus-visible:ring-offset-2 focus-visible:outline-none sm:right-6 sm:bottom-6"
          aria-label="Open EARIST Graduate School Assistant"
        >
          <span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#D4A843] bg-white">
            <Image
              src={EARIST_SEAL_SRC}
              alt="EARIST Seal"
              width={40}
              height={40}
              className="h-full w-full object-cover"
            />
          </span>
          <span className="hidden flex-col text-left sm:flex">
            <span className="text-xs leading-tight font-semibold tracking-tight text-white">
              GS Assistant
            </span>
            <span className="text-[10px] leading-tight text-white/80">
              Ask an inquiry
            </span>
          </span>
          <MessageCircle
            className="h-4 w-4 shrink-0 text-[#D4A843] transition-transform group-hover:scale-105"
            aria-hidden="true"
          />
        </button>
      )}

      {/* Chat Panel */}
      {visibleOpen && (
        <div
          role="dialog"
          aria-label="EARIST Graduate School Assistant"
          className="fixed right-4 bottom-4 z-50 flex h-[540px] w-[calc(100vw-2rem)] max-w-[400px] flex-col overflow-hidden rounded-xl border border-[#E5DFD5] bg-white shadow-2xl sm:right-6 sm:bottom-6"
        >
          {/* Institutional Header */}
          <div className="flex items-center justify-between border-b-2 border-[#D4A843] bg-[#8B1A1A] px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#D4A843]/80 bg-white shadow-xs">
                <Image
                  src={EARIST_SEAL_SRC}
                  alt="EARIST Official Seal"
                  width={36}
                  height={36}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold tracking-tight text-white">
                  EARIST GS Assistant
                </h3>
                <p className="truncate text-[11px] font-medium text-white/80">
                  {ROLE_LABELS[portalRole]}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  onClick={resetChat}
                  title="Reset conversation"
                  className="rounded-md p-1.5 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
                  aria-label="Reset conversation"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
              <button
                onClick={() => setIsOpen(false)}
                className="rounded-md p-1.5 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
                aria-label="Close assistant"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto bg-[#FAF8F5] p-4">
            <div className="space-y-3.5">
              {displayedMessages.map((message) => (
                <div
                  key={message.id}
                  className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-[13.5px] ${
                      message.role === "user"
                        ? "bg-[#8B1A1A] text-white shadow-xs"
                        : message.isOutOfScope
                          ? "border border-amber-200 bg-amber-50/90 text-[#262220]"
                          : "border border-[#E5DFD5] bg-white text-[#262220] shadow-2xs"
                    }`}
                  >
                    <p className="leading-relaxed whitespace-pre-line">
                      {message.content}
                    </p>

                    <p
                      suppressHydrationWarning
                      className={`mt-1.5 text-[10px] ${
                        message.role === "user"
                          ? "text-white/65"
                          : "text-[#6B6460]"
                      }`}
                    >
                      {message.timestamp
                        ? message.timestamp.toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : ""}
                    </p>
                  </div>
                </div>
              ))}

              {/* Typing Indicator */}
              {isTyping && (
                <div className="flex justify-start">
                  <div className="rounded-xl border border-[#E5DFD5] bg-white px-3.5 py-2.5 shadow-2xs">
                    <div className="flex gap-1">
                      <div className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#8B1A1A]/50 [animation-delay:-0.3s]" />
                      <div className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#8B1A1A]/50 [animation-delay:-0.15s]" />
                      <div className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#8B1A1A]/50" />
                    </div>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Suggested Inquiries */}
          {messages.length === 0 && (
            <div className="border-t border-[#E5DFD5] bg-white px-4 py-3">
              <p className="mb-2 text-[11px] font-semibold tracking-wide text-[#6B6460] uppercase">
                Suggested Inquiries
              </p>
              <div className="flex flex-col gap-1.5">
                {quickQuestions.map((question) => (
                  <button
                    key={question}
                    onClick={() => void sendMessage(question)}
                    disabled={isTyping}
                    className="rounded-lg border border-[#E5DFD5] bg-[#FAF8F5] px-3 py-1.5 text-left text-xs font-medium text-[#262220] transition-colors hover:border-[#8B1A1A]/50 hover:bg-[#FDF0F0]/60 hover:text-[#8B1A1A] disabled:opacity-50"
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Input */}
          <div className="border-t border-[#E5DFD5] bg-white p-3">
            <div className="flex gap-2">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Type your inquiry..."
                className="flex-1 rounded-lg border border-[#D8D0C5] bg-white px-3 py-2 text-sm text-[#262220] placeholder:text-[#8A817C] transition-colors focus:border-[#8B1A1A] focus:ring-1 focus:ring-[#8B1A1A] focus:outline-none"
                disabled={isTyping}
              />
              <button
                onClick={handleSend}
                disabled={!input.trim() || isTyping}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#8B1A1A] text-white transition-colors hover:bg-[#721414] disabled:cursor-not-allowed disabled:opacity-45"
                aria-label="Send inquiry"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
