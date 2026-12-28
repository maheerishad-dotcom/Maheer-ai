import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ArtworkItem, ChatSession, LanguageCode, UserProfile, VoiceName } from '../src/types';

export interface StoredUser extends UserProfile {
  passwordHash: string;
}

interface DatabaseSchema {
  users: StoredUser[];
  chats: ChatSession[];
  artworks: ArtworkItem[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'maheer-store.json');

function ensureStorePath(): void {
  if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid store path configuration.');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

let cachedDb: DatabaseSchema | null = null;

function readDb(): DatabaseSchema {
  if (cachedDb) return cachedDb;
  ensureStorePath();
  if (!fs.existsSync(STORE_PATH)) {
    cachedDb = { users: [], chats: [], artworks: [] };
    return cachedDb;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    cachedDb = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      chats: Array.isArray(parsed.chats) ? parsed.chats : [],
      artworks: Array.isArray(parsed.artworks) ? parsed.artworks : [],
    };
  } catch {
    cachedDb = { users: [], chats: [], artworks: [] };
  }
  return cachedDb;
}

function writeDb(db: DatabaseSchema): void {
  ensureStorePath();
  const tempPath = `${STORE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tempPath, STORE_PATH);
  cachedDb = db;
}

export function toPublicUser(user: StoredUser): UserProfile {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    preferredLanguage: user.preferredLanguage,
    preferredVoice: user.preferredVoice,
    autoSpeakVoiceMode: user.autoSpeakVoiceMode,
    createdAt: user.createdAt,
  };
}

export function findUserByEmail(email: string): StoredUser | undefined {
  const normalized = email.trim().toLowerCase();
  return readDb().users.find((u) => u.email.toLowerCase() === normalized);
}

export function findUserById(id: string): StoredUser | undefined {
  return readDb().users.find((u) => u.id === id);
}

export function createUser(input: {
  name: string;
  email: string;
  passwordHash: string;
  preferredLanguage?: LanguageCode;
}): StoredUser {
  const db = readDb();
  const user: StoredUser = {
    id: `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    passwordHash: input.passwordHash,
    preferredLanguage: input.preferredLanguage ?? 'en',
    preferredVoice: 'Kore',
    autoSpeakVoiceMode: true,
    createdAt: new Date().toISOString(),
  };
  db.users.push(user);
  writeDb(db);
  return user;
}

export function updateUserPreferences(
  userId: string,
  updates: {
    preferredLanguage?: LanguageCode;
    preferredVoice?: VoiceName;
    autoSpeakVoiceMode?: boolean;
    name?: string;
  }
): StoredUser | null {
  const db = readDb();
  const user = db.users.find((u) => u.id === userId);
  if (!user) return null;
  if (updates.preferredLanguage) user.preferredLanguage = updates.preferredLanguage;
  if (updates.preferredVoice) user.preferredVoice = updates.preferredVoice;
  if (typeof updates.autoSpeakVoiceMode === 'boolean') {
    user.autoSpeakVoiceMode = updates.autoSpeakVoiceMode;
  }
  if (updates.name && updates.name.trim().length >= 2) {
    user.name = updates.name.trim().slice(0, 80);
  }
  writeDb(db);
  return user;
}

export function listChatsForUser(userId: string): ChatSession[] {
  return readDb()
    .chats.filter((c) => c.userId === userId)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 100);
}

export function saveChatForUser(userId: string, chat: ChatSession): ChatSession {
  const db = readDb();
  const now = new Date().toISOString();
  const idx = db.chats.findIndex((c) => c.id === chat.id && c.userId === userId);
  const sanitized: ChatSession = {
    ...chat,
    userId,
    title: chat.title.slice(0, 80),
    messages: chat.messages.slice(-100),
    updatedAt: now,
    createdAt: idx >= 0 ? db.chats[idx].createdAt : chat.createdAt || now,
  };
  if (idx >= 0) {
    db.chats[idx] = sanitized;
  } else {
    db.chats.unshift(sanitized);
  }
  // Cap per user to avoid unbounded file growth
  const userChats = db.chats.filter((c) => c.userId === userId);
  if (userChats.length > 100) {
    const keepIds = new Set(userChats.slice(0, 100).map((c) => c.id));
    db.chats = db.chats.filter((c) => c.userId !== userId || keepIds.has(c.id));
  }
  writeDb(db);
  return sanitized;
}

export function deleteChatForUser(userId: string, chatId: string): boolean {
  const db = readDb();
  const before = db.chats.length;
  db.chats = db.chats.filter((c) => !(c.id === chatId && c.userId === userId));
  if (db.chats.length === before) return false;
  writeDb(db);
  return true;
}

export function clearChatsForUser(userId: string): void {
  const db = readDb();
  db.chats = db.chats.filter((c) => c.userId !== userId);
  writeDb(db);
}

export function listArtworksForUser(userId: string): ArtworkItem[] {
  return readDb()
    .artworks.filter((a) => a.userId === userId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 36);
}

export function saveArtworkForUser(userId: string, item: ArtworkItem): ArtworkItem {
  const db = readDb();
  const sanitized: ArtworkItem = { ...item, userId };
  db.artworks.unshift(sanitized);
  const userArt = db.artworks.filter((a) => a.userId === userId);
  if (userArt.length > 36) {
    const keepIds = new Set(userArt.slice(0, 36).map((a) => a.id));
    db.artworks = db.artworks.filter((a) => a.userId !== userId || keepIds.has(a.id));
  }
  writeDb(db);
  return sanitized;
}

export function deleteArtworkForUser(userId: string, artId: string): boolean {
  const db = readDb();
  const before = db.artworks.length;
  db.artworks = db.artworks.filter((a) => !(a.id === artId && a.userId === userId));
  if (db.artworks.length === before) return false;
  writeDb(db);
  return true;
}
