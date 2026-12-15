import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openClickCounter } from '../src/services/clicks.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Bot } from 'node-telegram-bot-api';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { registerHandlers } from '../src/bot/handlers.js';
import { loadConfig } from '../src/config/index.js';
import { JobQueue } from '../src/core/job-queue.js';
import { PlatformRegistry } from '../src/platforms/registry.js';
import { YoutubeProvider } from '../src/platforms/youtube/provider.js';
import { TiktokProvider } from '../src/platforms/tiktok/provider.js';
import { InstagramProvider } from '../src/platforms/instagram/provider.js';
import { AppError } from '../src/core/errors.js';

function fixture({ clicks, languageCode, channels = [{ id: '@channel', title: 'Канал', titleEn: 'Channel', url: 'https://t.me/channel' }] } = {}) {
  const bot = new Bot('test-token');
  let updateId = 0;
  const sent = [];
  const executed = [];
  const commands = [];
  const from = { id: 1, language_code: languageCode };
  let subscribed = false;
  const telegram = {
    async sendText(chatId, text, options) { sent.push({ chatId, text, options }); },
    async answerCallback() {},
    async setChatCommands(chatId, list) { commands.push({ chatId, list }); },
  };
  const subscriptions = { async assertAccess() { if (!subscribed) throw new AppError('UNSUBSCRIBED'); } };
  const config = loadConfig({}, { requireToken: false });
  const queue = new JobQueue({ concurrency: 1, maxQueueSize: 2 });
  const handlers = registerHandlers({
    clicks, bot, telegram, config, queue, subscriptions,
    channels: { snapshot: { channels } },
    registry: new PlatformRegistry([new YoutubeProvider(config), new TiktokProvider(config), new InstagramProvider(config)]),
    jobs: { async execute(job) { executed.push(job); } },
    logger: { info() {}, warn() {}, error() {} },
  });
  const emit = async (type, payload) => {
    await bot.handleUpdate({ update_id: ++updateId, [type]: payload });
    await handlers.idle();
    await nextTurn();
  };
  return { sent, executed, handlers, queue, commands, subscribe() { subscribed = true; },
    message: (text) => emit('message', { chat: { id: 1, type: 'private' }, from, text }),
    callback: (data) => emit('callback_query', { id: 'callback', from, message: { chat: { id: 1, type: 'private' } }, data }),
  };
}

test('Telegram locale and language keyboard work before subscription, then restart in Russian', async (t) => {
  const f = fixture({ languageCode: 'en-US' });
  t.after(async () => { await f.handlers.close(); await f.queue.close(); });
  await f.message('/start');
  assert.match(f.sent[0].text, /Welcome/);
  const reply = f.sent[0].options.reply_markup;
  assert.equal(reply.is_persistent, true);
  assert.equal(reply.keyboard[0][0].text, 'Язык / Language');
  assert.deepEqual(f.sent[1].options.reply_markup.inline_keyboard.flat().map(b => b.text), ['Channel', 'Check']);
  await f.callback('subscription:check');
  assert.match(f.sent.at(-1).text, /Join all the channels/);
  await f.message(reply.keyboard[0][0].text);
  assert.match(f.sent.at(-1).text, /Выбери язык:[\s\S]*Choose Language:/);
  const buttons = f.sent.at(-1).options.reply_markup.inline_keyboard;
  assert.deepEqual(buttons, [[{ text: 'Русский', callback_data: 'language:ru' }, { text: 'English', callback_data: 'language:en' }]]);
  await f.callback(buttons[0][0].callback_data);
  assert.match(f.sent.at(-2).text, /Добро пожаловать/);
  assert.equal(f.sent.at(-1).options.reply_markup.inline_keyboard.at(-1)[0].text, 'Проверить');
  assert.match(f.commands.at(-1).list[0].description, /Начать/);
  await f.message('/help');
  assert.match(f.sent.at(-1).text, /Выбрать язык/);
});

test('switching to English resets the mode and localizes subsequent downloads without channels', async (t) => {
  const f = fixture({ languageCode: 'ru-RU', channels: [] });
  t.after(async () => { await f.handlers.close(); await f.queue.close(); });
  f.subscribe();
  await f.callback('mode:video');
  await f.message('/language');
  await f.callback('language:en');
  assert.match(f.sent.at(-2).text, /Welcome/);
  assert.match(f.sent.at(-1).text, /Choose a format/);
  assert.deepEqual(f.sent.at(-1).options.reply_markup.inline_keyboard[0].map(b => b.text), ['MP4 video / Photo', 'MP3 audio']);
  await f.message('https://vm.tiktok.com/ABC123/');
  assert.equal(f.executed.length, 0);
  await f.callback('mode:audio');
  assert.match(f.sent.at(-1).text, /Send one link/);
  await f.message('https://vm.tiktok.com/ABC123/');
  assert.equal(f.executed[0].getLanguage(), 'en');
  assert.match(f.sent.at(-1).text, /Download accepted/);
  await f.callback('download_again');
  assert.match(f.sent.at(-1).text, /Choose a format/);
  await f.callback('language:ru');
  assert.equal(f.executed[0].getLanguage(), 'ru');
});

test('start -> denied -> subscribe -> select audio -> enqueue link', async () => {
  const f = fixture();
  await f.message('/start');
  assert(f.sent.at(-1).options.reply_markup.inline_keyboard.some((row) => row[0].callback_data === 'subscription:check'));
  await f.callback('mode:audio');
  assert.match(f.sent.at(-1).text, /Сначала подпишись/);
  assert.equal(f.executed.length, 0);
  f.subscribe();
  await f.callback('subscription:check');
  assert.equal(f.sent.at(-1).options.reply_markup.inline_keyboard[0][0].callback_data, 'mode:video');
  await f.callback('mode:audio');
  await f.message('https://youtu.be/BaW_jenozKc');
  assert.equal(f.executed.length, 1);
  assert.equal(f.executed[0].kind, 'audio');
  await f.handlers.close();
  await f.queue.close();
});

test('a URL before format selection shows a menu, an unauthorised owner command fails', async () => {
  const f = fixture();
  f.subscribe();
  await f.message('https://youtu.be/BaW_jenozKc');
  assert.equal(f.executed.length, 0);
  assert.match(f.sent.at(-1).text, /Выбери формат/);
  assert.match(f.sent.at(-1).text, /В MP3 попадёт всё, что слышно в ролике/);
  await f.message('/reload_channels');
  assert.match(f.sent.at(-1).text, /только владельцу/);
  await f.handlers.close();
  await f.queue.close();
});

test('photo/video button sends Instagram posts through the same queue and subscription gate', async (t) => {
  const f = fixture();
  t.after(async () => { await f.handlers.close(); await f.queue.close(); });
  await f.callback('mode:video');
  assert.match(f.sent.at(-1).text, /Сначала подпишись/);
  f.subscribe();
  await f.callback('subscription:check');
  const button = f.sent.at(-1).options.reply_markup.inline_keyboard[0][0];
  assert.equal(button.text, 'Видео MP4 / Фото');
  await f.callback(button.callback_data);
  assert.match(f.sent.at(-1).text, /Instagram/);
  await f.message('https://www.instagram.com/p/ABC123/?igsh=xyz');
  assert.equal(f.executed[0].platform.id, 'instagram');
  assert.equal(f.executed[0].kind, 'video');
});

test('TikTok link uses the same subscription gate and selected mode', async () => {
  const f = fixture();
  f.subscribe();
  await f.callback('mode:video');
  await f.message('https://vm.tiktok.com/ABC123/');
  assert.equal(f.executed.length, 1);
  assert.equal(f.executed[0].platform.id, 'tiktok');
  assert.equal(f.executed[0].kind, 'video');
  await f.handlers.close();
  await f.queue.close();
});

test('mode clicks persist independently across restarts', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bot-clicks-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'clicks.json');
  const clicks = await openClickCounter(file, console);
  const read = async () => JSON.parse(await readFile(file, 'utf8'));
  assert.deepEqual(await read(), { mp4: 0, mp3: 0 });
  const f = fixture({ clicks });
  f.subscribe();
  await f.callback('mode:video');
  await f.callback('mode:video');
  await f.callback('download_again');
  await f.callback('mode:audio');
  await f.handlers.close();
  assert.deepEqual(await read(), { mp4: 2, mp3: 1 });
  const restored = await openClickCounter(file, console);
  restored.increment('mp3');
  await restored.idle();
  assert.deepEqual(await read(), { mp4: 2, mp3: 2 });
});
