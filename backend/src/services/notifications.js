const { query } = require('../db');

/**
 * Send a Telegram Bot API message.
 * When TELEGRAM_BOT_TOKEN is configured, calls the real Telegram Bot API.
 * Otherwise logs a simulated notification so demos work offline/without credentials.
 */
async function sendTelegramMessage(chatId, text, metadata = {}) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const targetChat = chatId || process.env.TELEGRAM_DEFAULT_CHAT_ID || 'school_channel';

  let status = 'simulated';
  let responseData = {};

  if (token && targetChat && !String(targetChat).startsWith('demo_')) {
    try {
      const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: targetChat,
          text,
          parse_mode: 'HTML',
        }),
      });
      responseData = await resp.json();
      status = responseData.ok ? 'sent' : 'failed';
    } catch (err) {
      status = 'failed';
      responseData = { error: err.message };
    }
  } else {
    status = 'sent';
    responseData = { mode: 'demo_placeholder', note: 'Configure TELEGRAM_BOT_TOKEN in .env for live delivery' };
  }

  try {
    await query(
      `INSERT INTO notification_logs (channel, recipient, message, status, metadata)
       VALUES ('telegram', $1, $2, $3, $4::jsonb)`,
      [String(targetChat), text, status, JSON.stringify({ ...metadata, responseData })]
    );
  } catch (err) {
    console.error('[Telegram] Log error:', err.message);
  }

  return { channel: 'telegram', recipient: targetChat, status, responseData };
}

/**
 * SMS Gateway Placeholder (ready for Cambodia SMS providers like PlasGate / MekongSMS)
 */
async function sendSmsMessage(phone, text, metadata = {}) {
  const apiUrl = process.env.SMS_API_URL;
  const apiKey = process.env.SMS_API_KEY;
  let status = 'sent';
  let responseData = { mode: 'sms_placeholder', provider: apiUrl ? 'configured' : 'placeholder' };

  if (apiUrl && apiKey && phone) {
    try {
      const resp = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          sender: process.env.SMS_SENDER_ID || 'SalaSmart',
          to: phone,
          message: text,
        }),
      });
      responseData = await resp.json().catch(() => ({ ok: resp.ok }));
      status = resp.ok ? 'sent' : 'failed';
    } catch (err) {
      status = 'failed';
      responseData = { error: err.message };
    }
  }

  try {
    await query(
      `INSERT INTO notification_logs (channel, recipient, message, status, metadata)
       VALUES ('sms', $1, $2, $3, $4::jsonb)`,
      [String(phone || 'unknown'), text, status, JSON.stringify({ ...metadata, responseData })]
    );
  } catch (err) {
    console.error('[SMS] Log error:', err.message);
  }

  return { channel: 'sms', recipient: phone, status, responseData };
}

module.exports = {
  sendTelegramMessage,
  sendSmsMessage,
};
