/**
 * Client-side Slip Compression (WebP <= 1280px) & SHA-256 Duplicate Hash Helper
 * Prepares payment slips for upload into the private Supabase Storage bucket 'payment-slips'.
 */

/**
 * Computes SHA-256 hex digest of a File or Blob for exact duplicate slip detection.
 */
export async function computeFileSha256(file) {
  if (!file || typeof crypto === 'undefined' || !crypto.subtle) return '';
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Resizes image to max 1,280px width and encodes as WebP (quality 0.8).
 * Falls back cleanly to original file if browser canvas encoding is unavailable.
 */
export async function compressSlipImageToWebP(file, { maxWidth = 1280, quality = 0.8 } = {}) {
  if (!file || typeof window === 'undefined') return file;
  if (!file.type || !file.type.startsWith('image/')) return file;

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      try {
        URL.revokeObjectURL(objectUrl);
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);

        canvas.toBlob(
          (blob) => {
            if (!blob || blob.size >= file.size) {
              resolve(file);
              return;
            }
            const baseName = (file.name || 'slip').replace(/\.[^.]+$/, '');
            resolve(new File([blob], `${baseName}.webp`, { type: 'image/webp' }));
          },
          'image/webp',
          quality
        );
      } catch (e) {
        resolve(file);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

/**
 * Compresses and uploads a payment slip to Supabase Storage private bucket 'payment-slips'.
 * Also checks transactions for an existing matching slip_hash.
 */
export async function uploadSlipToPrivateStorage(supabase, file, { category = 'general', refId = 'item' } = {}) {
  const slipHash = await computeFileSha256(file);
  const compressed = await compressSlipImageToWebP(file);
  const ext = compressed.type === 'image/webp' ? 'webp' : (compressed.type === 'image/png' ? 'png' : 'jpg');
  const safeRef = String(refId || 'item').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'item';
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const path = `${category}/${ym}/${safeRef}_${Date.now()}.${ext}`;

  let isDuplicate = false;
  if (slipHash) {
    const { data: existing } = await supabase
      .from('transactions')
      .select('id')
      .eq('slip_hash', slipHash)
      .limit(1);
    isDuplicate = Array.isArray(existing) && existing.length > 0;
  }

  const { error: uploadError } = await supabase.storage
    .from('payment-slips')
    .upload(path, compressed, {
      contentType: compressed.type || 'image/webp',
      upsert: false
    });

  if (uploadError) throw uploadError;

  return {
    slipPath: path,
    slipHash,
    isDuplicate,
    sizeBytes: compressed.size
  };
}
