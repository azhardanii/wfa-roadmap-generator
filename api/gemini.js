import { handleGeminiHttp } from '../server/geminiHandler.js';

export default async function handler(req, res) {
  return handleGeminiHttp(req, res, process.env);
}
