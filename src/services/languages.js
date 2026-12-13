import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

export class LanguageStore {
  #choices = new Map();
  #pending = Promise.resolve();

  constructor(file) { this.file = file; }

  async load() {
    try {
      const data = JSON.parse(await readFile(this.file, 'utf8'));
      this.#choices = new Map(Object.entries(data).filter(([, lang]) => lang === 'ru' || lang === 'en'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }

  get(user) {
    const code = user.language_code;
    return this.#choices.get(String(user.id)) ?? (!code || /^ru(?:[-_]|$)/i.test(code) ? 'ru' : 'en');
  }

  set(userId, lang) {
    if (lang !== 'ru' && lang !== 'en') throw new RangeError('Invalid language');
    // Записи разных пользователей не должны затирать друг друга.
    const save = this.#pending.then(async () => {
      const id = String(userId);
      if (this.#choices.get(id) === lang) return;
      if (this.file) {
        const data = Object.fromEntries(this.#choices);
        data[id] = lang;
        await mkdir(path.dirname(this.file), { recursive: true, mode: 0o700 });
        await writeFile(this.file + '.tmp', JSON.stringify(data), { mode: 0o600 });
        await rename(this.file + '.tmp', this.file);
      }
      this.#choices.set(id, lang);
    });
    this.#pending = save.catch(() => {});
    return save;
  }
}
