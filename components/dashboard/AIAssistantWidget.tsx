'use client';

import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, Minus, Send, Sparkles, Loader2 } from 'lucide-react';
import Image from 'next/image';
import {
  ENTRANCE_VARIANTS,
  HOVER_PRESETS,
  TRANSITION_PRESETS,
  getMinimalVariants,
  resolveTransition,
} from '@/lib/motion/tokens';
import { useMotionPreferences } from '@/components/motion/MotionProvider';

export function AIAssistantWidget() {
  const { isMinimal } = useMotionPreferences();
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Array<{ sender: 'user' | 'bot'; text: string }>>([
    { sender: 'bot', text: 'Halo, Admin PUPR 👋 Saya PURI AI Assistant. Ada yang bisa saya bantu terkait permohonan & pengaduan PUPR Garut hari ini?' },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: isMinimal ? 'auto' : 'smooth' });
    }
  }, [messages, isOpen, isMinimal]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const quickPrompts = [
    'Ringkasan Permohonan Hari Ini',
    'Permohonan Terbanyak',
    'Pengaduan Terbanyak',
    'Buat Laporan Mingguan',
  ];

  const handleSend = async (textToSend?: string) => {
    const query = textToSend || input;
    if (!query.trim() || loading) return;

    const userMessage = { sender: 'user' as const, text: query };
    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    if (!textToSend) setInput('');
    setLoading(true);

    try {
      const response = await fetch('/api/gemini/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: query,
          history: newMessages.slice(-6),
        }),
      });

      const data = await response.json();
      if (data.text) {
        setMessages((prev) => [...prev, { sender: 'bot', text: data.text }]);
      } else {
        setMessages((prev) => [
          ...prev,
          { sender: 'bot', text: 'Maaf, terjadi masalah saat memproses permintaan dengan Gemini AI.' },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { sender: 'bot', text: 'Gagal terhubung ke layanan AI. Silakan periksa koneksi Anda.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const panelVariants = isMinimal
    ? getMinimalVariants(ENTRANCE_VARIANTS.scaleFade)
    : ENTRANCE_VARIANTS.scaleFade;
  const msgVariants = isMinimal
    ? getMinimalVariants(ENTRANCE_VARIANTS.messageBubble)
    : ENTRANCE_VARIANTS.messageBubble;

  return (
    <div className="fixed bottom-6 right-6 z-50">
      <AnimatePresence mode="wait" initial={false}>
        {!isOpen ? (
          <motion.button
            key="ai-widget-launcher"
            type="button"
            onClick={() => setIsOpen(true)}
            initial={isMinimal ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 6 }}
            animate={isMinimal ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={isMinimal ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 4 }}
            whileHover={isMinimal ? undefined : HOVER_PRESETS.buttonHover}
            whileTap={isMinimal ? undefined : HOVER_PRESETS.buttonTap}
            transition={resolveTransition(TRANSITION_PRESETS.hover, isMinimal)}
            className="flex items-center gap-2 bg-[#0F4C81] hover:bg-[#0B3A63] text-white px-4 py-2.5 rounded-full shadow-lg border border-[#0B3A63] cursor-pointer group"
            title="Buka PURI AI Assistant"
          >
            <div className="relative flex items-center justify-center">
              <Image src="/puri.png" alt="PURI" width={20} height={20} className="w-5 h-5 rounded-full object-contain" />
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-emerald-400 rounded-full border border-[#0F4C81]" />
            </div>
            <span className="text-xs font-bold tracking-wide">Tanya PURI AI</span>
            <Sparkles className="w-3.5 h-3.5 text-[#F4B400] group-hover:rotate-12 transition-transform" />
          </motion.button>
        ) : (
          <motion.div
            key="ai-widget-panel"
            role="dialog"
            aria-label="PURI AI Assistant"
            variants={panelVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="w-80 sm:w-96 bg-white border border-slate-200 rounded-2xl shadow-xl flex flex-col overflow-hidden origin-bottom-right"
          >
            {/* Header */}
            <div className="bg-[#0F4C81] text-white px-4 py-3 flex items-center justify-between border-b-2 border-[#F4B400]">
              <div className="flex items-center gap-2">
                <Image src="/puri.png" alt="PURI" width={20} height={20} className="w-5 h-5 rounded-full object-contain bg-white p-0.5" />
                <span className="text-xs font-bold tracking-wide">PURI AI ASSISTANT</span>
                <span className="text-[9px] bg-emerald-500/20 text-emerald-100 px-1.5 py-0.5 rounded border border-emerald-400/40 font-mono">
                  READY
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Perkecil Asisten"
                  className="p-1 text-blue-100 hover:text-white hover:bg-white/15 rounded transition-colors cursor-pointer"
                  title="Perkecil"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Tutup Asisten"
                  className="p-1 text-blue-100 hover:text-white hover:bg-white/15 rounded transition-colors cursor-pointer"
                  title="Tutup"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Message Area */}
            <div className="p-4 flex flex-col gap-3 max-h-[320px] min-h-[180px] overflow-y-auto bg-slate-50 custom-scrollbar">
              {messages.map((msg, index) => (
                <motion.div
                  key={index}
                  variants={msgVariants}
                  initial="hidden"
                  animate="visible"
                  className={`flex flex-col text-xs ${
                    msg.sender === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] px-3 py-2 rounded-xl leading-relaxed whitespace-pre-wrap ${
                      msg.sender === 'user'
                        ? 'bg-[#0F4C81] text-white rounded-br-none'
                        : 'bg-white border border-slate-200 text-slate-800 rounded-bl-none shadow-2xs'
                    }`}
                  >
                    {msg.text}
                  </div>
                </motion.div>
              ))}

              {loading && (
                <motion.div
                  variants={msgVariants}
                  initial="hidden"
                  animate="visible"
                  className="flex items-center gap-2 text-xs text-[#0F4C81] bg-blue-50 border border-blue-200 p-2.5 rounded-xl w-fit"
                >
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>PURI AI sedang memproses...</span>
                </motion.div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Quick Prompts */}
            <div className="px-3 py-2 flex flex-wrap gap-1.5 border-t border-slate-200 bg-white">
              {quickPrompts.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSend(p)}
                  disabled={loading}
                  className="text-[10px] bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-[#0F4C81] border border-slate-200 hover:border-blue-200 px-2 py-1 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                >
                  {p}
                </button>
              ))}
            </div>

            {/* Input Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Tanyakan seputar layanan PUPR..."
                disabled={loading}
                className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-[#0F4C81]"
              />
              <button
                type="submit"
                disabled={!input.trim() || loading}
                className="p-2 bg-[#0F4C81] hover:bg-[#0B3A63] disabled:opacity-40 text-white rounded-lg transition-colors cursor-pointer active:scale-95"
                title="Kirim Pesan"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
