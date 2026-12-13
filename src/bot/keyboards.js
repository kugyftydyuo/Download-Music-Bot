import { emojis } from '../../config/emojis.js';
import { languageButton, texts } from './texts.js';

export const replyKeyboard = {
  keyboard: [[{ text: languageButton }]], resize_keyboard: true, is_persistent: true,
};

export const languageKeyboard = {
  inline_keyboard: [[
    { text: 'Русский', callback_data: 'language:ru' },
    { text: 'English', callback_data: 'language:en' },
  ]],
};

export function subscriptionKeyboard(channels, lang) {
  return { inline_keyboard: [
    ...channels.map((channel) => [{ text: lang === 'en' ? channel.titleEn || channel.title : channel.title, url: channel.url }]),
    [{ text: texts[lang].check, icon_custom_emoji_id: emojis.check, callback_data: 'subscription:check' }],
  ] };
}

export function modeKeyboard(lang) {
  return { inline_keyboard: [[
    { text: texts[lang].video, icon_custom_emoji_id: emojis.video, callback_data: 'mode:video' },
    { text: texts[lang].audio, icon_custom_emoji_id: emojis.audio, callback_data: 'mode:audio' },
  ]] };
}

export function downloadAgainKeyboard(lang) {
  return { inline_keyboard: [
    [{ text: texts[lang].again, icon_custom_emoji_id: emojis.download2, callback_data: 'download_again' }],
  ] };
}
