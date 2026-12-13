import dotenv from 'dotenv';
import { Api } from 'node-telegram-bot-api';
import { commands } from '../src/bot/texts.js';
import { loadConfig } from '../src/config/index.js';
import { errorCode } from '../src/infrastructure/logger.js';

dotenv.config({ quiet: true });

try {
  const config = loadConfig();
  const api = new Api(config.token, { apiRoot: config.apiRoot, timeoutMs: config.telegramTimeoutMs, maxRetries: 0 });

  await api.setMyCommands({ commands: commands('en') });
  await api.setMyCommands({ language_code: 'ru', commands: commands('ru') });

  if (process.argv.includes('--delete-webhook')) {
    // Только по явному флагу оператора. Уже накопленные обновления сохраняем.
    await api.deleteWebhook({ drop_pending_updates: false });
    console.log('Webhook удалён.');
  }

  console.log('Меню команд Telegram настроено.');
} catch (error) {
  console.error(`Не удалось настроить Telegram. Код: ${errorCode(error)}`);
  process.exitCode = 1;
}
