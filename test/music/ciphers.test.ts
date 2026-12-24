import test from 'node:test';
import assert from 'node:assert/strict';
import { createDecipheriv, createHash } from 'node:crypto';
import { eapi, rsaNoPadding, weapi } from '../../electron/music/netease-crypto.ts';
import { decryptQrc, qrcBody } from '../../electron/music/qrc.ts';
import { LYRIC, QRC_HEX, TRANS_HEX } from './samples.ts';

/** Published in countless write-ups of the web player: sixteen F under NetEase's public key. */
const KNOWN = '257348aecb5e556c066de214e531faadd1c55d814f9be95fd06d6bff9f4c7a41f831f6394d5a3fd2e3881736d94a02ca919d952872e7d0a50ebfa1769a7a62d512f5f1ca21aec60bc3819a9c3ffca5eca9a0dba6d6f7249b06f5965ecfff3695b54e1c28f3f624750ed39e7de08fc8493242e26dbc4484a01c76f739e135637c';
const N = BigInt('0x00e0b509f6259df8642dbc35662901477df22677ec152b5ff68ace615bb7b725152b3ab17a876aea8a5aa76d2e417629ec4ee341f56135fccf695280104e0312ecbda92557c93870114af6c9d05c4f7f0c3685b7a46bee255932575cce10b424d813cfe4875d3e82047b97ddef52741d546b8e289dc6935b3ece0462db0a22b8e7');
const textbook = (m: string) => { let r = 1n, b = BigInt(`0x${Buffer.from(m).toString('hex')}`) % N; for (let e = 65537n; e; e >>= 1n) { if (e & 1n) r = r * b % N; b = b * b % N; } return r.toString(16).padStart(256, '0'); };

test('RSA without padding gives the known ciphertext', () => {
  assert.equal(rsaNoPadding('F'.repeat(16)), KNOWN);
  for (const m of ['a', 'WcEsT3cEj5l3pc4q', '0000000000000000']) assert.equal(rsaNoPadding(m), textbook(m));
});

test('the web envelope opens again with its own secret', () => {
  const secret = 'abcdefghijklmnop', { params, encSecKey } = weapi({ s: '纸船', type: 10 }, secret), iv = Buffer.from('0102030405060708');
  const open = (b64: string, key: string) => { const d = createDecipheriv('aes-128-cbc', key, iv); return Buffer.concat([d.update(b64, 'base64'), d.final()]).toString(); };
  assert.deepEqual(JSON.parse(open(open(params, secret), '0CoJUm6Qyw8W8jud')), { s: '纸船', type: 10 });
  assert.equal(encSecKey, textbook('ponmlkjihgfedcba'));
  assert.notEqual(weapi({}).encSecKey, weapi({}).encSecKey, 'a new secret every time');
});

test('the client envelope carries path, body and digest', () => {
  const { params } = eapi('/api/song/lyric/v1', { id: 1 }), d = createDecipheriv('aes-128-ecb', 'e82ckenh8dichen8', null);
  const [path, body, digest] = Buffer.concat([d.update(params, 'hex'), d.final()]).toString().split('-36cd479b6b5-');
  assert.equal(params, params.toUpperCase());
  assert.equal(path, '/api/song/lyric/v1'); assert.equal(body, '{"id":1}');
  assert.equal(digest, createHash('md5').update(`nobody${path}use${body}md5forencrypt`).digest('hex'));
});

test('QRC decodes to the lyric inside its XML', () => {
  const xml = decryptQrc(QRC_HEX);
  assert.match(xml, /^<\?xml/); assert.match(xml, /放\(3200,250\)&amp;/);
  assert.equal(qrcBody(xml), LYRIC);
  assert.equal(qrcBody(decryptQrc(TRANS_HEX)), '[00:01.00]Fold a paper boat\n[00:03.20]//\n[00:05.20]慢慢的水');
  assert.throws(() => decryptQrc(QRC_HEX.replace(/^E61D/, '0000')));
});
