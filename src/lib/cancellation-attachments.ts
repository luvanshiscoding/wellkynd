/**
 * Client-side handling for cancellation-request photos.
 *
 * Security notes: every accepted file is re-encoded through a canvas into a
 * fresh JPEG. That means nothing from the original container (EXIF, embedded
 * scripts, polyglot payloads, SVG markup) survives — only raw decoded pixels
 * are kept. Files that the browser cannot decode as an image are rejected.
 */

export const MAX_ATTACHMENTS = 5;
export const ACCEPTED_MIME = ["image/jpeg", "image/png", "image/webp"] as const;
export const ACCEPT_ATTR = ACCEPTED_MIME.join(",");
const MAX_INPUT_BYTES = 8 * 1024 * 1024; // 8 MB per original file
const MAX_EDGE = 1400;
const QUALITY = 0.72;

export type AttachmentError = { file: string; message: string };

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file isn't a readable image."));
    };
    img.src = url;
  });
}

/** Re-encodes an image file into a compact, sanitised JPEG data URL. */
async function toSafeJpeg(file: File): Promise<string> {
  const img = await loadImage(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not process that image.");
  ctx.drawImage(img, 0, 0, w, h);
  const dataUrl = canvas.toDataURL("image/jpeg", QUALITY);
  if (!dataUrl.startsWith("data:image/jpeg;base64,")) throw new Error("Could not process that image.");
  return dataUrl;
}

export async function prepareAttachments(
  files: File[],
  existingCount: number,
): Promise<{ images: string[]; errors: AttachmentError[] }> {
  const images: string[] = [];
  const errors: AttachmentError[] = [];
  let room = MAX_ATTACHMENTS - existingCount;

  for (const file of files) {
    if (room <= 0) {
      errors.push({ file: file.name, message: `You can attach up to ${MAX_ATTACHMENTS} photos.` });
      break;
    }
    if (!(ACCEPTED_MIME as readonly string[]).includes(file.type)) {
      errors.push({ file: file.name, message: "Only JPG, PNG or WebP photos are allowed." });
      continue;
    }
    if (file.size > MAX_INPUT_BYTES) {
      errors.push({ file: file.name, message: "That photo is larger than 8 MB." });
      continue;
    }
    try {
      images.push(await toSafeJpeg(file));
      room -= 1;
    } catch (e) {
      errors.push({ file: file.name, message: (e as Error).message });
    }
  }

  return { images, errors };
}
