// The three request envelopes NetEase's own clients use. Behaviour follows NeteaseCloudMusicApi
// (MIT, Copyright (c) 2013-2022 Binaryify); see NOTICE.txt.
import { constants, createCipheriv, createHash, createPublicKey, publicEncrypt, randomInt } from 'node:crypto';

const IV = Buffer.from('0102030405060708');
const PRESET = Buffer.from('0CoJUm6Qyw8W8jud');
const EAPI = Buffer.from('e82ckenh8dichen8');
const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const PUBLIC_KEY = createPublicKey(`-----BEGIN PUBLIC KEY-----
MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDgtQn2JZ34ZC28NWYpAUd98iZ37BUrX/aKzmFbt7clFSs6sXqHauqKWqdtLkF2KexO40H1YTX8z2lSgBBOAxLsvaklV8k4cBFK9snQXE9/DDaFt6Rr7iVZMldczhC0JNgTz+SHXT6CBHuX3e9SdB1Ua44oncaTWz7OBGLbCiK45wIDAQAB
-----END PUBLIC KEY-----`);

function aes(mode: 'cbc' | 'ecb', text: string, key: Buffer): Buffer {
  const cipher = createCipheriv(`aes-128-${mode}`, key, mode === 'cbc' ? IV : null);
  return Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
}

/** Textbook RSA: NetEase expects the bare message with zeros on the left, not PKCS#1 padding. */
export function rsaNoPadding(message: string): string {
  const m = Buffer.from(message, 'utf8');
  return publicEncrypt({ key: PUBLIC_KEY, padding: constants.RSA_NO_PADDING }, Buffer.concat([Buffer.alloc(128 - m.length), m])).toString('hex');
}

const randomKey = () => Array.from({ length: 16 }, () => LETTERS[randomInt(62)]).join('');

/** The web player's envelope. `secret` is fixed only in tests. */
export function weapi(data: unknown, secret = randomKey()): { params: string; encSecKey: string } {
  const inner = aes('cbc', JSON.stringify(data), PRESET).toString('base64');
  return { params: aes('cbc', inner, Buffer.from(secret)).toString('base64'), encSecKey: rsaNoPadding([...secret].reverse().join('')) };
}

/** The desktop and phone clients' envelope. `path` is the /api/… form of the endpoint. */
export function eapi(path: string, data: unknown): { params: string } {
  const text = JSON.stringify(data);
  const digest = createHash('md5').update(`nobody${path}use${text}md5forencrypt`).digest('hex');
  return { params: aes('ecb', `${path}-36cd479b6b5-${text}-36cd479b6b5-${digest}`, EAPI).toString('hex').toUpperCase() };
}
