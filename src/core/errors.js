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
  INVALID_URL: `<tg-emoji emoji-id=${emojis.link}>👍</tg-emoji> Отправь одну HTTPS-ссылку на публикацию в TikTok, Instagram или Pinterest.`,
  UNSUPPORTED_PLATFORM: `<tg-emoji emoji-id=${emojis.no_light}>👍</tg-emoji> Эта платформа не поддерживается. Пришли ссылку из TikTok, Instagram или Pinterest.`,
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
  MEDIA_UNAVAILABLE: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> Публикация недоступна. Возможно, она удалена или доступ к ней ограничен.`,
  TIKTOK_UNAVAILABLE: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> Не удалось получить публикацию из TikTok. Попробуй позже.`,
  TIKTOK_UNSUPPORTED: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> Пришли ссылку на видео или фотоальбом TikTok.`,
  INSTAGRAM_COPYRIGHT_BLOCKED: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> Instagram не выдаёт файл боту из-за авторских прав. При этом публикация может открываться в приложении.`,
  INSTAGRAM_UNAVAILABLE: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> Instagram не предоставил файлы. Проверь, открывается ли публикация без входа в аккаунт.`,
  NO_AUDIO: `<tg-emoji emoji-id=${emojis.audio}>👍</tg-emoji> Нет звуковой дорожки для MP3. Выбери «Видео MP4 / Фото» через /start или отправь видео со звуком.`,
  FORMAT_UNAVAILABLE: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> Не удалось получить файл в нужном формате. Попробуй другую публикацию.`,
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
  INVALID_URL: `<tg-emoji emoji-id=${emojis.link}>👍</tg-emoji> Send one HTTPS link to a TikTok, Instagram or Pinterest post.`,
  UNSUPPORTED_PLATFORM: `<tg-emoji emoji-id=${emojis.no_light}>👍</tg-emoji> This platform is not supported. Send a TikTok, Instagram or Pinterest link.`,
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
  MEDIA_UNAVAILABLE: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> This post is unavailable. It may be private, restricted or deleted.`,
  TIKTOK_UNAVAILABLE: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> Could not get this TikTok post. Try again later.`,
  TIKTOK_UNSUPPORTED: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> Send a link to a TikTok video or photo album.`,
  INSTAGRAM_COPYRIGHT_BLOCKED: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> Instagram withholds the file from the bot due to copyright restrictions. The post may still be visible in the app.`,
  INSTAGRAM_UNAVAILABLE: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> Instagram did not provide the files. Check that you can open the post without signing in.`,
  NO_AUDIO: `<tg-emoji emoji-id=${emojis.audio}>👍</tg-emoji> There is no audio track for an MP3. Use /start to choose MP4 video / Photo or send a video with sound.`,
  FORMAT_UNAVAILABLE: `<tg-emoji emoji-id=${emojis.cross_in_circle}>👍</tg-emoji> The requested format is unavailable. Try another post.`,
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
