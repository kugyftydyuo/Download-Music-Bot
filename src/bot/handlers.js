import { AppError, publicMessage } from '../core/errors.js';
import { TtlStore } from '../core/ttl-store.js';
import { errorCode } from '../infrastructure/logger.js';
import { LanguageStore } from '../services/languages.js';
import { subscriptionKeyboard, modeKeyboard, replyKeyboard, languageKeyboard } from './keyboards.js';
import { commands, texts, languageButton, languagePrompt } from './texts.js';
import { UpdateGuard } from './update-guard.js';

export function registerHandlers({ bot, telegram, config, channels, subscriptions, queue, registry, jobs, logger,
  clicks, languages = new LanguageStore() }) {
  const sessions = new TtlStore({ ttlMs: config.sessionTtlMs });
  const cooldowns = new TtlStore({ ttlMs: config.userCooldownMs });
  const guard = new UpdateGuard();

  const send = (chatId, text, markup) => telegram.sendText(chatId, text, {
    parse_mode: 'HTML', ...(markup ? { reply_markup: markup } : {}),
  });
  const keyboard = lang => subscriptionKeyboard(channels.snapshot.channels, lang);
  const menu = (chatId, lang) => send(chatId, texts[lang].menu, modeKeyboard(lang));

  async function start(chatId, user) {
    sessions.delete(user.id);
    const lang = languages.get(user);
    const t = texts[lang];
    void telegram.setChatCommands(chatId, commands(lang))
      .catch(error => logger.warn('chat_commands_failed', { code: errorCode(error) }));
    // Telegram принимает только одну клавиатуру на сообщение.
    await send(chatId, t.welcome, replyKeyboard);
    if (channels.snapshot.channels.length) return send(chatId, t.subscribe, keyboard(lang));
    return menu(chatId, lang);
  }

  const report = (chatId, user, error) => {
    const lang = languages.get(user);
    return send(chatId, publicMessage(error, lang), error?.code === 'UNSUBSCRIBED' ? keyboard(lang) : undefined);
  };

  const dispatch = (user, chatId, task) => guard.run(user.id, task, async (error) => {
    logger.warn('update_failed', { code: errorCode(error) });
    try { await report(chatId, user, error); }
    catch (sendError) { logger.warn('error_reply_failed', { code: errorCode(sendError) }); }
  });

  async function handleMessage(message) {
    const chatId = message.chat.id;
    const user = message.from;
    const userId = user.id;
    const lang = languages.get(user);
    const t = texts[lang];
    const text = message.text?.trim() ?? '';
    const command = text.split(/\s/, 1)[0].split('@')[0].toLowerCase();

    if (command === '/start') return start(chatId, user);
    if (text === languageButton || command === '/language') return send(chatId, languagePrompt, languageKeyboard);
    if (command === '/help') return send(chatId, t.help(config), replyKeyboard);
    if (command === '/id') return send(chatId, t.id(userId));
    if (command === '/cancel') return send(chatId, queue.cancel(userId) ? t.cancelled : t.noTask);
    if (command === '/status') return send(chatId, t.status(queue.stats, queue.has(userId)));

    if (command === '/reload_channels') {
      if (!config.adminIds.has(String(userId))) return send(chatId, t.owner);
      try {
        const snapshot = await channels.reload();
        return send(chatId, t.reloaded(snapshot.channels.length));
      } catch (error) {
        logger.warn('channels_reload_failed', { code: errorCode(error) });
        return send(chatId, t.reloadFailed);
      }
    }

    if (text.startsWith('/')) return send(chatId, t.unknown);

    const kind = sessions.get(userId);
    if (!kind) {
      await subscriptions.assertAccess(userId);
      return menu(chatId, lang);
    }

    if (queue.has(userId)) throw new AppError('ALREADY_QUEUED');
    if (cooldowns.get(userId)) throw new AppError('COOLDOWN');

    const resolved = registry.resolve(text);
    await subscriptions.assertAccess(userId, { fresh: true });

    let acknowledgment;
    const ticket = queue.enqueue(userId, async (signal) => {
      try {
        await acknowledgment;
        await jobs.execute({ userId, chatId, kind, ...resolved, getLanguage: () => languages.get(user) }, signal);
      } catch (error) {
        logger.warn('job_failed', { code: errorCode(error), platform: resolved.platform.id, kind });
        if (!signal.aborted) {
          try { await report(chatId, user, error); }
          catch (sendError) { logger.warn('job_error_reply_failed', { code: errorCode(sendError) }); }
        }
        throw error;
      }
    });

    cooldowns.set(userId, true);
    acknowledgment = send(chatId, t.accepted(ticket.position - 1));
    await acknowledgment;
  }

  async function handleCallback(query) {
    const chatId = query.message.chat.id;
    const user = query.from;
    const lang = languages.get(user);
    const t = texts[lang];
    void telegram.answerCallback(query.id).catch(error => logger.warn('callback_answer_failed', { code: errorCode(error) }));

    if (query.data === 'language:ru' || query.data === 'language:en') {
      const selected = query.data.slice('language:'.length);
      await languages.set(user.id, selected);
      return start(chatId, user);
    }

    if (query.data === 'subscription:check') {
      await subscriptions.assertAccess(user.id, { fresh: true });
      await send(chatId, t.verified);
      return menu(chatId, lang);
    }

    if (['mode:video', 'mode:audio'].includes(query.data)) {

      await subscriptions.assertAccess(user.id);
      const kind = query.data.slice(5);
      sessions.set(user.id, kind);
      return send(chatId, t.selected(kind));
    }

    if (query.data === 'download_again') {
      await subscriptions.assertAccess(user.id);
      return menu(chatId, lang);
    }

    return send(chatId, t.expired);
  }

  bot.on('message', ({ message }) => {
    if (message.chat?.type !== 'private' || !message.from || message.from.is_bot) return;
    dispatch(message.from, message.chat.id, () => handleMessage(message));
  });

  bot.on('callback_query', ({ callbackQuery: query }) => {
    if (query.message?.chat?.type !== 'private' || !query.from || query.from.is_bot) return;
    if (query.data === 'mode:video') clicks?.increment('mp4');
    if (query.data === 'mode:audio') clicks?.increment('mp3');
    dispatch(query.from, query.message.chat.id, () => handleCallback(query));
  });

  return {
    idle: () => guard.idle(),
    async close() {
      await guard.close();
      await clicks?.idle();
    },
  };
}
