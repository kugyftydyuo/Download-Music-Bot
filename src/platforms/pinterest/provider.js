import { AppError, throwIfAborted } from '../../core/errors.js';
import { preparePost, readPostPage } from '../public-post.js';
import { resolveTracks } from './hls.js';

const host = /^(?:[a-z]{2}\.|www\.)?pinterest\.(?:com|ru|de|fr|ca|co\.uk|com\.au|es|it|jp|com\.br|in)$/;

function media(node) {
  const video = node.videos ?? node.video;
  if (video || node.is_video || node.type === 'video') {
    const formats = Object.values(video?.video_list ?? {})
      .filter(f => typeof f?.url === 'string')
      .sort((a, b) => b.width - a.width);
    const direct = formats.filter(f => /\.mp4(?:\?|$)/i.test(f.url));
    if (direct.length) return { kind: 'video', urls: direct.map(f => f.url), duration: direct[0].duration / 1000 };
    const hls = formats.find(f => /\.m3u8(?:\?|$)/i.test(f.url));
    if (!hls) throw new AppError('FORMAT_UNAVAILABLE');
    return { kind: 'video', urls: [hls.url], duration: hls.duration / 1000, resolveTracks };
  }
  const images = node.images ?? node.image?.images ?? node.image;
  const urls = Object.values(images ?? {}).filter(i => i?.url)
    .sort((a, b) => b.width - a.width).map(i => i.url);
  if (images?.url) urls.unshift(images.url);
  return { kind: 'photo', urls };
}

function pinItems(pin) {
  const pages = pin.story_pin_data?.pages;
  const blocks = Array.isArray(pages) ? pages.flatMap(page => page.blocks ?? [])
    .filter(block => block?.video || block?.image) : [];
  if (blocks.length) return blocks.map(media);
  return [media(pin)];
}

export class PinterestProvider {
  id = 'pinterest';
  constructor(config, fetcher = fetch) { this.config = config; this.fetcher = fetcher; }
  supports(url) { return url.hostname === 'pin.it' || host.test(url.hostname); }

  normalize(url) {
    if (!this.supports(url) || url.protocol !== 'https:' || url.username || url.password || url.port) {
      throw new AppError('INVALID_URL');
    }
    if (url.hostname === 'pin.it' && /^\/[\w-]{1,64}\/?$/.test(url.pathname)) {
      return url.origin + url.pathname;
    }
    const match = /^\/pin\/(?:[^/]+--)?(\d{1,25})(?:\/sent)?\/?$/.exec(url.pathname);
    if (!match || url.hostname === 'pin.it') throw new AppError('INVALID_URL');
    return 'https://www.pinterest.com/pin/' + match[1] + '/';
  }

  async expand(link, signal) {
    const timeout = AbortSignal.timeout(this.config.processTimeoutMs);
    const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    for (let hop = 0; hop < 4; hop++) {
      try {
        const response = await this.fetcher(link, { redirect: 'manual', signal: requestSignal });
        await response.body?.cancel();
        const location = response.headers.get('location');
        if (!location || response.status < 300 || response.status >= 400) break;
        const next = new URL(location, link);
        if (/^https:\/\/api\.pinterest\.com\/url_shortener\/[\w-]+\/redirect\/?(?:\?|$)/.test(next.href)) {
          link = next.href;
          continue;
        }
        link = this.normalize(next);
        if (next.hostname !== 'pin.it') return link;
      } catch {
        throwIfAborted(signal);
        if (timeout.aborted) throw new AppError('TIMEOUT');
        break;
      }
    }
    throw new AppError('MEDIA_UNAVAILABLE');
  }

  async download({ url, kind, directory, signal }) {
    let link = this.normalize(new URL(url));
    if (link.startsWith('https://pin.it/')) link = await this.expand(link, signal);
    const id = link.split('/').at(-2);
    const api = new URL('https://www.pinterest.com/resource/PinResource/get/');
    api.searchParams.set('data', JSON.stringify({ options: { id, field_set_key: 'unauth_react_main_pin' } }));
    const options = { config: this.config, directory, signal, kind, domains: ['pinimg.com'], title: 'Pinterest ' + id };
    const raw = await readPostPage(api.href, { ...options, fetcher: (target, init) =>
      this.fetcher(target, { ...init, headers: { 'X-Pinterest-PWS-Handler': 'www/[username].js' } }) });
    let pin;
    try { pin = JSON.parse(raw)?.resource_response?.data; }
    catch { throw new AppError('MEDIA_UNAVAILABLE'); }
    if (String(pin?.id) !== id) throw new AppError('MEDIA_UNAVAILABLE');
    return preparePost(pinItems(pin), { ...options, fetcher: this.fetcher });
  }
}
