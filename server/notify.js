export async function notifyAdmins(env, text) {
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(env.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chatId) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true })
    });
    if (!res.ok) console.warn('[notify] Telegram menolak pesan:', res.status);
    return res.ok;
  } catch (err) {
    console.warn('[notify] gagal mengirim ke Telegram:', err?.message || err);
    return false;
  }
}
