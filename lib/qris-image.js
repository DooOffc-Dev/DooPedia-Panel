import QRCode from 'qrcode';
import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRAME_PATH = path.join(__dirname, '..', 'assets', 'qris-frame.png');

const rupiah = (n) => 'Rp ' + Number(n).toLocaleString('id-ID');
const xml = (s) => String(s ?? '').replace(/[<>&"']/g, c => ({
  '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;'
}[c]));

export async function buatGambarQris({ qrString, orderId, nominal, kadaluarsa, logoPath }) {
  if (!qrString || !orderId || !Number.isFinite(Number(nominal))) {
    throw new Error('Data QRIS tidak lengkap');
  }

  const qr = await QRCode.toBuffer(qrString, {
    type: 'png', width: 400, margin: 1,
    errorCorrectionLevel: 'H',
    color: { dark: '#000000', light: '#ffffff' }
  });

  const amount = rupiah(nominal);
  const expiry = xml(kadaluarsa || '-');
  const ref = xml(orderId);
  const svg = Buffer.from(`
    <svg width="720" height="1000" xmlns="http://www.w3.org/2000/svg">
      <rect x="55" y="285" width="610" height="100" rx="8" fill="#fff"/>
      <text x="130" y="360" font-family="DejaVu Sans, Arial" font-size="55" font-weight="700" fill="#17191d">${xml(amount)}</text>
      <rect x="380" y="880" width="280" height="42" fill="#fff"/>
      <text x="665" y="908" text-anchor="end" font-family="DejaVu Sans, Arial" font-size="16" font-weight="700" fill="#34383e">${expiry}</text>
      <rect x="350" y="925" width="315" height="45" fill="#fff"/>
      <text x="665" y="955" text-anchor="end" font-family="DejaVu Sans, Arial" font-size="15" font-weight="700" fill="#34383e">${ref}</text>
    </svg>
  `);

  const overlays = [
    { input: svg, top: 0, left: 0 },
    { input: qr, top: 465, left: 160 }
  ];
  const result = await sharp(FRAME_PATH).composite(overlays).png().toBuffer();
  return { buffer: result, fileName: `qris-${String(orderId).replace(/[^a-zA-Z0-9_-]/g, '')}.png` };
}
