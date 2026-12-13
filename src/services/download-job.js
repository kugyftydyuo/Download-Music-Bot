import { AppError, throwIfAborted } from '../core/errors.js';
import { errorCode } from '../infrastructure/logger.js';
import { downloadAgainKeyboard } from '../bot/keyboards.js';
import { texts } from '../bot/texts.js';

export class DownloadJobService {
  constructor({ config, subscriptions, storage, converter, telegram, logger }) {
    Object.assign(this, { config, subscriptions, storage, converter, telegram, logger });
  }

  async execute({ userId, chatId, platform, url, kind, getLanguage = () => 'ru' }, parentSignal) {
    const deadline = new AbortController();
    const resources = new AbortController();
    const signal = AbortSignal.any([parentSignal, deadline.signal, resources.signal]);
    const timer = setTimeout(() => deadline.abort(new AppError('TIMEOUT')), this.config.jobTimeoutMs);

    let directory;
    let stopWatch;

    try {
      throwIfAborted(signal);
      // Список каналов мог измениться, пока пользователь ждал в очереди.
      await this.subscriptions.assertAccess(userId, { fresh: true });
      throwIfAborted(signal);

      directory = await this.storage.create();
      stopWatch = this.storage.watch(directory, resources);

      await this.telegram.sendText(chatId, texts[getLanguage()].processing(kind), { parse_mode: 'HTML' }, signal);
      const source = await platform.download({ url, kind, directory, signal });
      const media = await this.converter.convert(source, kind, directory, signal);
      // TikTok округляет длительность ролика до секунд. Оставляем запас на округление и кодирование.
      if (platform.id === 'tiktok' && kind === 'audio' && Math.abs(media.duration - source.duration) > 2) {
        throw new AppError('FORMAT_UNAVAILABLE');
      }

      await this.subscriptions.assertAccess(userId, { fresh: true });

      throwIfAborted(signal);

      await this.telegram.sendMedia(chatId, media, signal, downloadAgainKeyboard(getLanguage()));
      this.logger.info('job_completed', {
        platform: platform.id, kind, bytes: media.size, sourceFormat: source.format, duration: media.duration,
      });
    } catch (error) {
      throwIfAborted(signal);

      if (error.code === 'ENOSPC') throw new AppError('LOW_DISK');
      throw error;
    } finally {
      clearTimeout(timer);
      await stopWatch?.();

      if (directory) {
        try { await this.storage.remove(directory); }
        catch (error) { this.logger.error('temp_cleanup_failed', { code: errorCode(error) }); }
      }
    }
  }
}
