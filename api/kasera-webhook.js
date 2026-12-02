import crypto from 'node:crypto';

export const config = {
  api: { bodyParser: false }
};

async function readRawBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

function verifikasiWebhook(rawBody, signatureHeader, secret) {
  if (!Buffer.isBuffer(rawBody) || !signatureHeader || !secret) return false;

  const parts = signatureHeader.split(',');
  const timePart = parts.find(p => p.startsWith('t='));
  if (!timePart) return false;

  const timestamp = Number(timePart.slice(2));
  if (!Number.isFinite(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > 300) return false;

  const expected = crypto.createHmac('sha256', secret)
    .update(`${timestamp}.`)
    .update(rawBody)
    .digest('hex');

  return parts.filter(p => p.startsWith('v1=')).some(part => {
    const signature = part.slice(3);
    if (!/^[a-f0-9]{64}$/i.test(signature)) return false;
    const actualBuffer = Buffer.from(signature, 'hex');
    const expectedBuffer = Buffer.from(expected, 'hex');
    return actualBuffer.length === expectedBuffer.length &&
      crypto.timingSafeEqual(actualBuffer, expectedBuffer);
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const secret = process.env.KASERA_WEBHOOK_SECRET;
  if (!secret) {
    return res.status(503).json({ success: false, error: 'Webhook belum dikonfigurasi' });
  }

  let rawBody;
  try {
    rawBody = await readRawBody(req);
  } catch {
    return res.status(400).json({ success: false, error: 'Body tidak valid' });
  }

  const signature = req.headers['kasera-signature-v1'];
  if (!verifikasiWebhook(rawBody, signature, secret)) {
    return res.status(401).json({ success: false, error: 'Signature tidak valid' });
  }

  let event;
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return res.status(400).json({ success: false, error: 'JSON tidak valid' });
  }

  // Endpoint sudah menerima dan memverifikasi webhook. Pemrosesan order/
  // provisioning perlu storage order permanen agar event tidak diproses ganda.
  console.log('[Kasera webhook verified]', {
    event: event?.type || event?.event || 'unknown',
    external_id: event?.data?.external_id || event?.external_id || null
  });

  return res.status(200).json({ success: true, received: true });
}
