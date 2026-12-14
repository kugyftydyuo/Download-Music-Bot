import path from 'node:path';
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { AppError, throwIfAborted } from '../core/errors.js';

// Публичные страницы и CDN загружаем без cookies, автоматического перехода по Location и передачи URL в FFmpeg.
async function readRemote(url, { fetcher, signal, config }, maxBytes, consume) {
  const timeout = AbortSignal.timeout(config.processTimeoutMs);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  let response;
  try {
    response = await fetcher(url, { redirect: 'manual', signal: requestSignal });
    if (!response.ok || !response.body) throw new AppError('MEDIA_UNAVAILABLE');
    if (Number(response.headers.get('content-length')) > maxBytes) throw new AppError('TOO_LARGE');

    async function* chunks() {
      let bytes = 0;
      for await (const chunk of response.body) {
        bytes += chunk.length;
        if (bytes > maxBytes) throw new AppError('TOO_LARGE');
        yield chunk;
      }
      if (!bytes) throw new AppError('DOWNLOAD_FAILED');
    }
    const stream = chunks();
    try { return await consume(stream, requestSignal); }
    finally { await stream.return(); }
  } catch (error) {
    throwIfAborted(signal);
    if (timeout.aborted) throw new AppError('TIMEOUT');
    if (error instanceof AppError || error.code === 'ENOSPC') throw error;
    throw new AppError('DOWNLOAD_FAILED');
  } finally {
    if (response?.body && !response.body.locked) await response.body.cancel().catch(() => {});
  }
}

export function readPostPage(url, options) {
  return readRemote(url, options, 4_000_000, async chunks => {
    const parts = [];
    for await (const chunk of chunks) parts.push(chunk);
    return Buffer.concat(parts).toString('utf8');
  });
}

export function allowed(url, domains) {
  if (typeof url !== 'string' || !URL.canParse(url)) return false;
  const u = new URL(url);
  return u.protocol === 'https:' && !u.port && !u.username && !u.password &&
    domains.some(domain => u.hostname === domain || u.hostname.endsWith('.' + domain));
}

function mediaFormat(chunk, kind) {
  const signature = Buffer.from(chunk.subarray(0, 12));
  if ((kind === 'video' || kind === 'audio') && signature.toString('ascii', 4, 8) === 'ftyp') return 'mov';
  if (kind === 'photo') {
    if (signature.readUIntBE(0, 3) === 0xffd8ff) return 'jpeg_pipe';
    if (signature.readUInt32BE(0) === 0x89504e47) return 'png_pipe';
    if (signature.toString('ascii', 8) === 'WEBP' && signature.toString('ascii', 0, 4) === 'RIFF') return 'webp_pipe';
    if (signature.toString('ascii', 4) === 'ftypavif') return 'mov';
  }
  throw new AppError('FORMAT_UNAVAILABLE');
}

async function downloadItem(item, options) {
  const { config, directory, signal } = options;
  const file = path.join(directory, item.kind === 'audio' ? 'post-audio.bin' : 'post-media.bin');
  const maxBytes = Math.min(config.maxUploadBytes * 2, Math.floor(config.maxJobDiskBytes / 2),
    item.kind === 'photo' ? 20_000_000 : item.kind === 'audio' ? config.maxUploadBytes : Infinity);
  let lastError;
  for (const url of item.urls) {
    throwIfAborted(signal);
    try {
      return await readRemote(url, options, maxBytes, async (chunks, requestSignal) => {
        // Сигнатура может быть разбита на несколько сетевых пакетов.
        let header = Buffer.alloc(0);
        while (header.length < 12) {
          const { value, done } = await chunks.next();
          if (done) throw new AppError('FORMAT_UNAVAILABLE');
          header = Buffer.concat([header, value]);
        }
        const inputFormat = mediaFormat(header, item.kind);
        async function* content() { yield header; yield* chunks; }
        await pipeline(content(), createWriteStream(file, { mode: 0o600 }), { signal: requestSignal });
        return { path: file, inputFormat, kind: item.kind, title: options.title };
      });
    } catch (error) {
      if (!['MEDIA_UNAVAILABLE', 'DOWNLOAD_FAILED', 'FORMAT_UNAVAILABLE'].includes(error.code)) throw error;
      lastError = error;
    }
  }
  throw lastError;
}

async function downloadTracks(item, options) {
  const { video, audio } = await item.resolveTracks(item.urls[0], options);
  const load = (kind, url) => {
    if (!allowed(url, options.domains)) throw new AppError('MEDIA_UNAVAILABLE');
    return downloadItem({ kind, urls: [url] }, options);
  };
  if (options.kind === 'audio' && audio) return load('audio', audio);
  const source = await load('video', video);
  if (audio) source.audioPath = (await load('audio', audio)).path;
  return source;
}

// Загружаем дорожки одной публикации за раз.
export function preparePost(items, options) {
  if (!items.length) throw new AppError('MEDIA_UNAVAILABLE');
  const selected = options.kind === 'audio' ? items.filter(item => item.kind === 'video') : items;
  if (!selected.length) throw new AppError('NO_AUDIO');
  return {
    items: selected.map(item => {
      if (!Array.isArray(item.urls)) throw new AppError('MEDIA_UNAVAILABLE');
      const urls = item.urls.filter(url => allowed(url, options.domains)).slice(0, 3);
      if (!urls.length) throw new AppError('MEDIA_UNAVAILABLE');
      if (item.duration > options.config.maxDuration) throw new AppError('TOO_LONG');
      const load = item.resolveTracks ? downloadTracks : downloadItem;
      return () => load({ ...item, urls }, options);
    }),
  };
}
