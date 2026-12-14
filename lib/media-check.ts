/**
 * Checks an uploaded file before a background uses it: that it is the
 * kind the media type asks for, that this browser can decode it, and that
 * it fits in a WebGL texture. Every media background draws its source as
 * one texture, so anything past the GPU's limit would render blank.
 */

type MediaType = "image" | "video";

export type MediaCheck =
  | { ok: true; url: string }
  | { ok: false; title: string; description: string };

const VIDEO_TIMEOUT_MS = 10_000;

let maxTextureSize: number | null = null;

function getMaxTextureSize() {
  if (maxTextureSize !== null) return maxTextureSize;
  const gl = document.createElement("canvas").getContext("webgl");
  // Without WebGL no background draws at all: nothing to check against
  maxTextureSize = gl ? (gl.getParameter(gl.MAX_TEXTURE_SIZE) as number) : Number.POSITIVE_INFINITY;
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return maxTextureSize;
}

const extensionOf = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toUpperCase() : null;
};

function loadImage(url: string) {
  const img = new Image();
  img.src = url;
  return img.decode().then(() => ({ width: img.naturalWidth, height: img.naturalHeight }));
}

function loadVideo(url: string) {
  return new Promise<{ width: number; height: number }>((resolve, reject) => {
    const video = document.createElement("video");
    const done = () => {
      clearTimeout(timer);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute("src");
      video.load();
    };
    const timer = setTimeout(() => {
      done();
      reject(new Error("timeout"));
    }, VIDEO_TIMEOUT_MS);
    video.onloadedmetadata = () => {
      const size = { width: video.videoWidth, height: video.videoHeight };
      done();
      resolve(size);
    };
    video.onerror = () => {
      done();
      reject(new Error("decode"));
    };
    video.preload = "metadata";
    video.muted = true;
    video.src = url;
  });
}

const fail = (title: string, description: string): MediaCheck => ({ ok: false, title, description });

export async function checkMedia(file: File, mediaType: MediaType): Promise<MediaCheck> {
  const ext = extensionOf(file.name);

  // Wrong kind. An empty type (some formats the OS doesn't know) falls
  // through to the decode, which settles it.
  const kind = file.type.split("/")[0];
  if (kind && kind !== mediaType) {
    if (kind === "image" || kind === "video") {
      return fail(
        `That's ${kind === "image" ? "an image" : "a video"}`,
        `Media Type is set to ${mediaType}. Switch it to ${kind} to use “${file.name}”.`,
      );
    }
    return fail("Unsupported file", `“${file.name}” isn't ${mediaType === "image" ? "an image" : "a video"}.`);
  }

  const url = URL.createObjectURL(file);
  let size: { width: number; height: number };
  try {
    size = mediaType === "image" ? await loadImage(url) : await loadVideo(url);
  } catch {
    URL.revokeObjectURL(url);
    return mediaType === "image"
      ? fail(
          "Unsupported image",
          `This browser can't display ${ext ? `${ext} files` : "this file"}. Use JPEG, PNG, WebP or AVIF.`,
        )
      : fail(
          "Unsupported video",
          `This browser can't play ${ext ? `${ext} files` : "this file"}. Use MP4 (H.264) or WebM.`,
        );
  }

  // Decoded but nothing to draw: an SVG without its own size, or a video
  // with only an audio track
  if (!size.width || !size.height) {
    URL.revokeObjectURL(url);
    return mediaType === "image"
      ? fail("Unsupported image", `“${file.name}” has no size of its own. Export it with a width and height.`)
      : fail("Unsupported video", `“${file.name}” has no picture, only sound.`);
  }

  const max = getMaxTextureSize();
  if (size.width > max || size.height > max) {
    URL.revokeObjectURL(url);
    return fail(
      `${mediaType === "image" ? "Image" : "Video"} too large`,
      `${size.width}×${size.height} is over this device's ${max}px limit. Use one at most ${max}px on each side.`,
    );
  }

  return { ok: true, url };
}
