// Saved sign-ins. Cookies are kept encrypted with the system key store and never logged.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { OnlineSource } from '../../src/shared/types.ts';
import { signedIn } from './cookies.ts';

export interface Vault { available(): boolean; encrypt(text: string): Buffer; decrypt(data: Buffer): string }
export interface Profile { uid?: string; name?: string; avatar?: string; vip?: boolean }
interface Saved extends Profile { cookie: string }
interface File { version: 1; qq?: Saved; netease?: Saved }

export const SOURCES: OnlineSource[] = ['qq', 'netease'];

async function electronVault(): Promise<Vault> {
  const { safeStorage } = await import('electron');
  return {
    // On Linux without a key ring "encryption" is a fixed password, which protects nothing.
    available: () => safeStorage.isEncryptionAvailable() && !(process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text'),
    encrypt: (text) => safeStorage.encryptString(text),
    decrypt: (data) => safeStorage.decryptString(data),
  };
}

export interface AccountsOptions {
  userData: string;
  vault?: Vault;
  /** Where the cookies are when they could not be kept in the file: the sign-in window's own store. */
  fromBrowser(source: OnlineSource): Promise<string>;
}

export function createAccounts({ userData, vault: given, fromBrowser }: AccountsOptions) {
  const file = join(userData, 'music-accounts.json');
  const cookies: Partial<Record<OnlineSource, string>> = {};
  let saved: File = { version: 1 }, ready: Promise<void> | undefined, keys: Vault | undefined = given;
  const vault = async () => (keys ??= await electronVault());

  async function open(value: string | undefined, source: OnlineSource): Promise<string> {
    if (value) try { const text = (await vault()).decrypt(Buffer.from(value, 'base64')); if (signedIn[source](text)) return text; } catch { /* Locked or replaced key store. */ }
    const text = await fromBrowser(source).catch(() => '');
    return signedIn[source](text) ? text : '';
  }

  async function read() {
    try {
      const v4 = JSON.parse(await readFile(file, 'utf8')) as File;
      saved = { version: 1, qq: v4.qq, netease: v4.netease };
      for (const s of SOURCES) if (saved[s]) cookies[s] = await open(saved[s].cookie, s);
      return;
    } catch { /* First start of version 4. */ }
    // Version 3 kept one base64 string per service in music.json. That file stays as it is, so going back still works.
    let v3: Record<string, unknown>;
    try { v3 = JSON.parse(await readFile(join(userData, 'music.json'), 'utf8')) as Record<string, unknown>; } catch { return; }
    let locked = false;
    for (const s of SOURCES) {
      const value = v3[s];
      if (typeof value !== 'string' || !value) continue;
      const text = await open(value, s);
      if (text) { cookies[s] = text; saved[s] = { cookie: value }; } else locked = true;
    }
    // Try the old file again next time if the key store refused today.
    if (!locked) await write();
  }

  async function write() {
    try {
      await mkdir(dirname(file), { recursive: true });
      const temp = `${file}.tmp`;
      await writeFile(temp, JSON.stringify(saved), { mode: 0o600 });
      await rename(temp, file);
    } catch { /* The sign-in still works until the app is closed. */ }
  }
  const load = () => (ready ??= read());

  return {
    async cookie(source: OnlineSource): Promise<string> { await load(); return cookies[source] ?? ''; },
    async profile(source: OnlineSource): Promise<Profile & { known: boolean }> {
      await load();
      const s = saved[source];
      return { known: !!s, uid: s?.uid, name: s?.name, avatar: s?.avatar, vip: s?.vip };
    },
    async save(source: OnlineSource, cookie: string, profile: Profile): Promise<void> {
      await load();
      cookies[source] = cookie;
      let sealed = '';
      try { const v = await vault(); if (v.available()) sealed = v.encrypt(cookie).toString('base64'); } catch { /* Kept in memory and in the sign-in window's store. */ }
      saved = { ...saved, [source]: { ...profile, cookie: sealed } };
      await write();
    },
    async forget(source: OnlineSource): Promise<void> {
      await load();
      delete cookies[source];
      saved = { ...saved, [source]: undefined };
      await write();
    },
  };
}
export type Accounts = ReturnType<typeof createAccounts>;
