import { AppError } from '../../core/errors.js';
import { allowed, readPostPage } from '../public-post.js';

function resolveUri(uri, base, options) {
  if (!uri || !URL.canParse(uri, base)) throw new AppError('FORMAT_UNAVAILABLE');
  const link = new URL(uri, base).href;
  if (!allowed(link, options.domains)) throw new AppError('MEDIA_UNAVAILABLE');
  return link;
}

async function playlist(link, options) {
  const text = await readPostPage(link, options);
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (lines[0] !== '#EXTM3U' || lines.some(line => line.startsWith('#EXT-X-KEY:'))) {
    throw new AppError('FORMAT_UNAVAILABLE');
  }
  return lines;
}

// Pinterest хранит диапазоны одной дорожки CMAF в одном файле.
// Не передаём плейлисты или сетевые адреса в FFmpeg.
function trackFile(lines, link, options) {
  const map = lines.find(line => line.startsWith('#EXT-X-MAP:'));
  const uri = map?.match(/\bURI="([^"]+)"/)?.[1];
  const segments = lines.filter(line => !line.startsWith('#'));
  if (!uri || !segments.length || !lines.includes('#EXT-X-ENDLIST') || segments.some(s => s !== uri)) {
    throw new AppError('FORMAT_UNAVAILABLE');
  }
  return resolveUri(uri, link, options);
}

export async function resolveTracks(link, options) {
  const lines = await playlist(link, options);
  const variants = [];
  for (const [index, line] of lines.entries()) {
    if (!line.startsWith('#EXT-X-STREAM-INF:')) continue;
    const size = line.match(/\bRESOLUTION=(\d+)x(\d+)/);
    const group = line.match(/\bAUDIO="([^"]+)"/)?.[1];
    const uri = lines[index + 1];
    if (size && uri && !uri.startsWith('#')) variants.push({ uri, group, size: Math.min(+size[1], +size[2]) });
  }
  if (!variants.length) return { video: trackFile(lines, link, options) };

  variants.sort((a, b) => b.size - a.size);
  const best = variants.find(v => v.size <= options.config.maxVideoHeight) ?? variants.at(-1);
  const tracks = {};
  async function track(uri) {
    const child = resolveUri(uri, link, options);
    return trackFile(await playlist(child, options), child, options);
  }
  if (best.group) {
    const audio = lines.find(line => line.startsWith('#EXT-X-MEDIA:') && /\bTYPE=AUDIO\b/.test(line)
      && line.match(/\bGROUP-ID="([^"]+)"/)?.[1] === best.group);
    const uri = audio?.match(/\bURI="([^"]+)"/)?.[1];
    if (uri) tracks.audio = await track(uri);
  }
  if (!tracks.audio || options.kind !== 'audio') tracks.video = await track(best.uri);
  return tracks;
}
