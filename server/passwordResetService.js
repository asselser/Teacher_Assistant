// PasswordResetService (CRC): one-time, 30-minute reset links (FR-23) and setting a new
// password with them (FR-24). Only SHA-256 hashes of the links' tokens are stored.
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { prisma } from './prisma.js';
import { RequestError } from './http.js';
import { sendPasswordResetEmail } from './mailer.js';
import { bcryptCost } from './authService.js';

const resetLinkLifetimeMs = 30 * 60 * 1000;
// A new link is not sent if the previous one is younger than this, to stop email flooding.
const resendIntervalMs = 60 * 1000;

function hashResetToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function resetLink(token) {
  const appUrl = (process.env.APP_URL || 'http://localhost:5173').replace(/\/+$/, '');
  return `${appUrl}/#reset=${token}`;
}

// Always resolves the same way, so the response never reveals whether the email is registered.
export async function requestPasswordReset({ email, language }) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isActive) return;

  const now = Date.now();
  const latest = await prisma.passwordResetToken.findFirst({ where: { userId: user.id }, orderBy: { createdAt: 'desc' } });
  if (latest && now - latest.createdAt.getTime() < resendIntervalMs) return;

  const token = randomBytes(32).toString('base64url');
  // Only the newest link works: older unused links are spent when a new one is issued.
  await prisma.$transaction([
    prisma.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date(now) } }),
    prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash: hashResetToken(token), expiresAt: new Date(now + resetLinkLifetimeMs) }
    })
  ]);

  // Not awaited: a slow mail server must not make known emails answer slower than unknown ones.
  sendPasswordResetEmail({ to: user.email, firstName: user.firstName, link: resetLink(token), language })
    .catch((error) => console.error('Password reset email failed:', error));
}

export async function resetPassword({ token, password }) {
  const now = new Date();
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashResetToken(token) },
    include: { user: true }
  });
  if (!record || record.usedAt || record.expiresAt <= now || !record.user.isActive) {
    throw new RequestError(400, 'resetLinkInvalid');
  }

  const passwordHash = await bcrypt.hash(password, bcryptCost);
  await prisma.$transaction(async (transaction) => {
    // The conditional update fails if a parallel request already used this link.
    const { count } = await transaction.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: now }
    });
    if (count !== 1) throw new RequestError(400, 'resetLinkInvalid');

    await transaction.user.update({
      where: { id: record.userId },
      data: { passwordHash, failedLoginAttempts: 0, lastFailedLoginAt: null, lockedUntil: null }
    });
    // Signing out everywhere: whoever knew the old password loses their sessions.
    await transaction.refreshToken.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: now } });
  });
}
