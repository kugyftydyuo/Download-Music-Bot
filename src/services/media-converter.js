import path from 'node:path';
import { stat } from 'node:fs/promises';
import { AppError } from '../core/errors.js';
import { runProcess } from '../infrastructure/process-runner.js';

const names = { video: 'result.mp4', audio: 'result.mp3', photo: 'result.jpg' };

export class MediaConverter {
  constructor(config, run = runProcess) { this.config = config; this.run = run; }

  async #probe(file, options, input = []) {
    const result = await this.run(this.config.ffprobePath, [
      '-v', 'error', '-show_entries', 'format=duration:stream=codec_type,codec_name,width,height', '-of', 'json',
      ...input, file,
    ], options);
    let data;
    try { data = JSON.parse(result.stdout); } catch { throw new AppError('PROCESS_FAILED'); }
    const duration = Number(data.format?.duration);
    if (duration > this.config.maxDuration + 2) throw new AppError('TOO_LONG');
    return {
      duration,
      video: data.streams?.find(s => s.codec_type === 'video'),
      audio: data.streams?.find(s => s.codec_type === 'audio'),
    };
  }

  async convert(source, kind, directory, signal) {
    const output = path.join(directory, names[kind]);
    const options = { signal, timeoutMs: this.config.processTimeoutMs };
    const input = source.inputFormat ? ['-protocol_whitelist', 'file', '-f', source.inputFormat] : [];
    const args = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-threads', '1',
      ...input, '-i', source.path];
    if (source.audioPath) args.push(...input, '-i', source.audioPath);
    args.push('-map_metadata', '-1', '-map_chapters', '-1');

    // У файлов из CDN нет надёжных метаданных. До обработки проверяем фактические дорожки.
    const original = source.inputFormat ? await this.#probe(source.path, options, input) : undefined;
    if (original) {
      if (source.audioPath) {
        original.audio = (await this.#probe(source.audioPath, options, input)).audio;
        if (!original.audio) throw new AppError('FORMAT_UNAVAILABLE');
      }
      const { video, audio, duration } = original;
      if (kind !== 'audio' && (!video?.width || !video.height || video.width * video.height > 50_000_000)) {
        throw new AppError('FORMAT_UNAVAILABLE');
      }
      if (kind !== 'photo' && (!Number.isFinite(duration) || duration <= 0)) throw new AppError('FORMAT_UNAVAILABLE');
      if (kind === 'audio' && !audio) throw new AppError('NO_AUDIO');
    }

    if (kind === 'photo') {
      // Убираем метаданные, сохраняем пропорции и ограничиваем размер для sendPhoto.
      const filter = "scale='min(2560,iw)':'min(2560,ih)':force_original_aspect_ratio=decrease," +
        // При субдискретизации 4:2:0 pad округляет нечётный размер вниз.
        "format=yuvj420p,pad='2*ceil(max(iw,ih/20)/2)':'2*ceil(max(ih,iw/20)/2)':(ow-iw)/2:(oh-ih)/2";
      args.push('-map', '0:v:0', '-frames:v', '1', '-vf', filter, '-c:v', 'mjpeg', '-q:v', '2', '-threads', '1', '-update', '1');
    } else if (kind === 'video') {
      args.push('-map', '0:v:0', '-map', source.audioPath ? '1:a:0' : original ? '0:a:0?' : '0:a:0');
      const video = original?.video;
      const limit = this.config.maxVideoHeight;
      if (video && (video.codec_name !== 'h264' || Math.min(video.width, video.height) > limit)) {
        const size = Math.floor(Math.min(video.width, video.height, limit) / 2) * 2;
        args.push('-vf', video.width < video.height ? `scale=${size}:-2` : `scale=-2:${size}`,
          '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-threads', '1');
      } else args.push('-c:v', 'copy');
      args.push('-c:a', original?.audio && original.audio.codec_name !== 'aac' ? 'aac' : 'copy', '-movflags', '+faststart');
    } else args.push('-map', '0:a:0', '-vn', '-c:a', 'libmp3lame', '-b:a', '192k', '-threads', '1');

    await this.run(this.config.ffmpegPath, [...args, output], options);
    const size = (await stat(output)).size;
    if (!size || size > this.config.maxUploadBytes || (kind === 'photo' && size > 10_000_000)) throw new AppError('TOO_LARGE');
    const { duration, audio, video } = await this.#probe(output, options);
    if (kind === 'photo') {
      if (video?.codec_name !== 'mjpeg') throw new AppError('FORMAT_UNAVAILABLE');
      return { path: output, kind, size };
    }
    if (!Number.isFinite(duration) || duration <= 0) throw new AppError('PROCESS_FAILED');
    if (kind === 'audio' && audio?.codec_name !== 'mp3') throw new AppError('FORMAT_UNAVAILABLE');
    if (kind === 'video') {
      const silent = original && !original.audio;
      if (video?.codec_name !== 'h264' || (!silent && audio?.codec_name !== 'aac')) throw new AppError('FORMAT_UNAVAILABLE');
    }
    return { path: output, kind, title: source.title, duration, size };
  }
}
