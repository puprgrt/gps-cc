'use client';

import React, { useState } from 'react';
import { List, ListOrdered, Smile } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ChatFormattingToolbarProps {
  value: string;
  onChange: (nextValue: string) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  className?: string;
}

const EMOJI_GROUPS: { label: string; items: string[] }[] = [
  {
    label: 'Salam & Apresiasi',
    items: ['🙏', '👋', '🤝', '😊', '👍', '🫡', '✨', '❤️'],
  },
  {
    label: 'Status & Informasi',
    items: ['✅', '⏳', '📌', '📋', '📝', '📍', '⚠️', '🚨', 'ℹ️', '✔️'],
  },
  {
    label: 'Layanan PUPR',
    items: ['🏛️', '🛣️', '🏗️', '🌉', '💧', '🔧', '📷', '📞', '🕐', '📄'],
  },
];

function applyListPrefix(
  current: string,
  start: number,
  end: number,
  mode: 'bullet' | 'numbered'
): { nextText: string; nextCursor: number } {
  if (start !== end) {
    const selected = current.slice(start, end);
    const lines = selected.split('\n');
    let idx = 1;
    const formatted = lines
      .map((line) => {
        const clean = line.replace(/^(\s*(?:\d+\.|[•\-*])\s+)/, '');
        if (!clean.trim()) return line;
        return mode === 'numbered' ? `${idx++}. ${clean}` : `• ${clean}`;
      })
      .join('\n');
    const nextText = `${current.slice(0, start)}${formatted}${current.slice(end)}`;
    return { nextText, nextCursor: start + formatted.length };
  }

  const beforeCursor = current.slice(0, start);
  const lineStart = beforeCursor.lastIndexOf('\n') + 1;
  const currentLineBefore = current.slice(lineStart, start);

  let prefix = mode === 'bullet' ? '• ' : '1. ';
  if (mode === 'numbered') {
    const prevLines = current.slice(0, lineStart).trimEnd().split('\n');
    const lastLine = prevLines[prevLines.length - 1] || '';
    const match = lastLine.match(/^\s*(\d+)\.\s+/);
    if (match) {
      prefix = `${Number(match[1]) + 1}. `;
    }
  }

  const needsLeadingNewline = currentLineBefore.trim().length > 0;
  const insertion = needsLeadingNewline ? `\n${prefix}` : prefix;
  const nextText = `${current.slice(0, start)}${insertion}${current.slice(end)}`;
  return { nextText, nextCursor: start + insertion.length };
}

export function ChatFormattingToolbar({
  value,
  onChange,
  textareaRef,
  className,
}: ChatFormattingToolbarProps) {
  const [showEmojis, setShowEmojis] = useState(false);

  const refocusAt = (cursorPos: number) => {
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const handleInsertList = (mode: 'bullet' | 'numbered') => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const { nextText, nextCursor } = applyListPrefix(value, start, end, mode);
    onChange(nextText);
    refocusAt(nextCursor);
  };

  const handleInsertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const nextText = `${value.slice(0, start)}${emoji}${value.slice(end)}`;
    onChange(nextText);
    setShowEmojis(false);
    refocusAt(start + emoji.length);
  };

  return (
    <div className={cn('relative flex items-center gap-1.5 flex-wrap', className)}>
      <button
        type="button"
        onClick={() => handleInsertList('numbered')}
        className="px-2 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 flex items-center gap-1 cursor-pointer transition-colors"
        title="Tambahkan daftar bernomor (1. 2. 3.)"
      >
        <ListOrdered className="w-3.5 h-3.5 text-[#0F4C81]" />
        <span>Numbering</span>
      </button>

      <button
        type="button"
        onClick={() => handleInsertList('bullet')}
        className="px-2 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 flex items-center gap-1 cursor-pointer transition-colors"
        title="Tambahkan daftar bullet (•)"
      >
        <List className="w-3.5 h-3.5 text-[#2E7D32]" />
        <span>Bullet</span>
      </button>

      <button
        type="button"
        onClick={() => setShowEmojis((prev) => !prev)}
        className={cn(
          'px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors',
          showEmojis
            ? 'bg-[#0F4C81]/10 border-[#0F4C81]/30 text-[#0F4C81]'
            : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
        )}
        title="Sisipkan Emoji"
      >
        <Smile className="w-3.5 h-3.5 text-amber-600" />
        <span>Emoji</span>
      </button>

      {showEmojis && (
        <div className="absolute bottom-full left-0 mb-2 w-72 sm:w-80 bg-white border border-slate-200 rounded-xl shadow-lg p-3 z-50 space-y-2.5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
            <span className="text-[11px] font-bold text-slate-800">Pilih Emoji</span>
            <button
              type="button"
              onClick={() => setShowEmojis(false)}
              className="text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Tutup
            </button>
          </div>
          {EMOJI_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1">
              <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                {group.label}
              </div>
              <div className="flex flex-wrap gap-1">
                {group.items.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleInsertEmoji(emoji)}
                    className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-base cursor-pointer transition-colors"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
