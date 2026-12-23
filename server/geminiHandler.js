const DEFAULT_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.1-flash-lite'
];

/**
 * Extracts non-thought text output cleanly from Gemini generateContent JSON.
 */
function extractCandidateText(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';

  const nonThought = parts.filter((p) => !p?.thought && typeof p?.text === 'string');
  if (nonThought.length > 0) {
    return nonThought.map((p) => p.text).join('\n').trim();
  }

  return parts
    .map((p) => (typeof p?.text === 'string' ? p.text : ''))
    .filter(Boolean)
    .join('\n')
    .trim();
}

/**
 * Builds the strict 8-step fallback sequence:
 * For each model in [m1, m2, m3, m4]: try primary key first, then backup key.
 */
export function buildAttemptChain(env = process.env) {
  const primaryKey = (env.GEMINI_API_KEY_PRIMARY || '').trim();
  const backupKey = (env.GEMINI_API_KEY_BACKUP || '').trim();
  const models = (env.GEMINI_MODELS || '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);

  const modelList = models.length > 0 ? models : DEFAULT_MODELS;
  const attempts = [];

  for (const model of modelList) {
    if (primaryKey) attempts.push({ key: primaryKey, keySlot: 'utama', model });
    if (backupKey) attempts.push({ key: backupKey, keySlot: 'backup', model });
  }

  return attempts;
}

/**
 * Executes a Gemini generation request across the configured key+model fallback chain.
 */
const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGES = 6;
const MAX_IMAGE_BASE64_TOTAL = 8 * 1024 * 1024;

/**
 * Validates optional inline images: [{ mimeType, data (base64, no data: prefix) }]
 */
function buildImageParts(images) {
  if (!images) return [];
  if (!Array.isArray(images)) {
    const err = new Error('Format gambar tidak valid.');
    err.statusCode = 400;
    throw err;
  }
  if (images.length > MAX_IMAGES) {
    const err = new Error(`Maksimal ${MAX_IMAGES} gambar per permintaan.`);
    err.statusCode = 400;
    throw err;
  }
  let total = 0;
  return images.map((img) => {
    const mimeType = String(img?.mimeType || '').toLowerCase();
    const data = String(img?.data || '').replace(/^data:[^;]+;base64,/, '');
    if (!ALLOWED_IMAGE_MIME.has(mimeType) || !data) {
      const err = new Error('Gambar harus berformat JPEG, PNG, atau WEBP.');
      err.statusCode = 400;
      throw err;
    }
    total += data.length;
    if (total > MAX_IMAGE_BASE64_TOTAL) {
      const err = new Error('Total ukuran gambar terlalu besar (maks 8 MB).');
      err.statusCode = 413;
      throw err;
    }
    return { inlineData: { mimeType, data } };
  });
}

export async function executeGeminiFallback({ prompt, temperature = 0.4, responseMimeType = 'application/json', images }, env = process.env) {
  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    const err = new Error('Prompt tidak boleh kosong.');
    err.statusCode = 400;
    throw err;
  }

  const imageParts = buildImageParts(images);
  const attempts = buildAttemptChain(env);
  if (attempts.length === 0) {
    const err = new Error('Kredensial AI belum dikonfigurasi pada file .env server.');
    err.statusCode = 500;
    throw err;
  }

  let lastError = null;
  const usage = { input: 0, output: 0, attempts: 0 };

  for (const { key, keySlot, model } of attempts) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const payload = {
        contents: [
          {
            role: 'user',
            parts: [...imageParts, { text: prompt }]
          }
        ],
        generationConfig: {
          responseMimeType,
          temperature
        }
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        const msg = errData?.error?.message || `HTTP ${response.status}`;
        console.warn(`[Gemini Fallback] ${model} (key ${keySlot}) gagal (${response.status}): ${msg}`);
        lastError = new Error(`${model} (key ${keySlot}): ${msg}`);
        continue;
      }

      const data = await response.json();
      const meta = data?.usageMetadata || {};
      usage.input += Number(meta.promptTokenCount) || 0;
      usage.output += (Number(meta.candidatesTokenCount) || 0) + (Number(meta.thoughtsTokenCount) || 0);
      usage.attempts += 1;
      const text = extractCandidateText(data);

      if (!text) {
        console.warn(`[Gemini Fallback] ${model} (key ${keySlot}) mengembalikan respons kosong.`);
        lastError = new Error(`${model} (key ${keySlot}): Respons kosong.`);
        continue;
      }

      if (responseMimeType === 'application/json') {
        const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
        const jsonCandidate = cleaned.match(/\{[\s\S]*\}/)?.[0] || cleaned;
        try {
          JSON.parse(jsonCandidate);
        } catch {
          console.warn(`[Gemini Fallback] ${model} (key ${keySlot}) mengembalikan JSON tidak valid.`);
          lastError = new Error(`${model} (key ${keySlot}): Format JSON tidak valid.`);
          continue;
        }
      }

      return { text, modelUsed: model, keySlot, usage };
    } catch (err) {
      console.warn(`[Gemini Fallback] Error pada ${model} (key ${keySlot}):`, err?.message || err);
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }

  const finalErr = new Error(
    `Semua kombinasi model & kunci AI gagal merespons. ${lastError?.message || 'Silakan coba beberapa saat lagi.'}`
  );
  finalErr.statusCode = 502;
  finalErr.usage = usage;
  throw finalErr;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    if (req.body && typeof req.body === 'object') {
      resolve(req.body);
      return;
    }
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 10 * 1024 * 1024) {
        reject(new Error('Payload terlalu besar.'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Format JSON request tidak valid.'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

/**
 * Connect/Node HTTP handler for POST /api/gemini
 */
export async function handleGeminiHttp(req, res, env = process.env) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const result = await executeGeminiFallback(body, env);
    sendJson(res, 200, result);
  } catch (err) {
    const status = err?.statusCode || 500;
    sendJson(res, status, { error: err?.message || 'Gagal memproses permintaan AI.' });
  }
}
