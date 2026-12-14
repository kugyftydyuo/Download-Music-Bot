import { emojis } from '../../config/emojis.js';

const icon = Object.fromEntries(Object.entries(emojis).map(([key, id]) =>
  [key, `<tg-emoji emoji-id="${id}">👍</tg-emoji>`]));

export const languageButton = 'Язык / Language';
export const languagePrompt = `${icon.language}Выбери язык:\n\n${icon.language}Choose Language:`;

const descriptions = {
  ru: {
    start: 'Начать и выбрать формат', language: 'Выбрать язык', help: 'Инструкция и ограничения',
    cancel: 'Отменить задачу', status: 'Посмотреть очередь', id: 'Узнать свой Telegram ID',
  },
  en: {
    start: 'Start and choose a format', language: 'Choose a language', help: 'Instructions and limits',
    cancel: 'Cancel a download', status: 'Check the queue', id: 'Show your Telegram ID',
  },
};

export function commands(lang) {
  return Object.entries(descriptions[lang]).map(([command, description]) => ({ command, description }));
}

function help(lang, config) {
  const list = commands(lang).map(({ command, description }) => `/${command} — ${description}`).join('\n');
  const size = config.maxUploadBytes / 1_000_000;
  const seconds = config.maxDuration;
  const duration = seconds % 60 === 0 ? seconds / 60 : seconds;
  const unit = seconds % 60 === 0 ? (lang === 'ru' ? 'мин.' : 'min') : (lang === 'ru' ? 'сек.' : 'sec');
  const lines = lang === 'ru' ? [
    `${icon.video} Видео MP4 до ${config.maxVideoHeight}p, фото или MP3 192 кбит/с`, `${icon.file} Файл до ${size} МБ, фото до ${Math.min(10, size)} МБ`,
    `${icon.note} Фото и видео из одной публикации придут по порядку.`,
    `${icon.time} Ролик до ${duration} ${unit}`, `${icon.link} Одна ссылка — одна задача`,
  ] : [
    `${icon.video} MP4 video up to ${config.maxVideoHeight}p, photos or MP3 at 192 kbps`, `${icon.file} File size limit: ${size} MB, photos up to ${Math.min(10, size)} MB`,
    `${icon.note} Photos and videos arrive in the order they appear in the post.`,
    `${icon.time} Video length limit: ${duration} ${unit}`, `${icon.link} One link per download`,
  ];
  return `${list}\n\n${icon.TikTok} TikTok · ${icon.Instagram} Instagram · ${icon.Pinterest} Pinterest\n\n` + lines.map(line => `${line}`).join('\n');
}

export const texts = {
  ru: {
    check: 'Проверить', video: 'Видео MP4 / Фото', audio: 'Аудио MP3', again: 'Скачать ещё раз',
    welcome: `${icon.hello} Добро пожаловать!\n\n${icon.download} Я помогу тебе скачать видео, фото или аудио из ${icon.TikTok} TikTok, ${icon.Instagram} Instagram и ${icon.Pinterest} Pinterest.`,
    subscribe: `${icon.tap} Подпишись на каналы и нажми кнопку ${icon.check} Проверить.`,
    verified: `${icon.check2} Подписка проверена.\n\n${icon.unlock} Доступ открыт.`,
    menu: `${icon.question} Что хочешь скачать?\n\n${icon.file} Выбери формат:\n\n${icon.video} Видео MP4 / Фото — пришлю все фото и видео по порядку.\n\n${icon.audio} Аудио MP3 — извлеку звук из видео. В MP3 попадёт всё, что слышно в ролике, включая голос и музыку.`,
    selected: kind => `Выбрано: ${icon[kind]} ${texts.ru[kind]}\n\n${icon.link} Отправь одну ссылку на ${kind === 'audio' ? 'видео' : 'публикацию'} в ${icon.TikTok} TikTok, ${icon.Instagram} Instagram или ${icon.Pinterest} Pinterest.`,
    accepted: ahead => `${icon.check} Задача принята.${ahead > 0 ? `\n\n${icon.wait} Перед тобой в ожидании: ${ahead}.` : ''}\n\n${icon.stop} Для отмены используй /cancel.`,
    processing: kind => `${icon.loading3} Начинаю обработку ${kind === 'video' ? 'публикации' : 'аудио'}…`,
    id: id => `${icon.man} Твой Telegram ID: <code>${id}</code>`,
    cancelled: `${icon.stop} Отмена запрошена.\n\n${icon.wifi} Файл ещё может прийти, если отправка уже началась.`,
    noTask: `${icon.warning} У тебя нет задач в очереди или обработке.`,
    status: ({active, waiting}, hasJob) => `${icon.loading} Обрабатывается: ${active}\n\n${icon.time} Ожидает: ${waiting}\n\n${icon.dir} Твоя задача: ${hasJob ? 'принята' : 'отсутствует'}`,
    owner: `${icon.cross} Команда доступна только владельцу бота.`,
    reloaded: count => `${icon.check} Список обновлён. Каналов: ${count}\n\n${icon.reload} Старые проверки подписки сброшены.`,
    reloadFailed: `${icon.error} Не удалось обновить каналы. Проверь JSON-файл и права администратора бота во всех каналах. Предыдущий список сохранён.`,
    help: config => help('ru', config),
    unknown: `${icon.question} Неизвестная команда. Список команд: /help`,
    expired: `${icon.bucket} Кнопка устарела. Начни заново: /start`,
  },
  en: {
    check: 'Check', video: 'MP4 video / Photo', audio: 'MP3 audio', again: 'Download again',
    welcome: `${icon.hello} Welcome!\n\n${icon.download} I can help you download videos, photos or audio from ${icon.TikTok} TikTok, ${icon.Instagram} Instagram and ${icon.Pinterest} Pinterest.`,
    subscribe: `${icon.tap} Join the channels below, then tap ${icon.check} Check.`,
    verified: `${icon.check2} Subscription verified.\n\n${icon.unlock} You now have access.`,
    menu: `${icon.question} What would you like to download?\n\n${icon.file} Choose a format:\n\n${icon.video} MP4 video / Photo — get all photos and videos in order.\n\n${icon.audio} MP3 audio — get everything you hear in the video, including voices and music.`,
    selected: kind => `You chose ${icon[kind]} ${texts.en[kind]}.\n\n${icon.link} Send one link to a ${kind === 'audio' ? 'video' : 'post'} on ${icon.TikTok} TikTok, ${icon.Instagram} Instagram or ${icon.Pinterest} Pinterest.`,
    accepted: ahead => `${icon.check} Download accepted.${ahead > 0 ? `\n\n${icon.wait} Downloads ahead of you: ${ahead}.` : ''}\n\n${icon.stop} Use /cancel to cancel.`,
    processing: kind => `${icon.loading3} Processing your ${kind === 'video' ? 'post' : 'audio'}…`,
    id: id => `${icon.man} Your Telegram ID: <code>${id}</code>`,
    cancelled: `${icon.stop} Cancellation requested.\n\n${icon.wifi} You may still receive the file if the upload has already started.`,
    noTask: `${icon.warning} You have no queued or active downloads.`,
    status: ({active, waiting}, hasJob) => `${icon.loading} Processing: ${active}\n\n${icon.time} Waiting: ${waiting}\n\n${icon.dir} Your download: ${hasJob ? 'accepted' : 'none'}`,
    owner: `${icon.cross} Only the bot owner can use this command.`,
    reloaded: count => `${icon.check} Channel list updated. Channels: ${count}\n\n${icon.reload} Previous subscription checks have been cleared.`,
    reloadFailed: `${icon.error} Could not update the channels. Check the JSON file and the bot’s admin permissions in every channel. The previous list is still in use.`,
    help: config => help('en', config),
    unknown: `${icon.question} Unknown command. Use /help to see available commands.`,
    expired: `${icon.bucket} This button has expired. Use /start to begin again.`,
  },
};
