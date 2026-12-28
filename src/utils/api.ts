import type {
  ArtworkItem,
  AspectRatio,
  ArtStyle,
  ChatSession,
  LanguageCode,
  StudioRequest,
  TaskMode,
  UserProfile,
  VoiceName,
} from '../types';

const JSON_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'MAHEER-AI',
};

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchCurrentUser(): Promise<UserProfile | null> {
  const res = await fetch('/api/auth/me', { credentials: 'include' });
  if (!res.ok) return null;
  const data = (await res.json()) as { user: UserProfile | null };
  return data.user ?? null;
}

export async function signupUser(payload: {
  name: string;
  email: string;
  password: string;
  preferredLanguage: LanguageCode;
}): Promise<UserProfile> {
  const res = await fetch('/api/auth/signup', {
    method: 'POST',
    headers: JSON_HEADERS,
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res, 'Could not create account.'));
  const data = (await res.json()) as { user: UserProfile };
  return data.user;
}

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<UserProfile> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: JSON_HEADERS,
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res, 'Could not sign in.'));
  const data = (await res.json()) as { user: UserProfile };
  return data.user;
}

export async function googleAuthUser(payload: {
  preferredLanguage?: LanguageCode;
}): Promise<UserProfile> {
  const res = await fetch('/api/auth/google', {
    method: 'POST',
    headers: JSON_HEADERS,
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res, 'Google authentication failed.'));
  const data = (await res.json()) as { user: UserProfile };
  return data.user;
}

export async function logoutUser(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    headers: JSON_HEADERS,
    credentials: 'include',
  });
}

export async function savePreferences(updates: {
  name?: string;
  preferredLanguage?: LanguageCode;
  preferredVoice?: VoiceName;
  autoSpeakVoiceMode?: boolean;
}): Promise<UserProfile> {
  const res = await fetch('/api/auth/preferences', {
    method: 'PATCH',
    headers: JSON_HEADERS,
    credentials: 'include',
    body: JSON.stringify(updates),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res, 'Could not save preferences.'));
  const data = (await res.json()) as { user: UserProfile };
  return data.user;
}

export async function fetchChats(): Promise<ChatSession[]> {
  const res = await fetch('/api/chats', { credentials: 'include' });
  if (!res.ok) throw new Error(await readErrorMessage(res, 'Could not load chat history.'));
  const data = (await res.json()) as { chats: ChatSession[] };
  return data.chats;
}

export async function persistChat(chat: ChatSession): Promise<ChatSession> {
  const res = await fetch(`/api/chats/${encodeURIComponent(chat.id)}`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    credentials: 'include',
    body: JSON.stringify(chat),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res, 'Could not save conversation.'));
  const data = (await res.json()) as { chat: ChatSession };
  return data.chat;
}

export async function removeChat(chatId: string): Promise<void> {
  const res = await fetch(`/api/chats/${encodeURIComponent(chatId)}`, {
    method: 'DELETE',
    headers: JSON_HEADERS,
    credentials: 'include',
  });
  if (!res.ok) throw new Error(await readErrorMessage(res, 'Could not delete conversation.'));
}

export async function clearAllChats(): Promise<void> {
  const res = await fetch('/api/chats', {
    method: 'DELETE',
    headers: JSON_HEADERS,
    credentials: 'include',
  });
  if (!res.ok) throw new Error(await readErrorMessage(res, 'Could not clear history.'));
}

export async function streamChatReply(params: {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  language: LanguageCode;
  mode: TaskMode;
  fastVoice?: boolean;
  signal?: AbortSignal;
  onDelta: (chunk: string) => void;
}): Promise<string> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: JSON_HEADERS,
    credentials: 'include',
    signal: params.signal,
    body: JSON.stringify({
      messages: params.messages,
      language: params.language,
      mode: params.mode,
      fastVoice: params.fastVoice,
    }),
  });

  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'AI response failed. Please try again.'));
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error('Streaming is unavailable in this browser.');
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n\n');
    buffer = lines.pop() || '';

    for (const block of lines) {
      const dataLine = block
        .split('\n')
        .find((l) => l.startsWith('data:'));
      if (!dataLine) continue;
      const rawJson = dataLine.slice(5).trim();
      if (!rawJson) continue;
      const event = JSON.parse(rawJson) as { type: string; text?: string; error?: string };
      if (event.type === 'delta' && event.text) {
        fullText += event.text;
        params.onDelta(event.text);
      } else if (event.type === 'error') {
        throw new Error(event.error || 'AI stream interrupted.');
      }
    }
  }

  return fullText;
}

export async function generateStudioContent(req: StudioRequest): Promise<{ content: string; prompt: string }> {
  const res = await fetch('/api/studio/generate', {
    method: 'POST',
    headers: JSON_HEADERS,
    credentials: 'include',
    body: JSON.stringify(req),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res, 'Generation failed.'));
  return (await res.json()) as { content: string; prompt: string };
}

export async function fetchArtworks(): Promise<ArtworkItem[]> {
  const res = await fetch('/api/art', { credentials: 'include' });
  if (!res.ok) return [];
  const data = (await res.json()) as { artworks: ArtworkItem[] };
  return data.artworks;
}

export async function generateArtwork(payload: {
  prompt: string;
  style: ArtStyle;
  aspectRatio: AspectRatio;
  language: LanguageCode;
}): Promise<ArtworkItem> {
  const res = await fetch('/api/art/generate', {
    method: 'POST',
    headers: JSON_HEADERS,
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res, 'Artwork generation failed.'));
  const data = (await res.json()) as { artwork: ArtworkItem };
  return data.artwork;
}

export async function removeArtwork(id: string): Promise<void> {
  await fetch(`/api/art/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: JSON_HEADERS,
    credentials: 'include',
  });
}

export async function requestTtsAudio(payload: {
  text: string;
  language: LanguageCode;
  voice: VoiceName;
  timeoutMs?: number;
}): Promise<{ audioBase64: string; mimeType: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), payload.timeoutMs ?? 6000);
  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: JSON_HEADERS,
      credentials: 'include',
      signal: controller.signal,
      body: JSON.stringify({
        text: payload.text,
        language: payload.language,
        voice: payload.voice,
      }),
    });
    if (!res.ok) throw new Error(await readErrorMessage(res, 'Speech generation unavailable.'));
    return (await res.json()) as { audioBase64: string; mimeType: string };
  } finally {
    clearTimeout(timeout);
  }
}

export async function transcribeAudioClip(payload: {
  audioBase64: string;
  mimeType: string;
  language: LanguageCode;
}): Promise<string> {
  const res = await fetch('/api/transcribe', {
    method: 'POST',
    headers: JSON_HEADERS,
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res, 'Audio transcription failed.'));
  const data = (await res.json()) as { text: string };
  return data.text || '';
}
