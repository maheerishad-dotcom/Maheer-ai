import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  History,
  Image as ImageIcon,
  Menu,
  MessageSquare,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ArtStudioView } from './components/ArtStudioView';
import { AuthScreen } from './components/AuthScreen';
import { ChatView } from './components/ChatView';
import { CreateStudioView } from './components/CreateStudioView';
import { HistoryView } from './components/HistoryView';
import { MaheerLogo } from './components/MaheerLogo';
import { SettingsModal } from './components/SettingsModal';
import { VoiceChatOverlay } from './components/VoiceChatOverlay';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { useSpeechInput, useTextToSpeech } from './hooks/useSpeech';
import type {
  AppView,
  ArtworkItem,
  ChatMessage,
  ChatSession,
  LanguageCode,
  TaskMode,
  UserProfile,
  VoiceName,
} from './types';
import {
  clearAllChats,
  fetchArtworks,
  fetchChats,
  fetchCurrentUser,
  logoutUser,
  persistChat,
  removeArtwork,
  removeChat,
  savePreferences,
  streamChatReply,
} from './utils/api';
import { deriveChatTitle, groupChatsByDate } from './utils/formatting';
import { UI_COPY } from './utils/i18n';
import {
  loadGuestArtworks,
  loadGuestChats,
  loadLocalPreferences,
  saveGuestArtworks,
  saveGuestChats,
  saveLocalPreferences,
} from './utils/storage';

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${rand}`;
}

export default function App() {
  const initialPrefs = useMemo(() => loadLocalPreferences(), []);
  const shouldAutostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [guestMode, setGuestMode] = useState(shouldAutostart);
  const [showAuth, setShowAuth] = useState(false);

  const [language, setLanguage] = useState<LanguageCode>(initialPrefs.language);
  const [voice, setVoice] = useState<VoiceName>(initialPrefs.voice);
  const [autoSpeakVoiceMode, setAutoSpeakVoiceMode] = useState(initialPrefs.autoSpeakVoiceMode);

  const [view, setView] = useState<AppView>('chat');
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [artworks, setArtworks] = useState<ArtworkItem[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const tts = useTextToSpeech(voice);
  const stt = useSpeechInput();
  const isOnline = useOnlineStatus();
  const pwa = usePWAInstall();
  const copy = UI_COPY[language];

  // Hydrate auth & data on mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const currentUser = await fetchCurrentUser();
        if (!active) return;
        if (currentUser) {
          setUser(currentUser);
          setGuestMode(false);
          setLanguage(currentUser.preferredLanguage);
          setVoice(currentUser.preferredVoice);
          setAutoSpeakVoiceMode(currentUser.autoSpeakVoiceMode);
          const [serverChats, serverArt] = await Promise.all([
            fetchChats().catch(() => []),
            fetchArtworks().catch(() => []),
          ]);
          if (!active) return;
          setChats(serverChats);
          setArtworks(serverArt);
          setActiveChatId(serverChats[0]?.id ?? null);
        } else {
          setChats(loadGuestChats());
          setArtworks(loadGuestArtworks());
        }
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Persist local preferences whenever changed
  useEffect(() => {
    saveLocalPreferences({ language, voice, autoSpeakVoiceMode });
  }, [language, voice, autoSpeakVoiceMode]);

  // Persist guest chats/artworks locally when signed out
  useEffect(() => {
    if (!user && !booting) {
      saveGuestChats(chats);
    }
  }, [chats, user, booting]);

  useEffect(() => {
    if (!user && !booting) {
      saveGuestArtworks(artworks);
    }
  }, [artworks, user, booting]);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) ?? null,
    [chats, activeChatId]
  );

  const groupedSidebarChats = useMemo(() => groupChatsByDate(chats.slice(0, 20)), [chats]);

  const handleUpdatePreferences = useCallback(
    async (updates: { language?: LanguageCode; voice?: VoiceName; autoSpeakVoiceMode?: boolean }) => {
      if (updates.language) setLanguage(updates.language);
      if (updates.voice) setVoice(updates.voice);
      if (typeof updates.autoSpeakVoiceMode === 'boolean') {
        setAutoSpeakVoiceMode(updates.autoSpeakVoiceMode);
      }
      if (user) {
        try {
          const updated = await savePreferences({
            preferredLanguage: updates.language,
            preferredVoice: updates.voice,
            autoSpeakVoiceMode: updates.autoSpeakVoiceMode,
          });
          setUser(updated);
        } catch {
          // Keep local preference updated
        }
      }
    },
    [user]
  );

  const handleAuthenticated = useCallback(async (loggedInUser: UserProfile) => {
    setUser(loggedInUser);
    setGuestMode(false);
    setShowAuth(false);
    setLanguage(loggedInUser.preferredLanguage);
    setVoice(loggedInUser.preferredVoice);
    setAutoSpeakVoiceMode(loggedInUser.autoSpeakVoiceMode);
    const [serverChats, serverArt] = await Promise.all([
      fetchChats().catch(() => []),
      fetchArtworks().catch(() => []),
    ]);
    setChats(serverChats);
    setArtworks(serverArt);
    setActiveChatId(serverChats[0]?.id ?? null);
    setView('chat');
  }, []);

  const handleLogout = useCallback(async () => {
    await logoutUser();
    setUser(null);
    setSettingsOpen(false);
    setChats(loadGuestChats());
    setArtworks(loadGuestArtworks());
    setActiveChatId(null);
    setGuestMode(false);
    setShowAuth(true);
  }, []);

  const handleNewChat = useCallback(() => {
    abortRef.current?.abort();
    tts.stop();
    setIsStreaming(false);
    setActiveChatId(null);
    setView('chat');
    setDrawerOpen(false);
  }, [tts]);

  const handleDeleteChat = useCallback(
    async (chatId: string) => {
      setChats((prev) => prev.filter((c) => c.id !== chatId));
      if (activeChatId === chatId) setActiveChatId(null);
      if (user) {
        removeChat(chatId).catch(() => {});
      }
    },
    [activeChatId, user]
  );

  const handleClearAllChats = useCallback(async () => {
    setChats([]);
    setActiveChatId(null);
    if (user) {
      clearAllChats().catch(() => {});
    }
  }, [user]);

  const upsertAndSaveChat = useCallback(
    (session: ChatSession, syncServer = true) => {
      setChats((prev) => {
        const exists = prev.some((c) => c.id === session.id);
        const next = exists
          ? prev.map((c) => (c.id === session.id ? session : c))
          : [session, ...prev];
        return next.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      });
      if (user && syncServer) {
        persistChat(session).catch(() => {});
      }
    },
    [user]
  );

  const handleSendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || isStreaming) return;

      tts.stop();
      const now = new Date().toISOString();
      const userMsg: ChatMessage = {
        id: makeId('msg'),
        role: 'user',
        content: text,
        language,
        mode: 'chat',
        createdAt: now,
      };
      const assistantMsgId = makeId('msg');
      const assistantPlaceholder: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        language,
        mode: 'chat',
        createdAt: now,
      };

      const targetChatId = activeChat?.id ?? makeId('chat');
      const baseMessages = activeChat ? activeChat.messages : [];
      const updatedSession: ChatSession = {
        id: targetChatId,
        userId: user?.id ?? 'guest',
        title: activeChat?.title || deriveChatTitle(text, 'chat'),
        language,
        mode: activeChat?.mode ?? 'chat',
        messages: [...baseMessages, userMsg, assistantPlaceholder],
        createdAt: activeChat?.createdAt ?? now,
        updatedAt: now,
      };

      setActiveChatId(targetChatId);
      setView('chat');
      upsertAndSaveChat(updatedSession, false);
      setIsStreaming(true);

      const historyForApi = [...baseMessages, userMsg]
        .filter((m) => !m.error && m.content.trim())
        .slice(-12)
        .map((m) => ({ role: m.role, content: m.content }));

      abortRef.current = new AbortController();
      let accumulated = '';

      try {
        await streamChatReply({
          messages: historyForApi,
          language,
          mode: 'chat',
          signal: abortRef.current.signal,
          onDelta: (chunk) => {
            accumulated += chunk;
            setChats((prev) =>
              prev.map((c) =>
                c.id === targetChatId
                  ? {
                      ...c,
                      updatedAt: new Date().toISOString(),
                      messages: c.messages.map((m) =>
                        m.id === assistantMsgId ? { ...m, content: accumulated } : m
                      ),
                    }
                  : c
              )
            );
          },
        });

        const finalSession: ChatSession = {
          ...updatedSession,
          updatedAt: new Date().toISOString(),
          messages: [...baseMessages, userMsg, { ...assistantPlaceholder, content: accumulated }],
        };
        upsertAndSaveChat(finalSession, true);
      } catch (err) {
        const isAbort = (err as Error).name === 'AbortError';
        const errorText = isAbort
          ? accumulated || 'Generation stopped.'
          : err instanceof Error
            ? err.message
            : 'Unable to reach AI service. Please try again.';
        const finalSession: ChatSession = {
          ...updatedSession,
          updatedAt: new Date().toISOString(),
          messages: [
            ...baseMessages,
            userMsg,
            { ...assistantPlaceholder, content: errorText, error: !isAbort },
          ],
        };
        upsertAndSaveChat(finalSession, !isAbort || Boolean(accumulated));
      } finally {
        setIsStreaming(false);
        abortRef.current = null;
      }
    },
    [activeChat, isStreaming, language, tts, upsertAndSaveChat, user]
  );

  const handleSaveStudioToHistory = useCallback(
    (params: {
      title: string;
      mode: Exclude<TaskMode, 'chat'>;
      language: LanguageCode;
      prompt: string;
      content: string;
      openAfter: boolean;
    }) => {
      const now = new Date().toISOString();
      const chat: ChatSession = {
        id: makeId('chat'),
        userId: user?.id ?? 'guest',
        title: deriveChatTitle(params.title, params.mode),
        language: params.language,
        mode: params.mode,
        messages: [
          {
            id: makeId('msg'),
            role: 'user',
            content: params.prompt,
            language: params.language,
            mode: params.mode,
            createdAt: now,
          },
          {
            id: makeId('msg'),
            role: 'assistant',
            content: params.content,
            language: params.language,
            mode: params.mode,
            createdAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      upsertAndSaveChat(chat, true);
      if (params.openAfter) {
        setActiveChatId(chat.id);
        setView('chat');
      }
    },
    [upsertAndSaveChat, user]
  );

  const handleVoiceExchangeComplete = useCallback(
    (userText: string, assistantText: string, exchangeLang: LanguageCode) => {
      const now = new Date().toISOString();
      const targetId = activeChat?.id ?? makeId('chat');
      const baseMessages = activeChat?.messages ?? [];
      const next: ChatSession = {
        id: targetId,
        userId: user?.id ?? 'guest',
        title: activeChat?.title || deriveChatTitle(userText, 'chat'),
        language: exchangeLang,
        mode: 'chat',
        messages: [
          ...baseMessages,
          { id: makeId('msg'), role: 'user', content: userText, language: exchangeLang, mode: 'chat', createdAt: now },
          { id: makeId('msg'), role: 'assistant', content: assistantText, language: exchangeLang, mode: 'chat', createdAt: now },
        ],
        createdAt: activeChat?.createdAt ?? now,
        updatedAt: now,
      };
      setActiveChatId(targetId);
      upsertAndSaveChat(next, true);
    },
    [activeChat, upsertAndSaveChat, user]
  );

  const handleToggleSpeak = useCallback(
    (msg: ChatMessage) => {
      tts.speak(msg.id, msg.content, msg.language, voice);
    },
    [tts, voice]
  );

  const handleDeleteArtwork = useCallback(
    (id: string) => {
      setArtworks((prev) => prev.filter((a) => a.id !== id));
      if (user) {
        removeArtwork(id).catch(() => {});
      }
    },
    [user]
  );

  if (booting) {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center bg-[#08070d]">
        <MaheerLogo size="lg" glow breathe />
        <p className="mt-4 font-display text-sm font-medium tracking-wider text-violet-200/80">
          MAHEER AI
        </p>
      </div>
    );
  }

  if ((!user && !guestMode) || showAuth) {
    return (
      <AuthScreen
        language={language}
        onChangeLanguage={(lang) => handleUpdatePreferences({ language: lang })}
        onAuthenticated={handleAuthenticated}
        onContinueGuest={() => {
          setGuestMode(true);
          setShowAuth(false);
          setView('chat');
        }}
      />
    );
  }

  const sidebarNavContent = (
    <div className="flex h-full flex-col bg-[#0c0915]">
      <div className="flex items-center justify-between gap-2 px-4 pb-3 pt-4">
        <div className="flex items-center gap-2.5">
          <MaheerLogo size="xs" glow />
          <span className="font-display text-base font-semibold tracking-wide text-white whitespace-nowrap">
            MAHEER AI
          </span>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close navigation menu"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[#9b91b8] hover:bg-[#1a142d] hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-3 pb-3">
        <button
          type="button"
          onClick={handleNewChat}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-4 text-sm font-semibold text-white transition hover:from-violet-500 hover:to-purple-500"
        >
          <Plus className="h-4 w-4" />
          <span className="whitespace-nowrap">{copy.newChat}</span>
        </button>
      </div>

      <nav aria-label="Workspace navigation" className="space-y-0.5 px-3 pb-3">
        {[
          { id: 'chat' as const, label: copy.chatTab, icon: MessageSquare },
          { id: 'create' as const, label: copy.createTab, icon: Sparkles },
          { id: 'image' as const, label: copy.imageTab, icon: ImageIcon },
          { id: 'history' as const, label: copy.historyTab, icon: History },
        ].map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setView(item.id);
                setDrawerOpen(false);
              }}
              className={`flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition ${
                active
                  ? 'bg-violet-600/20 text-white'
                  : 'text-[#9e94ba] hover:bg-[#161126] hover:text-white'
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? 'text-violet-300' : ''}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Recent history */}
      <div className="flex-1 overflow-y-auto border-t border-[#1c1630] px-3 py-3">
        {groupedSidebarChats.length === 0 ? (
          <p className="px-2 py-4 text-xs text-[#6f658c]">{copy.noHistory}</p>
        ) : (
          <div className="space-y-4">
            {groupedSidebarChats.map((group) => (
              <div key={group.label} className="space-y-0.5">
                <p className="px-2 pb-1 text-[11px] font-medium text-[#6f658c]">{group.label}</p>
                {group.chats.map((chat) => {
                  const isActive = view === 'chat' && activeChatId === chat.id;
                  return (
                    <div
                      key={chat.id}
                      className={`group flex items-center gap-1 rounded-xl px-2 transition ${
                        isActive ? 'bg-[#1a142d] text-white' : 'text-[#b5abc9] hover:bg-[#141022] hover:text-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveChatId(chat.id);
                          setView('chat');
                          setDrawerOpen(false);
                        }}
                        className="min-h-[38px] min-w-0 flex-1 truncate text-left text-[13px]"
                      >
                        {chat.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteChat(chat.id)}
                        aria-label={`Delete ${chat.title}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#70668f] opacity-0 transition hover:text-rose-300 group-hover:opacity-100 focus-visible:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer account & install */}
      <div className="space-y-2 border-t border-[#1c1630] p-3">
        {!pwa.isInstalled && pwa.isInstallable && (
          <button
            type="button"
            onClick={() => pwa.install()}
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-violet-500/35 bg-violet-600/15 px-3 text-xs font-medium text-violet-200 transition hover:bg-violet-600/25"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Install Android App</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setSettingsOpen(true);
            setDrawerOpen(false);
          }}
          className="flex min-h-[46px] w-full items-center justify-between gap-2 rounded-xl px-2.5 text-left transition hover:bg-[#161126]"
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-white">
              {user ? user.name : 'Guest User'}
            </p>
            <p className="truncate text-xs text-[#82789e]">
              {user ? user.email : 'Sign in to sync'}
            </p>
          </div>
          <Settings className="h-4 w-4 shrink-0 text-[#968cb2]" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#08070d] text-[#f3f0fa]">
      {/* Desktop sidebar */}
      <aside className="hidden w-[272px] shrink-0 border-r border-[#1c1630] lg:block">
        {sidebarNavContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/70 backdrop-blur-sm lg:hidden"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="h-full w-[280px] max-w-[85vw] border-r border-[#241d3a] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarNavContent}
          </aside>
        </div>
      )}

      {/* Main app column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Compact top bar (52px mobile, slim on desktop) */}
        <header className="pt-safe flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-[#1b162c] bg-[#0a0812]/92 px-3 backdrop-blur-md sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#c5bce0] transition hover:bg-[#171226] hover:text-white lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 lg:hidden">
              <MaheerLogo size="xs" glow />
              <span className="truncate font-display text-sm font-semibold tracking-wide text-white">
                {view === 'chat' && activeChat ? activeChat.title : 'MAHEER AI'}
              </span>
            </div>
            <span className="hidden truncate text-sm font-medium text-[#d8d0f0] lg:block">
              {view === 'chat'
                ? activeChat?.title || copy.newChat
                : view === 'create'
                  ? 'Creative Studio'
                  : view === 'image'
                    ? 'Art Studio'
                    : copy.historyTab}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {view === 'chat' && (
              <button
                type="button"
                onClick={handleNewChat}
                aria-label="Start new chat"
                className="flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-violet-200 transition hover:bg-violet-600/20 hover:text-white lg:hidden"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline whitespace-nowrap">{copy.newChat}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open settings"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[#b1a7cc] transition hover:bg-[#171226] hover:text-white lg:hidden"
            >
              <Settings className="h-4.5 w-4.5" />
            </button>
          </div>
        </header>

        {/* Active view */}
        <main className="min-h-0 flex-1 overflow-hidden">
          {view === 'chat' && (
            <ChatView
              messages={activeChat?.messages ?? []}
              language={language}
              isStreaming={isStreaming}
              speakingId={tts.speakingId}
              ttsLoadingId={tts.loadingId}
              isDictating={stt.isListening}
              isTranscribing={stt.isTranscribing}
              audioLevel={stt.audioLevel}
              elapsedSeconds={stt.elapsedSeconds}
              micError={stt.error}
              onChangeLanguage={(lang) => handleUpdatePreferences({ language: lang })}
              onSendMessage={handleSendMessage}
              onStopStreaming={() => abortRef.current?.abort()}
              onToggleSpeak={handleToggleSpeak}
              onStartDictation={(onText) =>
                stt.startListening(language, (text, isFinal) => onText(text, isFinal))
              }
              onStopDictation={stt.stopListening}
              onCancelDictation={stt.cancelListening}
              onOpenVoiceChat={() => setVoiceOpen(true)}
            />
          )}
          {view === 'create' && (
            <CreateStudioView
              language={language}
              speakingId={tts.speakingId}
              ttsLoadingId={tts.loadingId}
              onSaveToHistory={handleSaveStudioToHistory}
              onSpeakText={(id, text, lang) => tts.speak(id, text, lang, voice)}
            />
          )}
          {view === 'image' && (
            <ArtStudioView
              language={language}
              artworks={artworks}
              onArtworkCreated={(item) => setArtworks((prev) => [item, ...prev])}
              onArtworkDeleted={handleDeleteArtwork}
            />
          )}
          {view === 'history' && (
            <HistoryView
              chats={chats}
              activeChatId={activeChatId}
              language={language}
              onSelectChat={(id) => {
                setActiveChatId(id);
                setView('chat');
              }}
              onNewChat={handleNewChat}
              onDeleteChat={handleDeleteChat}
              onClearAll={handleClearAllChats}
            />
          )}
        </main>

        {/* Mobile bottom tab bar (60px height; combined with 52px header = 112px <= 15% of 844px) */}
        <nav
          aria-label="Primary tabs"
          className="pb-safe grid h-[60px] shrink-0 grid-cols-4 items-center border-t border-[#1b162c] bg-[#0a0812]/95 backdrop-blur-md lg:hidden"
        >
          {[
            { id: 'chat' as const, label: copy.chatTab, icon: MessageSquare },
            { id: 'create' as const, label: copy.createTab, icon: Sparkles },
            { id: 'image' as const, label: 'Art', icon: ImageIcon },
            { id: 'history' as const, label: copy.historyTab, icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setView(tab.id)}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
                  active ? 'text-violet-300' : 'text-[#847aa0] hover:text-white'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Voice Chat Overlay */}
      <VoiceChatOverlay
        open={voiceOpen}
        language={language}
        voice={voice}
        autoSpeak={autoSpeakVoiceMode}
        onChangeLanguage={(lang) => handleUpdatePreferences({ language: lang })}
        onClose={() => setVoiceOpen(false)}
        onExchangeComplete={handleVoiceExchangeComplete}
      />

      {/* Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        user={user}
        language={language}
        voice={voice}
        autoSpeakVoiceMode={autoSpeakVoiceMode}
        onClose={() => setSettingsOpen(false)}
        onUpdatePreferences={handleUpdatePreferences}
        onOpenAuth={() => {
          setSettingsOpen(false);
          setShowAuth(true);
        }}
        onLogout={handleLogout}
      />

      {/* Offline indicator */}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-amber-500/40 bg-amber-950/90 px-4 py-2 text-xs font-medium text-amber-100 backdrop-blur-md lg:bottom-5"
        >
          Offline Mode — Saved history remains available.
        </div>
      )}
    </div>
  );
}
