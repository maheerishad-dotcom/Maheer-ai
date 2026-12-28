import type { ArtworkItem, ChatSession, LanguageCode, VoiceName } from '../types';

const GUEST_CHATS_KEY = 'maheer_guest_chats_v1';
const GUEST_ART_KEY = 'maheer_guest_art_v1';
const PREFS_KEY = 'maheer_prefs_v1';

export interface LocalPreferences {
  language: LanguageCode;
  voice: VoiceName;
  autoSpeakVoiceMode: boolean;
}

export function loadLocalPreferences(): LocalPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) {
      return { language: 'en', voice: 'Kore', autoSpeakVoiceMode: true };
    }
    const parsed = JSON.parse(raw) as Partial<LocalPreferences>;
    return {
      language: parsed.language === 'ur' || parsed.language === 'hi' ? parsed.language : 'en',
      voice:
        parsed.voice === 'Puck' ||
        parsed.voice === 'Charon' ||
        parsed.voice === 'Fenrir' ||
        parsed.voice === 'Zephyr'
          ? parsed.voice
          : 'Kore',
      autoSpeakVoiceMode: typeof parsed.autoSpeakVoiceMode === 'boolean' ? parsed.autoSpeakVoiceMode : true,
    };
  } catch {
    return { language: 'en', voice: 'Kore', autoSpeakVoiceMode: true };
  }
}

export function saveLocalPreferences(prefs: LocalPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadGuestChats(): ChatSession[] {
  try {
    const raw = localStorage.getItem(GUEST_CHATS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGuestChats(chats: ChatSession[]): void {
  try {
    localStorage.setItem(GUEST_CHATS_KEY, JSON.stringify(chats.slice(0, 50)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadGuestArtworks(): ArtworkItem[] {
  try {
    const raw = localStorage.getItem(GUEST_ART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGuestArtworks(artworks: ArtworkItem[]): void {
  try {
    localStorage.setItem(GUEST_ART_KEY, JSON.stringify(artworks.slice(0, 24)));
  } catch {
    // Ignore storage quota errors
  }
}
