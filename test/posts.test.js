import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { loadConfig } from '../src/config/index.js';
import { InstagramProvider } from '../src/platforms/instagram/provider.js';
import { PinterestProvider } from '../src/platforms/pinterest/provider.js';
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

function embed(media, context = {}) {
  const data = { context, gql_data: { shortcode_media: { shortcode: 'A_b-12', ...media } } };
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

test('Pinterest resolves short links and selects MP4 for both video and audio', async t => {
  const directory = await temp(t);
  const source = 'https://v.pinimg.com/video.mp4';
  const pin = { id: '123', videos: { video_list: { V_720P: { url: source } } } };
  const provider = new PinterestProvider(config, async (link, init) => {
    assert.equal(init.redirect, 'manual');
    if (link === 'https://pin.it/abc') return Response.redirect('https://api.pinterest.com/url_shortener/abc/redirect/', 308);
    if (link === 'https://api.pinterest.com/url_shortener/abc/redirect/') {
      return Response.redirect('https://www.pinterest.com/pin/123/sent/?x=1', 302);
    }
    if (link === source) return new Response(mp4);
    assert.equal(JSON.parse(new URL(link).searchParams.get('data')).options.id, '123');
    return Response.json({ resource_response: { data: pin } });
  });
  for (const kind of ['video', 'audio']) {
    const post = await provider.download({ url: 'https://pin.it/abc', directory, kind });
    assert.equal((await post.items[0]()).kind, 'video');
  }
});

test('Pinterest HLS pairs CMAF tracks and skips video downloads for MP3', async t => {
  const directory = await temp(t);
  const base = 'https://v1.pinimg.com/videos/iht/hls/';
  const url = 'https://ru.pinterest.com/pin/791507703304456159/';
  const video = { video_list: { V_HLSV3_MOBILE: { url: base + 'master.m3u8', duration: 9800 } } };
  const pin = { id: '791507703304456159', story_pin_data: { pages: [{ blocks: [{ video }] }] } };
  const track = file => [
    '#EXTM3U', '#EXT-X-MAP:URI="' + file + '",BYTERANGE="974@0"',
    '#EXTINF:2', '#EXT-X-BYTERANGE:97377@1086', file,
    '#EXTINF:2', '#EXT-X-BYTERANGE:82018@98463', file, '#EXT-X-ENDLIST',
  ].join('\n');
  const audio = Buffer.concat([mp4, Buffer.from('audio')]);
  const files = {
    'master.m3u8': [
      '#EXTM3U', '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio1",URI="sound.m3u8"',
      '#EXT-X-STREAM-INF:RESOLUTION=360x640,AUDIO="audio1"', 'low.m3u8',
      '#EXT-X-STREAM-INF:RESOLUTION=720x1280,AUDIO="audio1"', 'best.m3u8',
      '#EXT-X-STREAM-INF:RESOLUTION=1080x1920,AUDIO="audio1"', 'large.m3u8',
    ].join('\n'),
    'best.m3u8': track('clip.cmfv'), 'sound.m3u8': track('sound.cmfa'),
    'clip.cmfv': mp4, 'sound.cmfa': audio,
  };
  const requests = [];
  const provider = new PinterestProvider(config, async (link, init) => {
    assert.equal(init.redirect, 'manual');
    if (link.includes('/resource/PinResource/')) return Response.json({ resource_response: { data: pin } });
    requests.push(link);
    return new Response(files[link.slice(base.length)]);
  });
  const load = async kind => (await provider.download({ url, directory, kind })).items[0]();
  const source = await load('video');
  assert.deepEqual(await readFile(source.path), mp4);
  assert.deepEqual(await readFile(source.audioPath), audio);
  requests.length = 0;
  const sound = await load('audio');
  assert.deepEqual(await readFile(sound.path), audio);
  assert.deepEqual(requests, ['master.m3u8', 'sound.m3u8', 'sound.cmfa'].map(file => base + file));

  files['sound.m3u8'] = track('https://example.org/other.cmfa');
  await assert.rejects(load('audio'), { code: 'MEDIA_UNAVAILABLE' });
  files['master.m3u8'] = files['master.m3u8'].replace('sound.m3u8', '//example.org/other.m3u8');
  await assert.rejects(load('video'), { code: 'MEDIA_UNAVAILABLE' });
  assert.ok(requests.every(link => link.startsWith(base)));
});

test('Pinterest photos have no audio and only use trusted media hosts', async t => {
  const directory = await temp(t);
  const orig = { url: 'https://i.pinimg.com/photo.jpg' };
  const pin = { id: '123', images: { orig } };
  const provider = new PinterestProvider(config, async link => link === orig.url ? new Response(jpeg)
    : Response.json({ resource_response: { data: pin } }));
  const args = { url: 'https://www.pinterest.com/pin/123/', directory, kind: 'video' };
  const post = await provider.download(args);
  assert.equal((await post.items[0]()).kind, 'photo');
  await assert.rejects(provider.download({ ...args, kind: 'audio' }), { code: 'NO_AUDIO' });
  orig.url = 'https://pinimg.com.example.org/photo.jpg';
  await assert.rejects(provider.download(args), { code: 'MEDIA_UNAVAILABLE' });
});

test('Pinterest rejects external redirects before following them', async () => {
  const requests = [];
  const provider = new PinterestProvider(config, async link => {
    requests.push(link);
    return Response.redirect('https://example.org/pin/123/');
  });
  await assert.rejects(provider.download({ url: 'https://pin.it/abc' }), { code: 'MEDIA_UNAVAILABLE' });
  assert.deepEqual(requests, ['https://pin.it/abc']);
});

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

test('Instagram resolves share links only to validated Instagram posts', async () => {
  const share = 'https://www.instagram.com/share/D9mEBVuQG';
  const requests = [];
  const p = instagram(embed(video), requests, () => new Response(null, {
    status: 302, headers: { location: '/reel/A_b-12/?knvt=123' }
  }));
  await p.download({ url: share + '/?tracking=1', kind: 'video' });
  assert.deepEqual(requests, [share, url + 'embed/']);
  for (const location of ['https://example.org/p/abc/', share, '/accounts/login/']) {
    const calls = [];
    const provider = instagram('', calls, () => new Response(null, { status: 302, headers: { location } }));
    await assert.rejects(provider.download({ url: share, kind: 'video' }), { code: 'INSTAGRAM_UNAVAILABLE' });
    assert.deepEqual(calls, [share]);
  }
});

test('Instagram reports copyright restrictions for a visible reel without a video URL', async () => {
  const requests = [];
  const html = embed({ is_video: true, display_url: video.display_url }, { copyright_blocked: true });
  const platform = instagram(html, requests);
  await assert.rejects(platform.download({ url: url.replace('/p/', '/reel/') + '?fqnt=abc', kind: 'video' }),
    { code: 'INSTAGRAM_COPYRIGHT_BLOCKED' });
  assert.deepEqual(requests, [url + 'embed/']);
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
