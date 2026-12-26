import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useMotionValue, useSpring } from 'motion/react';
import { ArrowUp, X, RotateCcw, EyeOff, Square, Copy, Check, RefreshCw, PackageCheck } from 'lucide-react';
import { GlowingOrbitalRing } from './MotionPrimitives';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  time: string;
  isError?: boolean;
  isStreaming?: boolean;
}

const SUGGESTED_PROMPTS = [
  'Recommend pure Unani remedies',
  'Track my order status',
  'Herbal deliveries & COD info',
];

const WELCOME_GREETING =
  'Hi! I can help you pick pure Unani remedies, track your order, or build a custom herbal basket.';

/**
 * Karar Matab website leaf logo inside a glowing orbital ring with subtle cursor parallax.
 */
const BrandLogoOrb: React.FC<{
  size?: 'md' | 'sm';
  isThinking?: boolean;
  isHovered?: boolean;
}> = ({ size = 'md', isThinking = false, isHovered = false }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const logoX = useSpring(rawX, { stiffness: 260, damping: 24, mass: 0.5 });
  const logoY = useSpring(rawY, { stiffness: 260, damping: 24, mass: 0.5 });

  const maxOffset = size === 'md' ? 3 : 1.5;

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const factor = Math.min(1, dist / 260);
      rawX.set((dx / dist) * maxOffset * factor);
      rawY.set((dy / dist) * maxOffset * factor);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', handlePointerMove);
  }, [maxOffset, rawX, rawY]);

  const isMd = size === 'md';

  return (
    <div ref={containerRef} className="inline-flex items-center justify-center select-none">
      <GlowingOrbitalRing
        tone="gold"
        ringPadding={isMd ? 'p-[3px]' : 'p-[2.5px]'}
        innerClassName={
          isMd
            ? 'h-14 w-14 bg-white p-2 shadow-[0_10px_28px_rgba(2,63,18,0.28)]'
            : 'h-9 w-9 bg-white p-1 shadow-sm'
        }
        className="shrink-0"
      >
        <motion.img
          src="/assets/extracted/logo_leaf.png"
          alt="Karar Matab"
          style={{ x: logoX, y: logoY }}
          animate={
            isThinking
              ? { scale: [1, 1.12, 1], rotate: [0, 5, -5, 0] }
              : isHovered
              ? { scale: 1.1 }
              : { scale: 1 }
          }
          transition={
            isThinking
              ? { duration: 0.9, repeat: Infinity, ease: 'easeInOut' }
              : { duration: 0.2 }
          }
          className="h-full w-full object-contain"
        />
      </GlowingOrbitalRing>
    </div>
  );
};

/**
 * Word-by-word smooth fade + blur reveal for greeting text.
 */
const StreamingWords: React.FC<{ text: string; delayOffset?: number }> = ({
  text,
  delayOffset = 0,
}) => {
  const words = text.split(' ');
  return (
    <span>
      {words.map((word, idx) => (
        <motion.span
          key={`${idx}-${word}`}
          initial={{ opacity: 0, y: 3, filter: 'blur(3px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{
            duration: 0.24,
            delay: delayOffset + idx * 0.028,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="inline-block mr-[0.28em]"
        >
          {word}
        </motion.span>
      ))}
    </span>
  );
};

export const KararMatabLiveChat: React.FC<{
  onOpenTrackPackage?: () => void;
  trackLabel?: string;
}> = ({ onOpenTrackPackage, trackLabel = 'Track My Package' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isRemoved, setIsRemoved] = useState(false);
  const [isLauncherHovered, setIsLauncherHovered] = useState(false);
  const [inputVal, setInputVal] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);

  const currentTimeStr = () =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isTyping]);

  useEffect(() => {
    if (isOpen) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 220);
      return () => window.clearTimeout(t);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
    };
  }, []);

  const stopGenerating = () => {
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    setIsTyping(false);
    setMessages((prev) =>
      prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m))
    );
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    } catch {
      // clipboard unavailable
    }
  };

  const runPrompt = async (
    clean: string,
    baseHistory: ChatMessage[],
    appendUserMessage: boolean
  ) => {
    if (!clean || isTyping) return;

    const historySnapshot = baseHistory
      .filter((m) => !m.isError)
      .slice(-12)
      .map((m) => ({ sender: m.sender, text: m.text }));

    const botMsgId = `${Date.now()}-b`;
    if (appendUserMessage) {
      const userMsg: ChatMessage = {
        id: `${Date.now()}-u`,
        sender: 'user',
        text: clean,
        time: currentTimeStr(),
      };
      setMessages([...baseHistory, userMsg]);
      setInputVal('');
      if (inputRef.current) {
        inputRef.current.style.height = 'auto';
      }
    } else {
      setMessages(baseHistory);
    }

    setIsTyping(true);
    const controller = new AbortController();
    streamAbortRef.current = controller;

    try {
      const response = await fetch('/api/ai/chat/stream', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean,
          history: historySnapshot,
        }),
      });

      const contentType = (response.headers.get('content-type') || '').toLowerCase();

      if (response.ok && contentType.includes('text/event-stream') && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let sseBuffer = '';
        let accumulated = '';
        let createdBotBubble = false;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          sseBuffer += decoder.decode(value, { stream: true });
          const lines = sseBuffer.split('\n');
          sseBuffer = lines.pop() ?? '';

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const payloadStr = line.slice(5).trim();
            if (!payloadStr) continue;
            try {
              const payload = JSON.parse(payloadStr) as {
                delta?: string;
                error?: string;
                done?: boolean;
              };
              if (payload.error) {
                if (!createdBotBubble) {
                  setMessages((prev) => [
                    ...prev,
                    {
                      id: `${Date.now()}-e`,
                      sender: 'bot',
                      text: payload.error!,
                      time: currentTimeStr(),
                      isError: true,
                    },
                  ]);
                } else {
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === botMsgId
                        ? { ...m, isStreaming: false, isError: true, text: payload.error! }
                        : m
                    )
                  );
                }
                return;
              }
              if (typeof payload.delta === 'string' && payload.delta.length > 0) {
                accumulated += payload.delta;
                if (!createdBotBubble) {
                  createdBotBubble = true;
                  setMessages((prev) => [
                    ...prev,
                    {
                      id: botMsgId,
                      sender: 'bot',
                      text: accumulated,
                      time: currentTimeStr(),
                      isStreaming: true,
                    },
                  ]);
                } else {
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === botMsgId ? { ...m, text: accumulated } : m
                    )
                  );
                }
              }
              if (payload.done && createdBotBubble) {
                setMessages((prev) =>
                  prev.map((m) => (m.id === botMsgId ? { ...m, isStreaming: false } : m))
                );
              }
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }

        if (createdBotBubble) {
          setMessages((prev) =>
            prev.map((m) => (m.id === botMsgId ? { ...m, isStreaming: false } : m))
          );
          return;
        }
      }

      // Non-streaming JSON fallback / error response
      const rawText = await response.text();
      let data: { reply?: string; error?: string } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        // non-JSON response
      }
      const replyText = typeof data?.reply === 'string' ? data.reply.trim() : '';
      if (!response.ok || !replyText) {
        const errText =
          typeof data?.error === 'string' && data.error.trim()
            ? data.error.trim()
            : `Add OPENAI_API_KEY (ChatGPT) or a billing-enabled GEMINI_API_KEY in Settings > Secrets.`;
        setMessages((prev) => [
          ...prev,
          {
            id: `${Date.now()}-e`,
            sender: 'bot',
            text: errText,
            time: currentTimeStr(),
            isError: true,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: botMsgId,
            sender: 'bot',
            text: replyText,
            time: currentTimeStr(),
          },
        ]);
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-e`,
          sender: 'bot',
          text: 'Network error while contacting the AI assistant. Please try again.',
          time: currentTimeStr(),
          isError: true,
        },
      ]);
    } finally {
      if (streamAbortRef.current === controller) {
        streamAbortRef.current = null;
      }
      setIsTyping(false);
    }
  };

  const sendPrompt = (text: string) => {
    const clean = text.trim();
    if (!clean || isTyping) return;
    runPrompt(clean, messages, true);
  };

  const regenerateLastReply = () => {
    if (isTyping || messages.length === 0) return;
    let lastUserIdx = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].sender === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx < 0) return;
    const promptText = messages[lastUserIdx].text;
    const historyUpToUser = messages.slice(0, lastUserIdx + 1);
    runPrompt(promptText, historyUpToUser, false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendPrompt(inputVal);
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      {isRemoved ? (
        <div className="fixed bottom-5 right-5 z-[998] flex flex-col items-end gap-2">
          {onOpenTrackPackage && (
            <motion.button
              type="button"
              whileHover={{ y: -1.5, scale: 1.06 }}
              whileTap={{ scale: 0.94 }}
              onClick={onOpenTrackPackage}
              title={trackLabel}
              aria-label={trackLabel}
              className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-white/95 bg-[#0AA725] text-white shadow-[0_8px_22px_rgba(10,167,37,0.35)] hover:bg-[#098e20] transition-colors cursor-pointer"
            >
              <PackageCheck className="h-5 w-5" />
            </motion.button>
          )}
          <motion.button
            type="button"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              setIsRemoved(false);
              setIsOpen(true);
            }}
            title="Restore AI Assistant"
            className="inline-flex items-center gap-2 rounded-full bg-[#023F12] border border-emerald-400/40 px-4 py-2.5 text-xs font-bold text-white shadow-[0_10px_30px_rgba(2,63,18,0.35)] hover:bg-[#064E22] transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5 text-emerald-300" />
            <span>Show Assistant</span>
          </motion.button>
        </div>
      ) : (
        <AnimatePresence>
          {!isOpen && (
            <motion.div
              key="orb-launcher"
              initial={{ scale: 0.6, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.35, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 26 }}
              className="fixed bottom-5 right-5 z-[998] flex flex-col items-end gap-2.5"
            >
              {onOpenTrackPackage && (
                <div className="flex w-[62px] justify-center">
                  <motion.button
                    type="button"
                    whileHover={{ y: -1.5, scale: 1.06 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={onOpenTrackPackage}
                    title={trackLabel}
                    aria-label={trackLabel}
                    className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-white/95 bg-[#0AA725] text-white shadow-[0_8px_22px_rgba(10,167,37,0.35)] hover:bg-[#098e20] transition-colors cursor-pointer"
                  >
                    <PackageCheck className="h-5 w-5" />
                  </motion.button>
                </div>
              )}

              <div
                className="flex items-center gap-3"
                onMouseEnter={() => setIsLauncherHovered(true)}
                onMouseLeave={() => setIsLauncherHovered(false)}
              >
                {/* Floating "Need a hand?" hover pill */}
                <AnimatePresence>
                  {isLauncherHovered && (
                    <motion.div
                      initial={{ opacity: 0, x: 10, scale: 0.92 }}
                      animate={{ opacity: 1, x: 0, scale: 1 }}
                      exit={{ opacity: 0, x: 8, scale: 0.94 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      className="pointer-events-none whitespace-nowrap rounded-full bg-white dark:bg-[#171A21] border border-black/8 dark:border-white/15 px-3.5 py-2 text-xs font-semibold text-[#111317] dark:text-white shadow-[0_10px_28px_rgba(0,0,0,0.16)]"
                    >
                      Need a hand?
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Floating 3D Orb Button with subtle levitation + shadow */}
                <motion.button
                  type="button"
                  aria-label="Open Karar Matab Herbal Assistant"
                  onClick={() => {
                    setIsLauncherHovered(false);
                    setIsOpen(true);
                  }}
                  whileHover={{ scale: 1.07 }}
                  whileTap={{ scale: 0.93 }}
                  animate={{ y: [0, -3.5, 0] }}
                  transition={{
                    y: { duration: 3.4, repeat: Infinity, ease: 'easeInOut' },
                  }}
                  className="relative flex flex-col items-center cursor-pointer focus:outline-none"
                >
                  <BrandLogoOrb size="md" isHovered={isLauncherHovered} />
                  <motion.span
                    aria-hidden="true"
                    animate={{ scale: [1, 0.88, 1], opacity: [0.24, 0.14, 0.24] }}
                    transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
                    className="mt-1.5 h-1.5 w-8 rounded-full bg-[#023F12]/40 blur-[4px]"
                  />
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}

      {/* Obsidian Glass AI Assistant Card */}
      <AnimatePresence>
        {isOpen && !isRemoved && (
          <motion.div
            key="ai-assistant-panel"
            initial={{ opacity: 0, scale: 0.28, y: 18, borderRadius: 999 }}
            animate={{ opacity: 1, scale: 1, y: 0, borderRadius: 24 }}
            exit={{ opacity: 0, scale: 0.25, y: 18, borderRadius: 999 }}
            transition={{ type: 'spring', stiffness: 360, damping: 29, mass: 0.85 }}
            style={{ transformOrigin: 'bottom right' }}
            className="fixed bottom-5 right-5 z-[999] flex w-[92vw] max-w-[390px] flex-col overflow-hidden border border-white/12 bg-gradient-to-b from-[#16181E] via-[#101216] to-[#0B0C0F] text-white shadow-[0_24px_70px_rgba(0,0,0,0.58)] backdrop-blur-xl"
          >
            {/* Ambient subtle top spotlight */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 left-1/2 h-36 w-64 -translate-x-1/2 rounded-full bg-white/[0.04] blur-2xl"
            />

            {/* Header */}
            <div className="relative z-10 flex items-center justify-between px-4 pt-4 pb-3">
              <div className="flex items-center gap-3">
                <BrandLogoOrb size="sm" isThinking={isTyping} />
                <div className="leading-tight">
                  <h3 className="text-[14px] font-bold tracking-tight text-white">
                    Karar Matab
                  </h3>
                  <p className="text-[11px] font-medium text-white/55">
                    Your herbal assistant
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      stopGenerating();
                      setMessages([]);
                    }}
                    title="New chat"
                    aria-label="New chat"
                    className="rounded-lg p-1.5 text-white/45 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    setIsRemoved(true);
                  }}
                  title="Hide assistant"
                  aria-label="Hide assistant"
                  className="rounded-lg p-1.5 text-white/45 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close assistant"
                  className="rounded-lg p-1.5 text-white/55 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Body: Scrollable Greeting / Messages + Staggered Suggestions */}
            <div className="relative z-10 flex max-h-[380px] min-h-[260px] flex-col overflow-y-auto px-4 pt-1 pb-3 space-y-3 scrollbar-thin">
              {/* Gradient Glass Welcome Bubble */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: 0.08 }}
                className="rounded-2xl border border-white/[0.08] bg-gradient-to-br from-white/[0.09] via-white/[0.04] to-transparent p-3.5 text-[13.5px] leading-relaxed text-white/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
              >
                <StreamingWords text={WELCOME_GREETING} delayOffset={0.1} />
              </motion.div>

              {/* Suggested Prompts (visible before first message) */}
              {messages.length === 0 && (
                <div className="flex flex-col items-start gap-1 pt-1">
                  {SUGGESTED_PROMPTS.map((prompt, index) => (
                    <motion.button
                      key={prompt}
                      type="button"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.25,
                        delay: 0.48 + index * 0.12,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      onClick={() => sendPrompt(prompt)}
                      className="rounded-full border border-transparent px-3.5 py-2 text-left text-[12.5px] font-medium text-white/75 transition-all duration-150 hover:border-white/25 hover:bg-white/[0.07] hover:text-white cursor-pointer"
                    >
                      {prompt}
                    </motion.button>
                  ))}
                </div>
              )}

              {/* Conversation Thread */}
              {messages.map((m, idx) => {
                const isLastBot =
                  m.sender === 'bot' && idx === messages.length - 1 && !m.isStreaming;
                return (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className={`flex flex-col ${
                      m.sender === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap ${
                        m.sender === 'user'
                          ? 'bg-white/14 text-white border border-white/10 rounded-tr-sm'
                          : m.isError
                          ? 'border border-rose-400/35 bg-rose-500/15 text-rose-100 rounded-tl-sm'
                          : 'border border-white/[0.08] bg-gradient-to-br from-white/[0.08] to-white/[0.02] text-white/95 rounded-tl-sm'
                      }`}
                    >
                      <span>{m.text}</span>
                      {m.isStreaming && (
                        <span className="inline-block ml-1 h-3.5 w-1.5 align-middle bg-amber-400 animate-pulse rounded-xs" />
                      )}
                    </div>

                    {m.sender === 'bot' && !m.isStreaming && !m.isError && (
                      <div className="mt-1 flex items-center gap-2 px-1 text-[10.5px] text-white/40">
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(m.id, m.text)}
                          className="inline-flex items-center gap-1 hover:text-white/80 transition-colors cursor-pointer"
                          title="Copy reply"
                        >
                          {copiedId === m.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" />
                              <span className="text-emerald-400">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                        {isLastBot && !isTyping && (
                          <button
                            type="button"
                            onClick={regenerateLastReply}
                            className="inline-flex items-center gap-1 hover:text-white/80 transition-colors cursor-pointer"
                            title="Regenerate response"
                          >
                            <RefreshCw className="h-3 w-3" />
                            <span>Regenerate</span>
                          </button>
                        )}
                      </div>
                    )}
                  </motion.div>
                );
              })}

              {/* Typing indicator before first token arrives */}
              {isTyping && !messages.some((m) => m.isStreaming) && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="inline-flex w-16 items-center justify-center gap-1.5 rounded-2xl rounded-tl-sm border border-white/[0.08] bg-white/[0.06] px-3 py-2.5"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-bounce" />
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-bounce [animation-delay:0.15s]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-bounce [animation-delay:0.3s]" />
                </motion.div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Bottom ChatGPT-style Multiline Input Bar */}
            <div className="relative z-10 px-3.5 pb-3.5 pt-1">
              <form
                onSubmit={handleSubmit}
                className="flex items-end gap-2 rounded-2xl border border-white/10 bg-[#1A1D24] pl-3.5 pr-1.5 py-1.5 shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)] focus-within:border-amber-400/50 transition-colors"
              >
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={inputVal}
                  onChange={(e) => {
                    setInputVal(e.target.value);
                    e.target.style.height = 'auto';
                    e.target.style.height = `${Math.min(e.target.scrollHeight, 96)}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendPrompt(inputVal);
                    }
                  }}
                  placeholder="Ask Karar Matab anything..."
                  className="max-h-24 flex-1 resize-none bg-transparent py-1.5 text-[12.5px] text-white placeholder:text-white/40 focus:outline-none leading-snug"
                />
                {isTyping ? (
                  <motion.button
                    type="button"
                    onClick={stopGenerating}
                    whileHover={{ scale: 1.06 }}
                    whileTap={{ scale: 0.92 }}
                    aria-label="Stop generating"
                    title="Stop generating"
                    className="mb-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors cursor-pointer"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                  </motion.button>
                ) : (
                  <motion.button
                    type="submit"
                    disabled={!inputVal.trim()}
                    whileHover={{ scale: 1.06 }}
                    whileTap={{ scale: 0.92 }}
                    aria-label="Send message"
                    className="mb-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#FBBF24] to-[#EAB308] text-[#111317] shadow-[0_0_16px_rgba(251,191,36,0.42)] disabled:opacity-45 disabled:shadow-none transition-opacity cursor-pointer"
                  >
                    <ArrowUp className="h-4 w-4 stroke-[2.5]" />
                  </motion.button>
                )}
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>,
    document.body
  );
};
