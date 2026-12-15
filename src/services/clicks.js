import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

export async function openClickCounter(file, logger) {
  const counts = { mp4: 0, mp3: 0 };
  async function save() {
    await writeFile(file + '.tmp', JSON.stringify(counts, null, 2) + '\n', { mode: 0o600 });
    await rename(file + '.tmp', file);
  }

  try {
    const data = JSON.parse(await readFile(file, 'utf8'));
    for (const key of Object.keys(counts)) {
      if (!Number.isSafeInteger(data[key]) || data[key] < 0) throw new Error('Invalid click count');
      counts[key] = data[key];
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
    await save();
  }

  let pending = Promise.resolve();
  return {
    increment(key) {
      counts[key]++;
      pending = pending.then(save).catch(error => logger.warn('click_save_failed', { code: error.code }));
    },
    idle: () => pending,
  };
}
