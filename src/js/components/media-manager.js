// Photos (max 3) and videos (max 2, each <= 60 s). Add, delete, add another.
//  - Files are sniffed by their real bytes (not the file extension).
//  - Photos are re-encoded in the browser (max 1600px JPEG): this strips EXIF/GPS location data and shrinks uploads.
//  - Video length is measured in the browser before upload; the backend MUST re-check (see docs/SECURITY.md).
import { h, icon, uid, fmtTime } from '../utils.js';
import { CONFIG } from '../config.js';
import { api } from '../api.js';
import { toast, openModal, confirmDialog, friendlyError } from '../ui.js';

class UserError extends Error {}
const L = CONFIG.LIMITS;

async function sniffType(file) {
  const b = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const s = (i, n) => String.fromCharCode(...b.slice(i, i + n));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image';
  if (b[0] === 0x89 && s(1, 3) === 'PNG') return 'image';
  if (s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP') return 'image';
  if (s(4, 4) === 'ftyp') return /^(hei|mif1|msf1)/.test(s(8, 4)) ? 'heic' : 'video';
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'video';
  return 'unknown';
}

async function decodeImage(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* try fallback */ }
  try { return await createImageBitmap(file); } catch { throw new UserError('That photo could not be read. Please choose another one.'); }
}

async function processImage(file) {
  const bmp = await decodeImage(file);
  const scale = Math.min(1, L.IMAGE_MAX_EDGE / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale)), hgt = Math.max(1, Math.round(bmp.height * scale));
  const c = document.createElement('canvas');
  c.width = w; c.height = hgt;
  c.getContext('2d').drawImage(bmp, 0, 0, w, hgt);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
  const t = document.createElement('canvas');
  const ts = Math.min(1, 480 / Math.max(w, hgt));
  t.width = Math.round(w * ts); t.height = Math.round(hgt * ts);
  t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
  bmp.close?.();
  if (!blob) throw new UserError('That photo could not be processed. Please try another.');
  // A tiny copy for people who have not matched: too small to recover the face from.
  const b = document.createElement('canvas');
  b.width = Math.max(1, Math.round((12 * w) / Math.max(w, hgt))); b.height = Math.max(1, Math.round((12 * hgt) / Math.max(w, hgt)));
  b.getContext('2d').drawImage(c, 0, 0, b.width, b.height);
  return { file: new File([blob], 'photo.jpg', { type: 'image/jpeg' }), width: w, height: hgt, thumb: t.toDataURL('image/jpeg', 0.7), blur: b.toDataURL('image/jpeg', 0.6) };
}

async function inspectVideo(file) {
  const url = URL.createObjectURL(file);
  const v = document.createElement('video');
  v.preload = 'metadata'; v.muted = true; v.playsInline = true; v.src = url;
  try {
    await new Promise((res, rej) => {
      v.onloadedmetadata = res;
      v.onerror = () => rej(new UserError('This video format is not supported by your browser. Please use an MP4 (H.264) video.'));
      setTimeout(() => rej(new UserError('That video took too long to read. Try a shorter or smaller one.')), 12000);
    });
    if (!Number.isFinite(v.duration) || v.duration <= 0) throw new UserError('Could not read the length of that video.');
    let poster = '';
    try {
      v.currentTime = Math.min(0.5, v.duration / 2);
      await new Promise((r) => { v.onseeked = r; setTimeout(r, 2500); });
      const c = document.createElement('canvas');
      const s = Math.min(1, 360 / Math.max(v.videoWidth, v.videoHeight, 1));
      c.width = Math.round(v.videoWidth * s) || 270; c.height = Math.round(v.videoHeight * s) || 360;
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      poster = c.toDataURL('image/jpeg', 0.7);
    } catch { /* poster is optional */ }
    return { duration: v.duration, url, poster, width: v.videoWidth, height: v.videoHeight };
  } catch (e) { URL.revokeObjectURL(url); throw e; }
}

export function mediaManager({ media = [], onChange } = {}) {
  let items = [...media];
  const uploads = new Map();
  const imgInput = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', class: 'sr-only', tabindex: '-1', 'aria-hidden': 'true' });
  const vidInput = h('input', { type: 'file', accept: 'video/mp4,video/quicktime,video/webm', class: 'sr-only', tabindex: '-1', 'aria-hidden': 'true' });
  const photoGrid = h('div', { class: 'media-grid' });
  const videoGrid = h('div', { class: 'media-grid two' });
  const photoCount = h('span', { class: 'muted small' });
  const videoCount = h('span', { class: 'muted small' });

  imgInput.addEventListener('change', () => { const f = imgInput.files[0]; imgInput.value = ''; if (f) add('image', f); });
  vidInput.addEventListener('change', () => { const f = vidInput.files[0]; vidInput.value = ''; if (f) add('video', f); });

  const count = (kind) => items.filter((i) => i.kind === kind).length + [...uploads.values()].filter((u) => u.kind === kind).length;

  function emptySlot(kind) {
    return h('div', { class: 'slot' }, h('button', { type: 'button', class: 'slot-add', 'aria-label': kind === 'image' ? 'Add a photo' : 'Add a video', onClick: () => (kind === 'image' ? imgInput : vidInput).click() },
      icon(kind === 'image' ? 'image' : 'video', 26), h('span', kind === 'image' ? 'Add photo' : 'Add video'), kind === 'video' ? h('small', { class: 'muted' }, 'up to 1 min') : null));
  }
  function filledSlot(it) {
    const src = it.kind === 'image' ? it.thumbUrl || it.url : it.posterUrl;
    return h('div', { class: 'slot filled' },
      src ? (it.kind === 'image'
        ? h('button', { type: 'button', class: 'slot-preview', 'aria-label': 'View photo', onClick: () => viewPhoto(it) }, h('img', { class: 'm', src, alt: 'Your photo', loading: 'lazy', decoding: 'async' }))
        : h('img', { class: 'm', src, alt: 'Your video thumbnail', loading: 'lazy', decoding: 'async' })) : h('div', { class: 'muted small' }, 'Video'),
      it.kind === 'video' ? h('button', { type: 'button', class: 'slot-play', 'aria-label': 'Play video', onClick: () => playVideo(it) }, icon('play', 34)) : null,
      it.kind === 'video' && it.durationSec ? h('span', { class: 'slot-dur' }, fmtTime(it.durationSec)) : null,
      it.status && it.status !== 'approved' ? h('span', { class: 'badge warn' }, it.status === 'rejected' ? 'Rejected' : 'In review') : null,
      h('button', { type: 'button', class: 'slot-del', 'aria-label': `Delete this ${it.kind === 'image' ? 'photo' : 'video'}`, onClick: () => remove(it) }, icon('trash', 16)));
  }
  function uploadingSlot(u) {
    u.barEl = h('i', { style: { width: `${Math.round(u.progress * 100)}%` } });
    return h('div', { class: 'slot' }, h('div', { class: 'slot-prog' }, h('span', u.label), h('div', { class: 'bar' }, u.barEl)));
  }

  function render() {
    for (const [kind, grid, max, counter] of [['image', photoGrid, L.MAX_IMAGES, photoCount], ['video', videoGrid, L.MAX_VIDEOS, videoCount]]) {
      const filled = items.filter((i) => i.kind === kind).map(filledSlot);
      const busy = [...uploads.values()].filter((u) => u.kind === kind).map(uploadingSlot);
      const slots = [...filled, ...busy];
      while (slots.length < max) slots.push(emptySlot(kind));
      grid.replaceChildren(...slots);
      counter.textContent = `${items.filter((i) => i.kind === kind).length}/${max}`;
    }
  }

  async function add(kind, file) {
    if (count(kind) >= (kind === 'image' ? L.MAX_IMAGES : L.MAX_VIDEOS)) { toast(`You have reached the limit. Delete one first.`, { type: 'error' }); return; }
    const key = uid();
    let localUrl = '';
    try {
      const sniff = await sniffType(file);
      if (sniff === 'heic') throw new UserError('HEIC/HEIF photos are not supported. Please choose a JPG or PNG photo.');
      let upFile = file; let meta;
      if (kind === 'image') {
        if (sniff !== 'image') throw new UserError('Please choose a JPG, PNG or WebP photo.');
        if (file.size > L.IMAGE_INPUT_MAX_MB * 1048576) throw new UserError(`That photo is larger than ${L.IMAGE_INPUT_MAX_MB} MB.`);
        uploads.set(key, { kind, progress: 0, label: 'Preparing…' }); render();
        const p = await processImage(file);
        upFile = p.file; meta = { kind, width: p.width, height: p.height, previewUrl: p.thumb, blurUrl: p.blur };
      } else {
        if (sniff !== 'video') throw new UserError('Please choose an MP4, MOV or WebM video.');
        if (file.size > L.VIDEO_MAX_MB * 1048576) throw new UserError(`That video is larger than ${L.VIDEO_MAX_MB} MB. Try a shorter clip or lower quality.`);
        uploads.set(key, { kind, progress: 0, label: 'Checking video…' }); render();
        const v = await inspectVideo(file);
        localUrl = v.url;
        if (v.duration > L.VIDEO_MAX_SECONDS + 0.5) throw new UserError(`That video is ${Math.round(v.duration)} seconds long. Videos can be at most 1 minute.`);
        if (!file.type) upFile = new File([file], 'video', { type: /webm/i.test(file.name) ? 'video/webm' : 'video/mp4' });
        meta = { kind, durationSec: Math.round(v.duration * 10) / 10, width: v.width, height: v.height, posterUrl: v.poster, previewUrl: v.url };
      }
      const u = uploads.get(key); u.label = 'Uploading…'; render();
      const { item } = await api.me.media.upload(upFile, meta, (p) => { u.progress = p; if (u.barEl) u.barEl.style.width = `${Math.round(p * 100)}%`; });
      items.push(item);
      if (localUrl) { URL.revokeObjectURL(localUrl); localUrl = ''; }
      toast(kind === 'image' ? 'Photo added.' : 'Video added.', { type: 'success' });
    } catch (e) {
      if (localUrl) URL.revokeObjectURL(localUrl);
      toast(e instanceof UserError ? e.message : friendlyError(e), { type: 'error' });
    } finally {
      uploads.delete(key); render(); onChange?.(items);
    }
  }

  async function remove(it) {
    const ok = await confirmDialog({ title: `Delete this ${it.kind === 'image' ? 'photo' : 'video'}?`, message: 'It will be removed from your profile right away. You can add another one afterwards.', confirmText: 'Delete', danger: true });
    if (!ok) return;
    try {
      await api.me.media.remove(it.id);
      items = items.filter((x) => x.id !== it.id);
      render(); onChange?.(items);
      toast('Deleted.', { type: 'success' });
    } catch (e) { toast(friendlyError(e), { type: 'error' }); }
  }

  function viewPhoto(it) {
    openModal({ title: 'Your photo', className: 'photo-modal', content: h('img', { src: it.url || it.thumbUrl, alt: 'Your profile photo', decoding: 'async' }) });
  }

  function playVideo(it) {
    openModal({ title: 'Your video', className: 'video-modal', content: it.url
      ? h('video', { src: it.url, controls: true, playsinline: true, preload: 'metadata', autoplay: true })
      : h('p', { class: 'muted' }, 'This preview is not available in demo mode after a page reload. In live mode your video plays from your server.') });
  }

  render();
  const el = h('div', null,
    h('div', { class: 'row between' }, h('h3', { class: 'mb0' }, 'Photos'), photoCount),
    h('p', { class: 'hint' }, 'Up to 3 clear photos. JPG, PNG or WebP. Location data is removed automatically.'), photoGrid,
    h('div', { class: 'row between mt-lg' }, h('h3', { class: 'mb0' }, 'Videos'), videoCount),
    h('p', { class: 'hint' }, 'Up to 2 short videos, each 1 minute or less. MP4, MOV or WebM.'), videoGrid, imgInput, vidInput);
  return { el, get items() { return items; } };
}
