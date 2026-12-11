import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

const DEFAULT_ADMIN_EMAIL = 'r.rakesh2001k@gmail.com';

function getAllowedAdminEmails(): Set<string> {
  const configured = process.env.ADMIN_EMAILS?.split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

  if (configured && configured.length > 0) {
    return new Set(configured);
  }
  return new Set([DEFAULT_ADMIN_EMAIL]);
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty token' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email =
      typeof decoded.email === 'string'
        ? decoded.email.trim().toLowerCase()
        : '';
    const isEmailVerified = decoded.email_verified === true;
    const allowedAdmins = getAllowedAdminEmails();

    if (!email || !isEmailVerified || !allowedAdmins.has(email)) {
      res.status(403).json({
        error: email
          ? `Access denied: ${email} is not authorized for administrator access.`
          : 'Access denied: A verified administrator Google account is required.',
        code: 'FORBIDDEN_ADMIN_ONLY',
      });
      return;
    }

    req.user = decoded;
    next();
    return;
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid token' });
    return;
  }
};

export const requireStorefrontKey = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const configuredKey = process.env.STOREFRONT_API_KEY?.trim();
  if (!configuredKey) {
    res.status(503).json({
      error:
        'Storefront API is unavailable: STOREFRONT_API_KEY is not configured on the server.',
    });
    return;
  }

  const providedKey = req.header('x-storefront-key')?.trim() ?? '';
  if (!providedKey) {
    res.status(401).json({
      error: 'Unauthorized: Missing x-storefront-key header.',
    });
    return;
  }

  const expectedBuf = Buffer.from(configuredKey, 'utf8');
  const providedBuf = Buffer.from(providedKey, 'utf8');

  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    res.status(401).json({
      error: 'Unauthorized: Invalid x-storefront-key header.',
    });
    return;
  }

  next();
};
