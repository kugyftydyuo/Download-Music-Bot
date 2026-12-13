/** Публичные коды ошибок отделены от технических сообщений внешних программ. */
import {emojis} from "../../config/emojis.js";

export class AppError extends Error {
  constructor(code, message = code, options) {
    super(message, options);
    this.name = `AppError`;
    this.code = code;
  }
}

const ru = {
  INVALID_URL:`<tg-emoji emoji-id=${emojis.link}>👍</tg-emoji> Отправь одну HTTPS-ссылку на ролик <tg-emoji emoji-id=${emojis.TikTok}>👍</tg-emoji> TikTok.`,
  UNSUPPORTED_PLATFORM: `<tg-emoji emoji-id=${emojis.no_light}>👍</tg-emoji>Пока поддерживается только <tg-emoji emoji-id=${emojis.TikTok}>👍</tg-emoji> TikTok.`,
  UNSUBSCRIBED: `<tg-emoji emoji-id=${emojis.cross}>👍</tg-emoji> Сначала подпишись на все каналы и нажми <tg-emoji emoji-id=${emojis.check}>👍</tg-emoji> Проверить.`,
  SUBSCRIPTION_UNAVAILABLE: `<tg-emoji emoji-id=${emojis.stop}>👍</tg-emoji> Сейчас не удалось проверить подписку. Попробуй чуть позже.`,
  QUEUE_FULL: `<tg-emoji emoji-id=${emojis.no_man}>👍</tg-emoji> Очередь заполнена. Попробуй через несколько минут.`,
  ALREADY_QUEUED: `<tg-emoji emoji-id=${emojis.bag}>👍</tg-emoji> У тебя уже есть задача. Дождись результата или используй /cancel.`,
  COOLDOWN: `<tg-emoji emoji-id=${emojis.wifi}>👍</tg-emoji> Слишком частые загрузки. Подожди немного и отправь ссылку снова.`,
  CLOSED: `<tg-emoji emoji-id=${emojis.loading2}>👍</tg-emoji> Бот перезапускается. Повтори запрос через минуту.`,
  TOO_LONG: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> Ролик длиннее разрешённого лимита. Выбери более короткий.`,
  TOO_LARGE: `<tg-emoji emoji-id=${emojis.download_lock}>👍</tg-emoji> Файл превышает лимит отправки. Попробуй более короткий ролик или аудио.`,
  LIVE_UNSUPPORTED: `<tg-emoji emoji-id=${emojis.live}>👍</tg-emoji> Прямые эфиры и запланированные трансляции не поддерживаются.`,
  YOUTUBE_AUTH_REQUIRED: `<tg-emoji emoji-id=${emojis.stop}>👍</tg-emoji> YouTube требует подтверждения доступа на сервере. Попробуй позже.`,
  COOKIES_UNAVAILABLE: `<tg-emoji emoji-id=${emojis.error}>👍</tg-emoji> Не удалось загрузить настройки авторизации YouTube.`,
  MEDIA_UNAVAILABLE: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> Видео недоступно: оно может быть удалено, приватным или иметь ограничения.`,
  TIKTOK_UNAVAILABLE: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> TikTok временно не даёт доступ к ролику с сервера. Попробуй позже.`,
  TIKTOK_UNSUPPORTED: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> Поддерживаются обычные видеоролики TikTok. Фотоальбомы, профили и трансляции не поддерживаются.`,
  FORMAT_UNAVAILABLE: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> Нет подходящего формата MP4/H.264 с аудио. Попробуй другой ролик или аудио.`,
  DOWNLOAD_FAILED: `<tg-emoji emoji-id=${emojis.warning}>👍</tg-emoji> Платформа не отдала медиа. Попробуй позже.`,
  PROCESS_FAILED: `<tg-emoji emoji-id=${emojis.error}>👍</tg-emoji> Не удалось обработать медиа. Попробуй другой ролик.`,
  PROCESS_MISSING: `<tg-emoji emoji-id=${emojis.no_light}>👍</tg-emoji> На сервере не настроен загрузчик или FFmpeg.`,
  TIMEOUT: `<tg-emoji emoji-id=${emojis.cross}>👍</tg-emoji> Превышено время обработки. Попробуй более короткий ролик.`,
  CANCELLED: `<tg-emoji emoji-id=${emojis.stop}>👍</tg-emoji> Задача отменена.`,
  DISK_LIMIT: `<tg-emoji emoji-id=${emojis.warning}>👍</tg-emoji> Для этой задачи требуется слишком много места. Попробуй более короткий ролик.`,
  LOW_DISK: `<tg-emoji emoji-id=${emojis.download_lock}>👍</tg-emoji> На сервере временно недостаточно свободного места. Попробуй позже.`,
  TELEGRAM_BUSY: `<tg-emoji emoji-id=${emojis.wifi}>👍</tg-emoji> Telegram временно перегружен. Попробуйте позже.`,
};

const en = {
  INVALID_URL: `<tg-emoji emoji-id=${emojis.link}>👍</tg-emoji> Send one HTTPS link to a <tg-emoji emoji-id=${emojis.TikTok}>👍</tg-emoji> TikTok video.`,
  UNSUPPORTED_PLATFORM: `<tg-emoji emoji-id=${emojis.no_light}>👍</tg-emoji> Only <tg-emoji emoji-id=${emojis.TikTok}>👍</tg-emoji> TikTok is supported right now.`,
  UNSUBSCRIBED: `<tg-emoji emoji-id=${emojis.cross}>👍</tg-emoji> Join all the channels first, then tap <tg-emoji emoji-id=${emojis.check}>👍</tg-emoji> Check.`,
  SUBSCRIPTION_UNAVAILABLE: `<tg-emoji emoji-id=${emojis.stop}>👍</tg-emoji> I couldn't verify your subscription. Try again later.`,
  QUEUE_FULL: `<tg-emoji emoji-id=${emojis.no_man}>👍</tg-emoji> The queue is full. Try again in a few minutes.`,
  ALREADY_QUEUED: `<tg-emoji emoji-id=${emojis.bag}>👍</tg-emoji> You already have a download in progress. Wait for it to finish or use /cancel.`,
  COOLDOWN: `<tg-emoji emoji-id=${emojis.wifi}>👍</tg-emoji> Too many downloads. Wait a moment and send the link again.`,
  CLOSED: `<tg-emoji emoji-id=${emojis.loading2}>👍</tg-emoji> The bot is restarting. Try again in a minute.`,
  TOO_LONG: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> This video exceeds the length limit. Choose a shorter one.`,
  TOO_LARGE: `<tg-emoji emoji-id=${emojis.download_lock}>👍</tg-emoji> This file exceeds the upload limit. Try a shorter video or choose audio.`,
  LIVE_UNSUPPORTED: `<tg-emoji emoji-id=${emojis.live}>👍</tg-emoji> Live and scheduled streams are not supported.`,
  YOUTUBE_AUTH_REQUIRED: `<tg-emoji emoji-id=${emojis.stop}>👍</tg-emoji> YouTube requires verification on the server. Try again later.`,
  COOKIES_UNAVAILABLE: `<tg-emoji emoji-id=${emojis.error}>👍</tg-emoji> Could not load the YouTube sign-in settings.`,
  MEDIA_UNAVAILABLE: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> This video is unavailable. It may be private, restricted or deleted.`,
  TIKTOK_UNAVAILABLE: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> TikTok is temporarily blocking access to this video. Try again later.`,
  TIKTOK_UNSUPPORTED: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> Send a regular TikTok video. Photo albums, profiles and live streams are not supported.`,
  FORMAT_UNAVAILABLE: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> No suitable video with audio is available. Try another video or format.`,
  DOWNLOAD_FAILED: `<tg-emoji emoji-id=${emojis.warning}>👍</tg-emoji> Could not download the file. Try again later.`,
  PROCESS_FAILED: `<tg-emoji emoji-id=${emojis.error}>👍</tg-emoji> Could not process the file. Try another video.`,
  PROCESS_MISSING: `<tg-emoji emoji-id=${emojis.no_light}>👍</tg-emoji> The downloader or FFmpeg is missing on the server.`,
  TIMEOUT: `<tg-emoji emoji-id=${emojis.cross}>👍</tg-emoji> Processing timed out. Try a shorter video.`,
  CANCELLED: `<tg-emoji emoji-id=${emojis.stop}>👍</tg-emoji> Download cancelled.`,
  DISK_LIMIT: `<tg-emoji emoji-id=${emojis.warning}>👍</tg-emoji> This download needs too much disk space. Try a shorter video.`,
  LOW_DISK: `<tg-emoji emoji-id=${emojis.download_lock}>👍</tg-emoji> The server is low on disk space. Try again later.`,
  TELEGRAM_BUSY: `<tg-emoji emoji-id=${emojis.wifi}>👍</tg-emoji> Telegram is busy. Try again later.`,
};

export function publicMessage(error, lang = 'ru') {
  const messages = lang === 'en' ? en : ru;
  if (Object.hasOwn(messages, error?.code)) return messages[error.code];
  const fallback = lang === 'en' ? 'Could not complete your request. Try again later.' : 'Не удалось выполнить запрос. Попробуй позже.';
  return `<tg-emoji emoji-id=${emojis.settings}>👍</tg-emoji> ${fallback}`;
}

export function abortError(signal) {
  return signal?.reason instanceof AppError ? signal.reason : new AppError(`CANCELLED`);
}

export function throwIfAborted(signal) {
  if (signal?.aborted) throw abortError(signal);
}
