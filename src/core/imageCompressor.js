/**
 * ShrimpMarket — ตัวช่วยบีบอัดรูปภาพตรวจรับสินค้าด้วย HTML5 Canvas และ FileReader
 * บีบอัดไฟล์ภาพขนาดใหญ่ให้เหลือในช่วงเป้าหมาย 3–5 MB (ไม่เกิน 5 MB) ก่อนอัปโหลด
 */

export const DEFAULT_MIN_TARGET_MB = 3;
export const DEFAULT_MAX_TARGET_MB = 5;
const BYTES_PER_MB = 1024 * 1024;

export function estimateDataUrlBytes(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return 0;
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export function formatFileSizeMB(bytes) {
  const num = Number(bytes || 0);
  if (!Number.isFinite(num) || num <= 0) return '0.00 MB';
  return `${(num / BYTES_PER_MB).toFixed(2)} MB`;
}

/**
 * อ่านไฟล์ด้วย FileReader แล้วบีบอัดด้วย HTML5 Canvas ให้เหลือไม่เกิน maxTargetMB (เป้าหมาย 3–5 MB)
 */
export function compressImageFile(
  file,
  { minTargetMB = DEFAULT_MIN_TARGET_MB, maxTargetMB = DEFAULT_MAX_TARGET_MB, maxDimension = 2400 } = {}
) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('ไม่พบไฟล์รูปภาพ'));
      return;
    }
    if (typeof FileReader === 'undefined' || typeof document === 'undefined') {
      reject(new Error('เบราว์เซอร์ไม่รองรับ FileReader หรือ HTML5 Canvas'));
      return;
    }

    const originalSizeBytes = Number(file.size || 0);
    const maxBytes = maxTargetMB * BYTES_PER_MB;
    const minBytes = minTargetMB * BYTES_PER_MB;

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      if (!rawDataUrl.startsWith('data:image/')) {
        reject(new Error('กรุณาเลือกไฟล์รูปภาพ (JPG, PNG, WebP) เท่านั้น'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('ไม่สามารถโหลดรูปภาพเพื่อบีบอัดได้'));
      img.onload = () => {
        let width = img.naturalWidth || img.width || 1280;
        let height = img.naturalHeight || img.height || 720;

        // หากไฟล์ต้นฉบับไม่เกิน 5 MB อยู่แล้ว คืนค่าพร้อมขนาดจริง
        if (originalSizeBytes > 0 && originalSizeBytes <= maxBytes) {
          resolve({
            ok: true,
            dataUrl: rawDataUrl,
            originalSizeBytes,
            compressedSizeBytes: originalSizeBytes,
            originalSizeMB: formatFileSizeMB(originalSizeBytes),
            compressedSizeMB: formatFileSizeMB(originalSizeBytes),
            width,
            height,
            wasCompressed: false,
            targetBand: `${minTargetMB}–${maxTargetMB} MB`,
          });
          return;
        }

        // ปรับขนาดภาพถ้ากว้างหรือสูงเกิน maxDimension
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            ok: true,
            dataUrl: rawDataUrl,
            originalSizeBytes,
            compressedSizeBytes: originalSizeBytes,
            originalSizeMB: formatFileSizeMB(originalSizeBytes),
            compressedSizeMB: formatFileSizeMB(originalSizeBytes),
            width,
            height,
            wasCompressed: false,
            targetBand: `${minTargetMB}–${maxTargetMB} MB`,
          });
          return;
        }

        let currentW = width;
        let currentH = height;
        let quality = 0.92;
        let outputUrl = rawDataUrl;
        let outputBytes = originalSizeBytes;

        // วนปรับ quality และขนาดบน HTML5 Canvas จนขนาดอยู่ในช่วง <= 5 MB (พยายามคงความคมชัดช่วง 3–5 MB)
        for (let attempt = 0; attempt < 10; attempt++) {
          canvas.width = currentW;
          canvas.height = currentH;
          ctx.clearRect(0, 0, currentW, currentH);
          ctx.drawImage(img, 0, 0, currentW, currentH);

          outputUrl = canvas.toDataURL('image/jpeg', quality);
          outputBytes = estimateDataUrlBytes(outputUrl);

          if (outputBytes <= maxBytes && outputBytes >= minBytes) {
            break;
          }
          if (outputBytes <= maxBytes) {
            break;
          }

          if (quality > 0.56) {
            quality = Math.max(0.5, Number((quality - 0.1).toFixed(2)));
          } else {
            currentW = Math.max(640, Math.round(currentW * 0.85));
            currentH = Math.max(480, Math.round(currentH * 0.85));
          }
        }

        resolve({
          ok: true,
          dataUrl: outputUrl,
          originalSizeBytes,
          compressedSizeBytes: outputBytes,
          originalSizeMB: formatFileSizeMB(originalSizeBytes),
          compressedSizeMB: formatFileSizeMB(outputBytes),
          width: currentW,
          height: currentH,
          wasCompressed: true,
          targetBand: `${minTargetMB}–${maxTargetMB} MB`,
        });
      };
      img.src = rawDataUrl;
    };

    reader.readAsDataURL(file);
  });
}
