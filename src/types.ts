export type LanguageCode = 'en' | 'ur' | 'hi';

export type TaskMode = 'chat' | 'story' | 'essay' | 'code';

export type VoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export type AppView = 'chat' | 'create' | 'image' | 'history';

export type AspectRatio = '1:1' | '16:9' | '9:16' | '4:3';

export type ArtStyle = 'geometric' | 'minimal' | 'atmospheric' | 'editorial' | 'architectural' | 'botanical';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  preferredLanguage: LanguageCode;
  preferredVoice: VoiceName;
  autoSpeakVoiceMode: boolean;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  language: LanguageCode;
  mode: TaskMode;
  createdAt: string;
  error?: boolean;
}

export interface ChatSession {
  id: string;
  userId: string;
  title: string;
  language: LanguageCode;
  mode: TaskMode;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface ArtworkItem {
  id: string;
  userId: string;
  prompt: string;
  title: string;
  artDirection: string;
  style: ArtStyle;
  aspectRatio: AspectRatio;
  svg: string;
  palette: string[];
  createdAt: string;
}

export interface StudioRequest {
  type: 'story' | 'essay' | 'code';
  topic: string;
  language: LanguageCode;
  tone: string;
  length: 'short' | 'medium' | 'detailed';
  programmingLanguage?: string;
}
