import { AppError, throwIfAborted } from '../../core/errors.js';
import { preparePost, readPostPage } from '../public-post.js';

const hosts = new Set(['instagram.com', 'www.instagram.com', 'm.instagram.com']);
const domains = ['cdninstagram.com', 'fbcdn.net'];
const sharePrefix = 'https://www.instagram.com/share/';

function parseMedia(html, code) {
  const type = html.match(/\bdata-media-type="([^"]+)"/)?.[1];
  if (type === 'GraphImage') {
    // Обложки роликов имеют тот же CSS-класс, поэтому сначала проверяем тип поста.
    const tag = html.match(/<img\b[^>]*\bclass="EmbeddedMediaImage"[^>]*>/i)?.[0];
    const src = tag?.match(/\ssrc="([^"]+)"/i)?.[1]?.replaceAll('&amp;', '&');
    return [{ kind: 'photo', urls: [src] }];
  }

  const raw = html.match(/"contextJSON"\s*:\s*("(?:[^"\\]|\\.)*")/)?.[1];
  let data;
  try { data = JSON.parse(JSON.parse(raw)); }
  catch { throw new AppError('INSTAGRAM_UNAVAILABLE'); }
  const media = data?.gql_data?.shortcode_media;
  if (data?.context?.copyright_blocked) throw new AppError('INSTAGRAM_COPYRIGHT_BLOCKED');
  if (!media || media.shortcode !== code) throw new AppError('MEDIA_UNAVAILABLE');

  const edges = media.edge_sidecar_to_children?.edges;
  const carousel = type === 'GraphSidecar' || media.__typename === 'GraphSidecar' || Array.isArray(edges);
  if (carousel && !edges?.length) throw new AppError('INSTAGRAM_UNAVAILABLE');
  const nodes = carousel ? edges.map(edge => edge.node) : [media];
  return nodes.map(node => {
    if (node?.is_video === true || node?.__typename === 'GraphVideo' || node?.video_url) {
      return { kind: 'video', urls: [node.video_url], duration: node.video_duration };
    }
    if (node?.is_video === false || node?.__typename === 'GraphImage') {
      return { kind: 'photo', urls: [node.display_url] };
    }
    throw new AppError('INSTAGRAM_UNAVAILABLE');
  });
}

export class InstagramProvider {
  id = 'instagram';
  constructor(config, fetcher = fetch) { this.config = config; this.fetcher = fetcher; }
  supports(url) { return hosts.has(url.hostname); }
  normalize(url) {
    if (!this.supports(url) || url.protocol !== 'https:' || url.username || url.password || url.port) {
      throw new AppError('INVALID_URL');
    }
    const share = /^\/share\/([\w-]{1,28})\/?$/.exec(url.pathname);
    if (share) return sharePrefix + share[1];
    const match = /^\/(?:[\w.]{1,30}\/)?(reels?|p|tv)\/([\w-]{1,28})\/?$/.exec(url.pathname);
    if (!match) throw new AppError('INVALID_URL');
    return 'https://www.instagram.com/' + (match[1] === 'reels' ? 'reel' : match[1]) + '/' + match[2] + '/';
  }

  async expand(link, signal) {
    const timeout = AbortSignal.timeout(this.config.processTimeoutMs);
    try {
      const response = await this.fetcher(link, {
        redirect: 'manual', signal: signal ? AbortSignal.any([signal, timeout]) : timeout
      });
      await response.body?.cancel();
      const location = response.headers.get('location');
      if (location && response.status >= 300 && response.status < 400) {
        const target = this.normalize(new URL(location, link));
        if (!target.startsWith(sharePrefix)) return target;
      }
    } catch {
      throwIfAborted(signal);
      if (timeout.aborted) throw new AppError('TIMEOUT');
    }
    throw new AppError('INSTAGRAM_UNAVAILABLE');
  }

  async download({ url, kind, directory, signal }) {
    let canonical = this.normalize(new URL(url));
    if (canonical.startsWith(sharePrefix)) canonical = await this.expand(canonical, signal);
    const code = canonical.split('/').at(-2);
    const options = { config: this.config, fetcher: this.fetcher, directory, signal, kind, domains, title: 'Instagram ' + code };
    const html = await readPostPage('https://www.instagram.com/p/' + code + '/embed/', options);
    return preparePost(parseMedia(html, code), options);
  }
}
