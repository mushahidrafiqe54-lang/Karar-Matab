import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { MessageCircle, X, Send, User, Mail, ChevronRight, RotateCcw } from 'lucide-react';
import { GlowingOrbitalRing } from './MotionPrimitives';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  time: string;
}

export const KararMatabLiveChat: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isRemoved, setIsRemoved] = useState(false);
  const [step, setStep] = useState<'welcome' | 'form' | 'chat'>('welcome');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [inputVal, setInputVal] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const currentTimeStr = () =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  useEffect(() => {
    if (step === 'chat' && messages.length === 0) {
      setMessages([
        {
          id: '1',
          sender: 'bot',
          text: `Hi ${firstName || 'sir'}, I'm the Karar Matab Herbal Care Assistant. Designed to make your shopping experience seamless. How can I assist you today?`,
          time: currentTimeStr(),
        },
      ]);
    }
  }, [step, firstName]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isTyping]);

  const handleStartChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !email.trim() || !agreed) return;
    setStep('chat');
  };

  const handleQuickTopic = (topic: string) => {
    const userMsg: ChatMessage = {
      id: String(Date.now()),
      sender: 'user',
      text: topic,
      time: currentTimeStr(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsTyping(true);

    window.setTimeout(() => {
      let replyText = 'Connecting you to a member of our support team.';
      if (topic === 'Exchange / Returns') {
        replyText = 'Our return & exchange policy covers 100% pure Unani herbal products within 7 days of delivery.';
      } else if (topic === 'Order Status & Tracking') {
        replyText = 'You can track your order instantly using the Track Package button in the website header.';
      } else if (topic === 'Herbal Deliveries') {
        replyText = 'We ship nationwide across Pakistan with express (1-2 days) and standard (2-4 days) courier services.';
      } else if (topic === 'Custom Baskets & Formulas') {
        replyText = 'You can build your custom wellness basket using our interactive Basket Builder on the homepage!';
      }
      setMessages((prev) => [
        ...prev,
        {
          id: String(Date.now() + 1),
          sender: 'bot',
          text: replyText,
          time: currentTimeStr(),
        },
      ]);
      setIsTyping(false);
    }, 900);
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const text = inputVal.trim();
    if (!text) return;
    const userMsg: ChatMessage = {
      id: String(Date.now()),
      sender: 'user',
      text,
      time: currentTimeStr(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInputVal('');
    setIsTyping(true);

    window.setTimeout(() => {
      let botReply = 'Thank you for reaching out to Karar Matab Unani Care. Our herbal specialist will assist you shortly.';
      const lower = text.toLowerCase();
      if (lower.includes('shilajit') || lower.includes('majoon') || lower.includes('honey')) {
        botReply = 'All our formulations like Pure Sidr Honey & Herbal Majoon are 100% organic and prepared with authentic Unani botanicals.';
      } else if (lower.includes('price') || lower.includes('cost') || lower.includes('rs')) {
        botReply = 'You can view all product prices and active 45% seasonal discounts directly on our storefront catalog.';
      } else if (lower.includes('hi') || lower.includes('hello')) {
        botReply = `Hello ${firstName || 'sir'}, how can I help you with our herbal remedies today?`;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: String(Date.now() + 1),
          sender: 'bot',
          text: botReply,
          time: currentTimeStr(),
        },
      ]);
      setIsTyping(false);
    }, 1000);
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      {/* If chat was removed, show a subtle floating "Show Chat" / Restore button so the user can bring it back anytime */}
      {isRemoved ? (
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
          title="Restore Support Chat"
          className="fixed bottom-5 right-5 z-[998] inline-flex items-center gap-2 rounded-full bg-[#023F12] border-2 border-emerald-400/50 px-4 py-2.5 text-xs font-extrabold text-white shadow-[0_8px_30px_rgba(2,63,18,0.45)] hover:bg-[#064E22] transition-colors cursor-pointer"
        >
          <RotateCcw className="h-4 w-4 text-emerald-300" />
          <span>Show Chat</span>
        </motion.button>
      ) : (
        /* Floating Chat Trigger Button */
        <motion.button
          type="button"
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.94 }}
          onClick={() => {
            if (!isOpen && step === 'welcome') {
              setStep('form');
            }
            setIsOpen((prev) => !prev);
          }}
          aria-label="Open Karar Matab Support Chat"
          className="fixed bottom-5 right-5 z-[998] inline-flex items-center justify-center rounded-full text-white shadow-[0_8px_30px_rgba(2,63,18,0.45)] cursor-pointer"
        >
          <GlowingOrbitalRing
            tone="gold"
            ringPadding="p-[3px]"
            innerClassName="h-14 w-14 bg-[#023F12] hover:bg-[#064E22] transition-colors text-white"
          >
            {isOpen ? (
              <X className="h-6 w-6" />
            ) : (
              <div className="relative flex items-center justify-center">
                <MessageCircle className="h-6 w-6 text-white" />
                <span className="absolute -top-1 -right-1 flex h-3 w-3">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-3 w-3 rounded-full bg-[#0AA725]" />
                </span>
              </div>
            )}
          </GlowingOrbitalRing>
        </motion.button>
      )}

      {/* Chat Window Popup */}
      <AnimatePresence>
        {isOpen && !isRemoved && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-22 right-5 z-[999] flex w-[92vw] max-w-[380px] flex-col overflow-hidden rounded-2xl border border-[#CBE7C8] dark:border-emerald-800 bg-white dark:bg-[#0A1E10] shadow-[0_12px_48px_rgba(0,0,0,0.22)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between bg-[#023F12] px-4 py-3.5 text-white">
              <div className="flex items-center gap-3">
                <GlowingOrbitalRing
                  tone="gold"
                  ringPadding="p-[2.5px]"
                  innerClassName="h-9 w-9 bg-white p-1 shadow-sm"
                  className="shrink-0"
                >
                  <img
                    src="/assets/extracted/logo_leaf.png"
                    alt="Karar Matab"
                    className="h-full w-full object-contain"
                  />
                </GlowingOrbitalRing>
                <div>
                  <h3 className="text-sm font-extrabold tracking-tight">Karar Matab</h3>
                  <p className="text-[10px] text-emerald-200/90 font-medium flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Online Herbal Specialist
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    setIsRemoved(true);
                  }}
                  aria-label="Remove chat"
                  className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-2.5 py-1 text-[11px] font-bold text-white transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Remove Chat</span>
                </button>
              </div>
            </div>

            {/* Step 1: Pre-Chat Lead Form */}
            {step === 'form' && (
              <form onSubmit={handleStartChat} className="p-5 space-y-4">
                <div className="text-center space-y-1">
                  <h4 className="text-sm font-extrabold text-gray-900 dark:text-white">
                    Start a Conversation
                  </h4>
                  <p className="text-xs text-gray-500 dark:text-emerald-200/70">
                    Please fill in your details to connect with our support team.
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 dark:text-emerald-200 mb-1">
                      First Name *
                    </label>
                    <div className="relative flex items-center">
                      <User className="absolute left-3 h-4 w-4 text-gray-400" />
                      <input
                        type="text"
                        required
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="e.g. Mushahid"
                        className="w-full rounded-xl border border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#06140A] pl-9 pr-3 py-2 text-xs text-gray-900 dark:text-white focus:border-[#0AA725] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 dark:text-emerald-200 mb-1">
                      Last Name
                    </label>
                    <div className="relative flex items-center">
                      <User className="absolute left-3 h-4 w-4 text-gray-400" />
                      <input
                        type="text"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder="e.g. Rafiqe"
                        className="w-full rounded-xl border border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#06140A] pl-9 pr-3 py-2 text-xs text-gray-900 dark:text-white focus:border-[#0AA725] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 dark:text-emerald-200 mb-1">
                      Email *
                    </label>
                    <div className="relative flex items-center">
                      <Mail className="absolute left-3 h-4 w-4 text-gray-400" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@gmail.com"
                        className="w-full rounded-xl border border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#06140A] pl-9 pr-3 py-2 text-xs text-gray-900 dark:text-white focus:border-[#0AA725] focus:outline-none"
                      />
                    </div>
                  </div>

                  <label className="flex items-start gap-2 pt-1 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      required
                      checked={agreed}
                      onChange={(e) => setAgreed(e.target.checked)}
                      className="mt-0.5 rounded border-gray-300 text-[#023F12] focus:ring-[#0AA725]"
                    />
                    <span className="text-[11px] text-gray-600 dark:text-emerald-200/80 leading-snug">
                      By joining the chat, you accept our <strong className="underline">Privacy Policy</strong>.
                    </span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={!firstName.trim() || !email.trim() || !agreed}
                  className="w-full rounded-xl bg-[#023F12] hover:bg-[#055a1c] py-3 text-xs font-extrabold text-white shadow-md disabled:opacity-50 transition-colors cursor-pointer"
                >
                  START CHAT
                </button>
              </form>
            )}

            {/* Step 2: Active Chat Interface */}
            {step === 'chat' && (
              <div className="flex h-[380px] flex-col bg-[#FAF8F2] dark:bg-[#06140A]">
                {/* Messages Container */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  <div className="text-center">
                    <span className="rounded-full bg-gray-200 dark:bg-emerald-900/60 px-3 py-1 text-[10px] font-bold text-gray-600 dark:text-emerald-200">
                      Chat started at {messages[0]?.time || currentTimeStr()}
                    </span>
                  </div>

                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs shadow-xs ${
                          m.sender === 'user'
                            ? 'bg-[#023F12] text-white rounded-tr-none'
                            : 'bg-white dark:bg-[#0D2112] text-gray-800 dark:text-emerald-100 border border-gray-200/80 dark:border-emerald-800/80 rounded-tl-none'
                        }`}
                      >
                        {m.sender === 'bot' && (
                          <p className="text-[10px] font-bold text-[#0AA725] mb-0.5">Karar Matab</p>
                        )}
                        <p className="leading-relaxed">{m.text}</p>
                      </div>
                      <span className="mt-1 text-[9px] text-gray-400 dark:text-emerald-300/60 px-1">
                        {m.time}
                      </span>
                    </div>
                  ))}

                  {/* Quick Topics */}
                  {messages.length === 1 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[10px] font-bold text-gray-500 dark:text-emerald-300/70 px-1">
                        Select a topic:
                      </p>
                      {['Exchange / Returns', 'Order Status & Tracking', 'Herbal Deliveries', 'Custom Baskets & Formulas'].map(
                        (topic) => (
                          <button
                            key={topic}
                            type="button"
                            onClick={() => handleQuickTopic(topic)}
                            className="flex w-full items-center justify-between rounded-xl border border-[#CBE7C8] dark:border-emerald-800 bg-white dark:bg-[#0D1E12] px-3 py-2 text-left text-xs font-semibold text-[#023F12] dark:text-[#86EFAC] hover:bg-[#EFF9EE] transition-colors cursor-pointer"
                          >
                            <span>{topic}</span>
                            <ChevronRight className="h-3.5 w-3.5 text-[#0AA725]" />
                          </button>
                        )
                      )}
                    </div>
                  )}

                  {isTyping && (
                    <div className="flex items-center gap-1.5 bg-white dark:bg-[#0D1E12] border border-gray-200 dark:border-emerald-800 rounded-2xl rounded-tl-none px-3.5 py-2.5 w-20">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#0AA725] animate-bounce" />
                      <span className="h-1.5 w-1.5 rounded-full bg-[#0AA725] animate-bounce [animation-delay:0.2s]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-[#0AA725] animate-bounce [animation-delay:0.4s]" />
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>

                {/* Input Bar */}
                <form
                  onSubmit={handleSendMessage}
                  className="flex items-center gap-2 border-t border-gray-200 dark:border-emerald-900 bg-white dark:bg-[#0D1E12] p-3"
                >
                  <input
                    type="text"
                    value={inputVal}
                    onChange={(e) => setInputVal(e.target.value)}
                    placeholder="Write your message..."
                    className="flex-1 rounded-xl border border-gray-300 dark:border-emerald-800 bg-gray-50 dark:bg-[#06140A] px-3 py-2 text-xs text-gray-900 dark:text-white focus:border-[#0AA725] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!inputVal.trim()}
                    aria-label="Send message"
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#023F12] hover:bg-[#055a1c] text-white disabled:opacity-40 transition-colors cursor-pointer shrink-0"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>,
    document.body
  );
};
