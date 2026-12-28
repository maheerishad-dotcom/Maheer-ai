import React, { useMemo, useState } from 'react';
import { MessageSquare, Plus, Search, Trash2 } from 'lucide-react';
import type { ChatSession, LanguageCode } from '../types';
import { formatTimeLabel, groupChatsByDate } from '../utils/formatting';
import { UI_COPY } from '../utils/i18n';

interface HistoryViewProps {
  chats: ChatSession[];
  activeChatId: string | null;
  language: LanguageCode;
  onSelectChat: (chatId: string) => void;
  onNewChat: () => void;
  onDeleteChat: (chatId: string) => void;
  onClearAll: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  chats,
  activeChatId,
  language,
  onSelectChat,
  onNewChat,
  onDeleteChat,
  onClearAll,
}) => {
  const [query, setQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const copy = UI_COPY[language];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [chats, query]);

  const groups = useMemo(() => groupChatsByDate(filtered), [filtered]);

  return (
    <div className="h-full overflow-y-auto bg-[#08070d] px-4 pb-8 pt-4 sm:px-6 lg:px-8 lg:pt-6">
      <div className="mx-auto max-w-3xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-semibold text-white">{copy.historyTab}</h1>
            <p className="mt-0.5 text-xs text-[#9187ad]">
              {chats.length} saved {chats.length === 1 ? 'conversation' : 'conversations'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {chats.length > 0 && !confirmClear && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="min-h-[40px] rounded-xl border border-[#2a2244] px-3.5 text-xs font-medium text-[#b1a7cc] transition hover:border-rose-500/40 hover:text-rose-200"
              >
                Clear All
              </button>
            )}
            {confirmClear && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="min-h-[40px] rounded-xl bg-rose-600 px-3 text-xs font-medium text-white hover:bg-rose-500"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[40px] rounded-xl border border-[#2a2244] px-3 text-xs font-medium text-[#c5bce0]"
                >
                  Cancel
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onNewChat}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white transition hover:bg-violet-500"
            >
              <Plus className="h-4 w-4" />
              <span className="whitespace-nowrap">{copy.newChat}</span>
            </button>
          </div>
        </header>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#776d92]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={copy.searchHistory}
            aria-label="Search chat history"
            className="min-h-[46px] w-full rounded-2xl border border-[#251e3c] bg-[#0f0c19] pl-10 pr-4 text-sm text-white placeholder-[#6f658c] transition focus:border-violet-500 focus:outline-none"
          />
        </div>

        {groups.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-[#221c38] bg-[#0f0c19] px-6 py-16 text-center">
            <MessageSquare className="mb-3 h-7 w-7 text-violet-400/60" />
            <p className="text-sm font-medium text-[#c7bee0]">
              {query.trim() ? 'No matching conversations found.' : copy.noHistory}
            </p>
            <button
              type="button"
              onClick={onNewChat}
              className="mt-4 min-h-[42px] rounded-xl bg-violet-600/20 px-4 text-xs font-medium text-violet-200 transition hover:bg-violet-600/35 hover:text-white"
            >
              Start a conversation
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {groups.map((group) => (
              <section key={group.label} className="space-y-2">
                <h2 className="px-1 text-xs font-medium text-[#8b81a8]">{group.label}</h2>
                <div className="divide-y divide-[#1e1831] overflow-hidden rounded-2xl border border-[#241d3a] bg-[#0f0c19]">
                  {group.chats.map((chat) => {
                    const isActive = chat.id === activeChatId;
                    const preview =
                      chat.messages.find((m) => m.role === 'assistant')?.content.slice(0, 90) ||
                      chat.messages[0]?.content.slice(0, 90) ||
                      'Empty conversation';
                    return (
                      <div
                        key={chat.id}
                        className={`flex items-center gap-3 px-4 py-3.5 transition ${
                          isActive ? 'bg-violet-600/12' : 'hover:bg-[#151126]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectChat(chat.id)}
                          className="min-w-0 flex-1 text-left focus-visible:outline-none"
                        >
                          <p className="truncate text-sm font-medium text-white">{chat.title}</p>
                          <p className="mt-0.5 truncate text-xs text-[#8f85ac]">{preview}</p>
                          <p className="mt-1 text-[11px] text-[#6d6489]">
                            {chat.mode} · {chat.messages.length} msgs · {formatTimeLabel(chat.updatedAt)}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteChat(chat.id)}
                          aria-label={`Delete conversation ${chat.title}`}
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#7d7399] transition hover:bg-rose-950/40 hover:text-rose-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
