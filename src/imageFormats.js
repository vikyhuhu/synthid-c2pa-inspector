export const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp,.heic,.heif,image/heic,image/heif";
export const HEIF_HELP = "This browser can’t open HEIC/HEIF. Share a JPEG or PNG from Photos (Share → Options → Most Compatible). For future photos, choose Settings → Camera → Formats → Most Compatible on iPhone.";

export function isHeif(mime = "", name = "", brand = "") {
  return /^image\/hei[cf](?:-sequence)?$/i.test(mime) || /\.hei[cf]$/i.test(name)
    || /^(?:hei[csx]|hev[cxs]|mif1|msf1)$/i.test(brand);
}

// Some WebKit versions can display HEIF in <img> even when ImageBitmap rejects it.
export async function decodeImage(file, heif = isHeif(file.type, file.name)) {
  if (heif && typeof createImageBitmap === "function") {
    try { return await createImageBitmap(file); } catch { /* Try the native image element. */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    return await new Promise((resolve, reject) => {
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(heif ? HEIF_HELP : "Could not decode image file in browser."));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
