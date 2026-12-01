/** Shrinks a photo on the phone before it is sent, so uploads are quick and always fit the size limit. */
export const MAX_SIDE = 1800;
/** The server accepts images up to 2 MB: aim well below. */
export const TARGET_BYTES = 1_400_000;
export const HARD_LIMIT = 1_900_000;

/** The size that fits inside `max` on the longer side, never enlarging. */
export function fitWithin(width: number, height: number, max: number) {
  const longest = Math.max(width, height);
  if (longest <= max) return { width, height };
  const scale = max / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export type Prepared = { blob: Blob; width: number; height: number };

/**
 * Turns a chosen photo into a JPEG that fits the upload limit. The photo's own rotation is respected.
 * Browser only. Throws when the file cannot be read as an image.
 */
export async function prepareImage(file: File): Promise<Prepared> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    let size = fitWithin(bitmap.width, bitmap.height, MAX_SIDE);
    for (let attempt = 0; attempt < 5; attempt++) {
      const canvas = document.createElement("canvas");
      canvas.width = size.width;
      canvas.height = size.height;
      const context = canvas.getContext("2d");
      if (!context) throw Error("no canvas");
      context.drawImage(bitmap, 0, 0, size.width, size.height);
      const quality = attempt === 0 ? 0.86 : 0.74;
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (!blob) throw Error("could not encode");
      if (blob.size <= (attempt < 2 ? TARGET_BYTES : HARD_LIMIT) || attempt === 4) {
        if (blob.size > HARD_LIMIT) throw Error("too large");
        return { blob, width: size.width, height: size.height };
      }
      size = fitWithin(size.width, size.height, Math.round(Math.max(size.width, size.height) * 0.8));
    }
    throw Error("could not shrink");
  } finally {
    bitmap.close();
  }
}
