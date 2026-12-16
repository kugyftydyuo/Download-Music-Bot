import path from 'node:path';
import { realpath, stat } from 'node:fs/promises';
import { AppError, throwIfAborted } from '../../core/errors.js';
import { runProcess } from '../../infrastructure/process-runner.js';
import { preparePost } from '../public-post.js';

const hosts = new Set(['tiktok.com', 'www.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com']);

function classify(error) {
  if (error.code !== 'PROCESS_FAILED') return error;
  const diagnostic = error.diagnostic ?? '';
  if (/impersonat.*(?:not available|no.*target)|curl_cffi.*not available/i.test(diagnostic)) return new AppError('TIKTOK_UNAVAILABLE');
  if (/HTTP Error (?:403|429)|unexpected response from webpage|captcha|login required|log in/i.test(diagnostic)) return new AppError('TIKTOK_UNAVAILABLE');
  if (/requested format.*not available/i.test(diagnostic)) return new AppError('FORMAT_UNAVAILABLE');
  if (/private|not available|not found|removed|deleted/i.test(diagnostic)) return new AppError('MEDIA_UNAVAILABLE');
  if (/max.filesize|larger than.*size/i.test(diagnostic)) return new AppError('TOO_LARGE');
  return new AppError('DOWNLOAD_FAILED');
}

/** TikTok выдаёт готовые MP4: выбираем совместимые дорожки без перекодирования. */
export function selectTiktokVideo(formats, config, duration, kind = 'video') {
  const videos = formats.filter((f) => f.format_id != null && /^[\w.-]+$/.test(String(f.format_id)) && f.ext === 'mp4' &&
    /^(?:aac|mp4a)/.test(f.acodec ?? '') && f.has_drm !== true && Number(f.width) > 0 && Number(f.height) > 0);
  const compatible = videos.filter((f) => /^(?:h264|avc1)/.test(f.vcodec ?? ''));
  const candidates = compatible.filter((f) => Math.min(f.width, f.height) <= config.maxVideoHeight)
    .sort((a, b) => b.width * b.height - a.width * a.height || (b.tbr || 0) - (a.tbr || 0));
  const estimate = (f) => Number(f.filesize || f.filesize_approx) || Number(f.tbr || 0) * 1000 / 8 * duration;
  const fitting = candidates.find((f) => estimate(f) > 0 && estimate(f) <= config.maxUploadBytes * 0.9);
  const unknown = candidates.filter((f) => !estimate(f)).at(-1);
  // Для MP3 в первую очередь берём ровно тот же файл, что и для кнопки MP4.
  if (fitting || unknown) return String((fitting ?? unknown).format_id);
  // Если отправить видео нельзя, FFmpeg всё ещё может извлечь звук из другого MP4.
  if (kind === 'audio') {
    const alternatives = videos.filter((f) => f.vcodec && f.vcodec !== 'none');
    if (!alternatives.length) throw new AppError('FORMAT_UNAVAILABLE');
    const fallback = alternatives.filter((f) => estimate(f) > 0 && estimate(f) <= config.maxUploadBytes * 2)
      .sort((a, b) => estimate(a) - estimate(b))[0] ?? alternatives.find((f) => !estimate(f));
    if (fallback) return String(fallback.format_id);
  } else {
    if (!compatible.length) throw new AppError('FORMAT_UNAVAILABLE');
    // Если готовой версии нет, уменьшаем ближайшее большее разрешение в FFmpeg.
    const larger = compatible.filter(f => Math.min(f.width, f.height) > config.maxVideoHeight &&
      estimate(f) <= config.maxUploadBytes).sort((a, b) => a.width * a.height - b.width * b.height);
    if (larger.length) return String(larger[0].format_id);
  }
  throw new AppError('TOO_LARGE');
}

export class TiktokProvider {
  id = 'tiktok';
  constructor(config, run = runProcess, fetcher = fetch) {
    this.config = config;
    this.run = run;
    this.fetcher = fetcher;
  }
  supports(url) { return hosts.has(url.hostname.toLowerCase()); }
  normalize(url) {
    if (!this.supports(url) || url.protocol !== 'https:' || url.username || url.password || url.port) throw new AppError('INVALID_URL');
    const short = /^\/([A-Za-z0-9]+)\/?$/.exec(url.pathname);
    if (['vm.tiktok.com', 'vt.tiktok.com'].includes(url.hostname) && short) return `https://${url.hostname}/${short[1]}/`;
    if (['tiktok.com', 'www.tiktok.com'].includes(url.hostname)) {
      const post = /^\/@([\w.-]+)\/(video|photo)\/(\d{10,25})\/?$/.exec(url.pathname);
      if (post) return 'https://www.tiktok.com/@' + post[1] + '/' + post[2] + '/' + post[3];
      const share = /^\/t\/([A-Za-z0-9]+)\/?$/.exec(url.pathname);
      if (share) return `https://www.tiktok.com/t/${share[1]}/`;
    }
    throw new AppError('INVALID_URL');
  }
  async #invoke(args, signal) {
    try { return await this.run(this.config.ytDlpPath, args, { signal, timeoutMs: this.config.processTimeoutMs }); }
    catch (error) {
      // TikTokVM уже раскрыл короткую ссылку, но yt-dlp не распознаёт путь /photo/.
      if (error.code === 'PROCESS_FAILED' && args.includes('--dump-single-json')) {
        const photo = error.diagnostic?.match(/(?:No suitable extractor found for URL|Unsupported URL:) (https:\/\/(?:www\.)?tiktok\.com\/@[\w.-]+\/photo\/\d{10,25})(?=[/?#\s]|$)/i);
        if (photo) return { photoUrl: this.normalize(new URL(photo[1])) };
      }
      throw classify(error);
    }
  }
  async #photos(canonical, kind, directory, signal, base) {
    const options = {
      config: this.config, fetcher: this.fetcher, kind, directory, signal, title: 'TikTok',
      domains: ['tiktokcdn.com', 'tiktokcdn-us.com', 'tiktokcdn-eu.com', 'tiktokv.com', 'ibytedtos.com'],
    };
    // В форматах yt-dlp у слайдов только музыка. Читаем HTML из его вывода в памяти,
    // без записи страниц, служебных данных и подписанных URL в файлы или логи.
    const { stdout } = await this.#invoke([...base, '--dump-pages', '--skip-download', '--',
      canonical.replace('/photo/', '/video/')], signal);
    let post;
    for (const line of stdout.split(/\r?\n/)) {
      if (line.length < 100 || !/^[\w+/]+=*$/.test(line)) continue;
      const html = Buffer.from(line, 'base64').toString('utf8');
      const raw = html.match(/<script\b[^>]*\bid="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
      if (!raw) continue;
      try { post = JSON.parse(raw).__DEFAULT_SCOPE__?.['webapp.video-detail']?.itemInfo?.itemStruct; }
      catch { continue; }
      if (post) break;
    }
    if (!post) throw new AppError('TIKTOK_UNAVAILABLE');
    if (String(post.id) !== canonical.split('/').at(-1)) throw new AppError('MEDIA_UNAVAILABLE');
    const images = post.imagePost?.images;
    if (!Array.isArray(images) || !images.length) throw new AppError('TIKTOK_UNSUPPORTED');
    return preparePost(images.map(image => ({ kind: 'photo', urls: image.imageURL?.urlList ?? [] })), options);
  }

  async download({ url, kind, directory, signal }) {
    if (!['audio', 'video'].includes(kind)) throw new AppError('PROCESS_FAILED');
    const canonical = this.normalize(new URL(url));
    const base = [
      '--ignore-config', '--no-plugin-dirs', '--no-cache-dir', '--no-playlist', '--no-progress', '--no-warnings', '--no-colors',
      // Короткую ссылку раскрывает только TikTokVM. Generic extractor выключен.
      '--use-extractors', 'tiktok$,vm[.]tiktok$', '--socket-timeout', '20', '--retries', '2', '--extractor-retries', '2',
      '--fragment-retries', '2', '--abort-on-unavailable-fragments', '--concurrent-fragments', '1',
    ];
    if (canonical.includes('/photo/')) return this.#photos(canonical, kind, directory, signal, base);
    const metadata = await this.#invoke([...base, '--dump-single-json', '--skip-download', '--', canonical], signal);
    if (metadata.photoUrl) return this.#photos(metadata.photoUrl, kind, directory, signal, base);
    let info;
    try { info = JSON.parse(metadata.stdout); } catch { throw new AppError('DOWNLOAD_FAILED'); }
    if (info._type === 'playlist' || info.extractor_key !== 'TikTok') throw new AppError('TIKTOK_UNSUPPORTED');
    if (info.is_live || ['is_live', 'is_upcoming'].includes(info.live_status)) throw new AppError('LIVE_UNSUPPORTED');
    const videoUrl = this.normalize(new URL(info.webpage_url));
    const audioOnly = info.formats?.length && info.formats.every(format => format.vcodec === 'none');
    if (videoUrl.includes('/photo/') || (videoUrl.includes('/video/') && audioOnly)) {
      return this.#photos(videoUrl, kind, directory, signal, base);
    }
    const duration = Number(info.duration);
    if (!Number.isFinite(duration) || duration <= 0) throw new AppError('TIKTOK_UNSUPPORTED');
    if (duration > this.config.maxDuration) throw new AppError('TOO_LONG');
    // Повторно скачиваем уже проверенный ролик, не раскрывая короткую ссылку дважды.
    if (!/^https:\/\/www\.tiktok\.com\/@[\w.-]+\/video\/\d+$/.test(videoUrl)) throw new AppError('TIKTOK_UNSUPPORTED');
    const format = selectTiktokVideo(info.formats ?? [], this.config, duration, kind);
    if (kind === 'audio' && duration * 192000 / 8 * 1.05 > this.config.maxUploadBytes) throw new AppError('TOO_LARGE');
    const maxBytes = Math.min(this.config.maxUploadBytes * 2, Math.floor(this.config.maxJobDiskBytes / 2));
    const result = await this.#invoke([
      ...base, '--no-simulate', '--no-mtime', '--restrict-filenames', '--max-filesize', String(maxBytes),
      '--format', format, '--paths', directory, '--output', 'source.%(ext)s', '--print', 'after_move:filepath', '--', videoUrl,
    ], signal);
    throwIfAborted(signal);
    const printed = result.stdout.trim().split(/\r?\n/).at(-1);
    if (!printed) throw new AppError('TOO_LARGE');
    const file = path.resolve(printed);
    if (path.dirname(file) !== path.resolve(directory) || !/^source\.[a-z0-9]{1,8}$/.test(path.basename(file))) throw new AppError('DOWNLOAD_FAILED');
    const resolved = await realpath(file);
    if (path.dirname(resolved) !== await realpath(directory)) throw new AppError('DOWNLOAD_FAILED');
    const details = await stat(resolved);
    if (!details.isFile() || !details.size) throw new AppError('DOWNLOAD_FAILED');
    if (details.size > maxBytes || (kind === 'video' && details.size > this.config.maxUploadBytes)) throw new AppError('TOO_LARGE');
    return { path: resolved, inputFormat: 'mov', title: String(info.title || 'TikTok').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 200), duration, format };
  }
}
