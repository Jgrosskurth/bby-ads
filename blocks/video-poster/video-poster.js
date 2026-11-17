/*
 * Video Poster
 * Click-to-play video with a poster image and an optional caption bar.
 * Based on the block-collection video block.
 */
import { createOptimizedPicture } from '../../scripts/aem.js';

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// source play icon: white 88px circle with a purple (#7026bf) triangle
const PLAY_ICON = `<svg width="88" height="88" viewBox="0 0 88 88" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
<circle cx="43.9865" cy="43.9865" r="43.9865" fill="#fff"/>
<path d="M64.3243 44.4597L33.1081 62.4824L33.1081 26.437L64.3243 44.4597Z" fill="#7026bf"/>
</svg>`;

function getVideoSource(link) {
  if (link.includes('youtube') || link.includes('youtu.be')) return 'youtube';
  if (link.includes('vimeo')) return 'vimeo';
  return 'video';
}

function getVideoTypeLabel(source) {
  const labels = { youtube: 'YouTube video', vimeo: 'Vimeo video', video: 'video' };
  return labels[source] || 'video';
}

function iframeWrapper(src, title) {
  const wrapper = document.createElement('div');
  wrapper.className = 'video-poster-embed';
  const iframe = document.createElement('iframe');
  iframe.src = src;
  iframe.title = title;
  iframe.loading = 'lazy';
  iframe.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
  iframe.allowFullscreen = true;
  wrapper.append(iframe);
  return wrapper;
}

function embedYoutube(url, autoplay, background) {
  const usp = new URLSearchParams(url.search);
  const params = new URLSearchParams({ rel: '0' });
  if (autoplay || background) {
    params.set('autoplay', autoplay ? '1' : '0');
    params.set('mute', background ? '1' : '0');
    params.set('controls', background && autoplay ? '0' : '1');
    params.set('playsinline', '1');
  }
  let vid = usp.get('v') || '';
  if (url.hostname.includes('youtu.be')) [, vid] = url.pathname.split('/');
  if (!vid && url.pathname.startsWith('/embed/')) [, , vid] = url.pathname.split('/');
  return iframeWrapper(`https://www.youtube.com/embed/${encodeURIComponent(vid)}?${params}`, 'Content from YouTube');
}

function embedVimeo(url, autoplay, background) {
  const id = url.pathname.split('/').filter(Boolean).pop();
  const params = new URLSearchParams();
  if (autoplay) params.set('autoplay', '1');
  if (background && autoplay) params.set('background', '1');
  const query = params.toString() ? `?${params}` : '';
  return iframeWrapper(`https://player.vimeo.com/video/${id}${query}`, 'Content from Vimeo');
}

function createVideoElement(src, poster) {
  const video = document.createElement('video');
  video.setAttribute('playsinline', '');
  video.preload = 'none';
  if (poster) video.poster = poster;
  const sourceEl = document.createElement('source');
  sourceEl.src = src;
  const ext = new URL(src, window.location.href).pathname.split('.').pop().toLowerCase();
  const types = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' };
  if (types[ext]) sourceEl.type = types[ext];
  video.append(sourceEl);
  return video;
}

/**
 * Starts playback after a user click: reveals the native video (with controls) or the
 * YouTube/Vimeo player, and removes the poster overlay.
 */
function playOnClick(stage, wrapper, link) {
  const video = stage.querySelector('video');
  wrapper.remove();
  if (video) {
    video.controls = true;
    video.preload = 'auto';
    video.focus({ preventScroll: true });
    video.play().catch(() => { /* playback blocked: controls stay available */ });
    return;
  }
  const url = new URL(link, window.location.href);
  const embed = getVideoSource(link) === 'youtube'
    ? embedYoutube(url, true, false)
    : embedVimeo(url, true, false);
  stage.append(embed);
}

/**
 * Autoplay variant: silent background loop, unless the user prefers reduced motion
 * (then the video stays paused with controls).
 */
function loadAutoplay(stage, link) {
  const source = getVideoSource(link);
  const play = !prefersReducedMotion.matches;
  const url = new URL(link, window.location.href);
  if (source === 'youtube') {
    stage.append(embedYoutube(url, play, true));
    return;
  }
  if (source === 'vimeo') {
    stage.append(embedVimeo(url, play, true));
    return;
  }
  const video = stage.querySelector('video') || createVideoElement(url.href);
  if (!video.isConnected) stage.prepend(video);
  video.muted = true;
  video.loop = true;
  video.preload = 'auto';
  if (play) {
    video.autoplay = true;
    video.play().catch(() => { video.controls = true; });
  } else {
    video.controls = true;
  }
}

/**
 * Authoring: a poster image, a link to the video (YouTube, Vimeo or a video file),
 * and optional caption text, in any cells/rows.
 * @param {Element} block
 */
export default function decorate(block) {
  const anchor = [...block.querySelectorAll('a[href]')].find((a) => {
    const href = a.getAttribute('href');
    return /youtu|vimeo|\.(mp4|webm|mov|m3u8)(\?|$)/i.test(href);
  }) || block.querySelector('a[href]');

  if (!anchor) {
    block.classList.add('video-poster-missing');
    return;
  }

  let placeholder = block.querySelector('picture');
  const link = anchor.href;
  anchor.closest('.button-container')?.remove();
  anchor.remove();
  if (placeholder) placeholder.remove();

  // in-copy videos (section also holds default content) follow the narrow text column
  if (block.closest('.section')?.querySelector(':scope > .default-content-wrapper')) {
    block.classList.add('inline');
  }

  // remaining text is the caption
  const caption = document.createElement('div');
  caption.className = 'video-poster-caption';
  [...block.querySelectorAll(':scope > div > div')].forEach((cell) => {
    [...cell.childNodes].forEach((node) => {
      if (node.textContent.trim()) caption.append(node);
    });
  });

  const stage = document.createElement('div');
  stage.className = 'video-poster-stage';
  block.replaceChildren(stage);
  if (caption.textContent.trim()) block.append(caption);

  if (placeholder) {
    const img = placeholder.querySelector('img');
    if (img) {
      const url = new URL(img.src, window.location.href);
      if (url.origin === window.location.origin && !/\.svg$/i.test(url.pathname)) {
        placeholder = createOptimizedPicture(img.src, img.alt, false, [{ width: '1400' }]);
      }
    }
  }

  const source = getVideoSource(link);
  const posterSrc = placeholder?.querySelector('img')?.src;
  if (source === 'video') stage.append(createVideoElement(link, posterSrc));

  const autoplay = block.classList.contains('autoplay');
  if (placeholder && !autoplay) {
    block.classList.add('placeholder');
    const wrapper = document.createElement('div');
    wrapper.className = 'video-poster-placeholder';
    wrapper.append(placeholder);

    const label = `Play ${getVideoTypeLabel(source)}`;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'video-poster-play';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.innerHTML = PLAY_ICON;
    wrapper.append(button);
    wrapper.addEventListener('click', () => playOnClick(stage, wrapper, link), { once: true });
    stage.append(wrapper);
    return;
  }

  if (!autoplay) {
    // no poster: show the player straight away, never autoplaying
    const video = stage.querySelector('video');
    if (video) {
      video.controls = true;
      video.preload = 'metadata';
    } else {
      const url = new URL(link, window.location.href);
      stage.append(source === 'youtube' ? embedYoutube(url, false, false) : embedVimeo(url, false, false));
    }
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      observer.disconnect();
      loadAutoplay(stage, link);
    }
  });
  observer.observe(block);
}
