const jwt = require('jsonwebtoken');
const { query } = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'sala-smart-cambodia-super-secret-jwt-key';

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!token) {
      return res.status(401).json({
        error: 'Authentication required',
        error_kh: 'សូមចូលគណនីជាមុនសិន',
      });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    const result = await query(
      `SELECT id, username, phone, email, role, full_name_kh, full_name_en, avatar_url, telegram_chat_id, active_session_id, preferred_lang, is_active
       FROM users WHERE id = $1`,
      [decoded.userId]
    );

    if (!result.rows.length || !result.rows[0].is_active) {
      return res.status(401).json({
        error: 'Account not found or inactive',
        error_kh: 'គណនីមិនត្រូវបានរកឃើញ ឬត្រូវបានផ្អាក',
      });
    }

    const user = result.rows[0];

    // Enforce single-device session (especially important for student anti-cheating)
    if (decoded.sessionId && user.active_session_id && user.active_session_id !== decoded.sessionId) {
      return res.status(401).json({
        code: 'SESSION_REPLACED',
        error: 'Logged in from another device. Please log in again.',
        error_kh: 'គណនីនេះត្រូវបានចូលប្រើពីឧបករណ៍ផ្សេង។ សូមចូលម្តងទៀត។',
      });
    }

    req.user = user;
    req.sessionId = decoded.sessionId;
    next();
  } catch (err) {
    return res.status(401).json({
      error: 'Invalid or expired session',
      error_kh: 'សម័យប្រើប្រាស់ផុតកំណត់ សូមចូលម្តងទៀត',
    });
  }
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'You do not have permission for this action',
        error_kh: 'អ្នកមិនមានសិទ្ធិធ្វើសកម្មភាពនេះទេ',
      });
    }
    next();
  };
}

module.exports = {
  signToken,
  authenticate,
  authorize,
  JWT_SECRET,
};
