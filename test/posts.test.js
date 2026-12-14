import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { loadConfig } from '../src/config/index.js';
import { InstagramProvider } from '../src/platforms/instagram/provider.js';
import { TiktokProvider } from '../src/platforms/tiktok/provider.js';
import { DownloadJobService } from '../src/services/download-job.js';
import { MediaConverter } from '../src/services/media-converter.js';

const config = loadConfig({}, { requireToken: false });
const url = 'https://www.instagram.com/p/A_b-12/';
const tiktok = 'https://www.tiktok.com/@test/photo/1234567890123456789';
const cdn = 'https://scontent.example.cdninstagram.com/';
const jpeg = Buffer.from('ffd8ff000000000000000000', 'hex');
const mp4 = Buffer.from('000000206674797069736f6d', 'hex');
const image = { is_video: false, display_url: cdn + 'a.jpg' };
const video = { is_video: true, display_url: cdn + 'cover.jpg', video_url: cdn + 'b.mp4' };

function embed(media) {
  const data = { gql_data: { shortcode_media: { shortcode: 'A_b-12', ...media } } };
  return '<script>' + JSON.stringify({ contextJSON: JSON.stringify(data) }) + '</script>';
}
function instagram(html, requests = [], respond = link => new Response(link.endsWith('.mp4') ? mp4 : jpeg)) {
  return new InstagramProvider(config, async (link, options) => {
    assert.equal(options.redirect, 'manual');
    requests.push(link);
    if (link === url + 'embed/') return new Response(html);
    return respond(link);
  });
}
async function temp(t) {
  await mkdir('work', { recursive: true });
  const dir = await mkdtemp(path.resolve('work', 'post-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('Instagram accepts only HTTPS post and reel links and strips tracking', () => {
  const p = new InstagramProvider(config);
  assert.equal(p.normalize(new URL('https://instagram.com/creator/p/A_b-12/?igsh=123#ref')), url);
  for (const type of ['reels', 'reel']) {
    assert.equal(p.normalize(new URL('https://m.instagram.com/' + type + '/ABC123')), 'https://www.instagram.com/reel/ABC123/');
  }
  for (const link of ['http://instagram.com/p/a', 'https://www.instagram.com:8080/p/a', 'https://user@instagram.com/reel/a',
    'https://instagram.com.evil.test/p/a', 'https://instagram.com/user/', 'https://instagram.com/stories/user/123',
    'https://instagram.com/p/foo/extra', 'https://instagram.com/p/a%2Fb']) {
    assert.throws(() => p.normalize(new URL(link)), { code: 'INVALID_URL' });
  }
});

test('Instagram uses only a verified photo, never a video cover or audio for a photo', async (t) => {
  const directory = await temp(t);
  const img = '<img class="EmbeddedMediaImage" src="' + cdn + 'a.jpg?x=1&amp;y=2">';
  const requests = [];
  const platform = instagram('<div data-media-type="GraphImage">' + img, requests);
  const post = await platform.download({ url, kind: 'video', directory });
  assert.equal((await post.items[0]()).kind, 'photo');
  assert.equal(requests.at(-1), cdn + 'a.jpg?x=1&y=2');
  await assert.rejects(platform.download({ url, kind: 'audio', directory }), { code: 'NO_AUDIO' });
  await assert.rejects(instagram('<div data-media-type="GraphVideo">' + img).download({ url, kind: 'video' }),
    { code: 'INSTAGRAM_UNAVAILABLE' });
  await assert.rejects(instagram(embed({ is_video: true, display_url: image.display_url })).download({ url, kind: 'video' }),
    { code: 'MEDIA_UNAVAILABLE' });
});

test('mixed carousel loads and sends one item at a time with a single final keyboard', async (t) => {
  const directory = await temp(t);
  const events = [];
  const html = embed({ edge_sidecar_to_children: { edges: [image, video, image].map(node => ({ node })) } });
  const platform = instagram(html, events);
  const service = new DownloadJobService({
    config, subscriptions: { async assertAccess() {} }, logger: { info() {} },
    storage: { async create() { return directory; }, watch() {}, async remove() { events.push('clean'); } },
    converter: { async convert(source, kind) {
      assert.deepEqual(await readFile(source.path), kind === 'photo' ? jpeg : mp4);
      return { kind, size: 12 };
    } },
    telegram: { async sendText() {}, async sendMedia(chatId, media, signal, keyboard) {
      events.push(media.kind + (keyboard ? '+keyboard' : ''));
    } },
  });
  await service.execute({ platform, url, kind: 'video', userId: 1, chatId: 1 }, new AbortController().signal);
  assert.deepEqual(events, [url + 'embed/', image.display_url, 'photo', video.video_url, 'video', image.display_url, 'photo+keyboard', 'clean']);
  const audio = await platform.download({ url, directory, kind: 'audio' });
  assert.equal(audio.items.length, 1);
  assert.equal((await audio.items[0]()).inputFormat, 'mov');
  assert.equal(events.at(-1), video.video_url);
});

test('CDN checks reject untrusted URLs, redirects, oversized downloads and fake images', async (t) => {
  const directory = await temp(t);
  for (const display_url of ['https://127.0.0.1/img', 'https://cdninstagram.com.evil.test/img', 'http://cdninstagram.com/p']) {
    const calls = [];
    const p = instagram(embed({ ...image, display_url }), calls);
    await assert.rejects(p.download({ url, kind: 'video' }), { code: 'MEDIA_UNAVAILABLE' });
    assert.equal(calls.length, 1);
  }
  for (const [response, code] of [
    [Response.redirect('https://127.0.0.1/a'), 'MEDIA_UNAVAILABLE'],
    [new Response(jpeg, { headers: { 'content-length': '50000000' } }), 'TOO_LARGE'],
    [new Response('<html>invalid</html>'), 'FORMAT_UNAVAILABLE'],
  ]) {
    const p = instagram(embed(image), [], () => response);
    const post = await p.download({ url, kind: 'video', directory });
    await assert.rejects(post.items[0](), { code });
  }
});

test('TikTok direct photos and music-only metadata from short links use ordered imagePost slides', async (t) => {
  const directory = await temp(t);
  const urls = ['https://p16.tiktokcdn.com/1', 'https://p19.tiktokcdn.com/2'];
  const itemStruct = { id: tiktok.split('/').at(-1), imagePost: { images: urls.map(link => ({ imageURL: { urlList: [link] } })) } };
  const data = { __DEFAULT_SCOPE__: { 'webapp.video-detail': { itemInfo: { itemStruct } } } };
  const page = '<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">' + JSON.stringify(data) + '</script>';
  const requests = [];
  const p = new TiktokProvider(config, async (cmd, args) => {
    assert(!args.includes('--cookies'));
    const videoUrl = tiktok.replace('/photo/', '/video/');
    if (args.at(-1) === 'https://vt.tiktok.com/Album/') {
      throw Object.assign(new Error(), { code: 'PROCESS_FAILED', diagnostic: 'ERROR: No suitable extractor found for URL ' + tiktok + '?share=1' });
    }
    if (args.includes('--dump-single-json')) return { stdout: JSON.stringify({
      extractor_key: 'TikTok', webpage_url: videoUrl, formats: [{ vcodec: 'none', acodec: 'aac' }],
    }) };
    assert(args.includes('--dump-pages'));
    assert.equal(args.at(-1), videoUrl);
    return { stdout: 'metadata\n' + Buffer.from(page).toString('base64') + '\n' };
  }, async link => { requests.push(link); return new Response(jpeg); });
  for (const link of [tiktok, 'https://vm.tiktok.com/Xyz123/', 'https://vt.tiktok.com/Album/']) {
    const post = await p.download({ url: link, directory, kind: 'video' });
    for (const load of post.items) assert.equal((await load()).kind, 'photo');
    assert.deepEqual(requests.splice(0), urls);
  }
  await assert.rejects(p.download({ url: tiktok, directory, kind: 'audio' }), { code: 'NO_AUDIO' });
});

test('silent Instagram video cannot be converted to MP3', async () => {
  const converter = new MediaConverter(config, async () => ({ stdout: JSON.stringify({
    streams: [{ codec_type: 'video', width: 720, height: 1280 }], format: { duration: '10' },
  }) }));
  await assert.rejects(converter.convert({ path: 'source.bin', inputFormat: 'mov' }, 'audio', 'work'), { code: 'NO_AUDIO' });
});
