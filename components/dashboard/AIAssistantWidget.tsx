'use client';

import React, { useState, useRef, useEffect } from 'react';
import { X, Minus, Send, Sparkles, Loader2 } from 'lucide-react';
import Image from 'next/image';

export function AIAssistantWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Array<{ sender: 'user' | 'bot'; text: string }>>([
    { sender: 'bot', text: 'Halo, Admin PUPR 👋 Saya PURI AI Assistant. Ada yang bisa saya bantu terkait permohonan & pengaduan PUPR Garut hari ini?' },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen]);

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

  if (!isOpen) {
    return (
      <div className="fixed bottom-6 right-6 z-50">
        <button
          onClick={() => setIsOpen(true)}
          className="flex items-center gap-2 bg-[#0F4C81] hover:bg-[#0B3A63] text-white px-4 py-2.5 rounded-full shadow-lg transition-all border border-[#0B3A63] cursor-pointer group"
          title="Buka PURI AI Assistant"
        >
          <div className="relative flex items-center justify-center">
            <Image src="/puri.png" alt="PURI" width={20} height={20} className="w-5 h-5 rounded-full object-contain" />
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-emerald-400 rounded-full border border-[#0F4C81]" />
          </div>
          <span className="text-xs font-bold tracking-wide">Tanya PURI AI</span>
          <Sparkles className="w-3.5 h-3.5 text-[#F4B400] group-hover:rotate-12 transition-transform" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-6 right-6 w-80 sm:w-96 bg-white border border-slate-200 rounded-2xl shadow-xl flex flex-col overflow-hidden z-50">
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
            onClick={() => setIsOpen(false)}
            className="p-1 text-blue-100 hover:text-slate-900 hover:bg-white/10 rounded transition-colors cursor-pointer"
            title="Perkecil"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            onClick={() => setIsOpen(false)}
            className="p-1 text-blue-100 hover:text-slate-900 hover:bg-white/10 rounded transition-colors cursor-pointer"
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Message Area */}
      <div className="p-4 flex flex-col gap-3 max-h-[320px] min-h-[180px] overflow-y-auto bg-slate-50 custom-scrollbar">
        {messages.map((msg, index) => (
          <div
            key={index}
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
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-[#0F4C81] bg-blue-50 border border-blue-200 p-2.5 rounded-xl w-fit">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>PURI AI sedang memproses...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick Prompts */}
      <div className="px-3 py-2 flex flex-wrap gap-1.5 border-t border-slate-200 bg-white">
        {quickPrompts.map((p, idx) => (
          <button
            key={idx}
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
          className="p-2 bg-[#0F4C81] hover:bg-[#0B3A63] disabled:opacity-40 text-white rounded-lg transition-colors cursor-pointer"
          title="Kirim Pesan"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
