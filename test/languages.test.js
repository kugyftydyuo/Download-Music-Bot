import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { LanguageStore } from '../src/services/languages.js';
import { commands, texts } from '../src/bot/texts.js';
import { publicMessage } from '../src/core/errors.js';

test('manual choices are independent, survive concurrent saves and override the Telegram locale after restart', async (t) => {
  await mkdir('work', { recursive: true });
  const directory = await mkdtemp(path.resolve('work', 'languages-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'languages.json');
  const languages = new LanguageStore(file);
  await languages.load();
  const a = { id: 1, language_code: 'ru-RU' };
  const b = { id: 2, language_code: 'de' };
  assert.equal(languages.get(a), 'ru');
  assert.equal(languages.get(b), 'en');
  assert.equal(languages.get({ id: 3 }), 'ru');
  await Promise.all([languages.set(1, 'en'), languages.set(2, 'ru')]);
  const restored = new LanguageStore(file);
  await restored.load();
  assert.equal(restored.get(a), 'en');
  assert.equal(restored.get(b), 'ru');
  assert.equal(restored.get({ id: 3, language_code: 'en' }), 'en');
});

test('both languages cover the same UI, commands and public errors', () => {
  assert.deepEqual(Object.keys(texts.en).sort(), Object.keys(texts.ru).sort());
  assert.deepEqual(commands('ru').map(c => c.command), commands('en').map(c => c.command));
  for (const code of [
    'INVALID_URL', 'UNSUPPORTED_PLATFORM', 'UNSUBSCRIBED', 'SUBSCRIPTION_UNAVAILABLE', 'QUEUE_FULL',
    'ALREADY_QUEUED', 'COOLDOWN', 'CLOSED', 'TOO_LONG', 'TOO_LARGE', 'LIVE_UNSUPPORTED',
    'YOUTUBE_AUTH_REQUIRED', 'COOKIES_UNAVAILABLE', 'MEDIA_UNAVAILABLE', 'TIKTOK_UNAVAILABLE',
    'INSTAGRAM_COPYRIGHT_BLOCKED',
    'TIKTOK_UNSUPPORTED', 'INSTAGRAM_UNAVAILABLE', 'NO_AUDIO', 'FORMAT_UNAVAILABLE', 'DOWNLOAD_FAILED', 'PROCESS_FAILED', 'PROCESS_MISSING',
    'TIMEOUT', 'CANCELLED', 'DISK_LIMIT', 'LOW_DISK', 'TELEGRAM_BUSY',
  ]) {
    const english = publicMessage({ code }, 'en');
    assert.doesNotMatch(english, /[а-яё]/i);
    assert.notEqual(english, publicMessage({}, 'en'), code);
    assert.notEqual(publicMessage({ code }, 'ru'), publicMessage({}, 'ru'), code);
  }
  assert.doesNotMatch(publicMessage(new Error('secret'), 'en'), /secret|[а-яё]/i);
});
