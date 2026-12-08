import { createHmac, timingSafeEqual } from 'node:crypto';

const maxAgeSeconds = 300;

export const verifySchedulerRequest = (request: Request, signedTarget: string, nowSeconds = Math.floor(Date.now() / 1000), secret = process.env.PRESS_SCHEDULER_SECRET) => {
  if (!secret || secret.length < 32) return false;
  const timestamp = request.headers.get('x-ajaxpro-timestamp') ?? '';
  const signature = request.headers.get('x-ajaxpro-signature') ?? '';
  if (!/^\d{10}$/.test(timestamp) || !/^[a-f0-9]{64}$/.test(signature)) return false;
  if (Math.abs(nowSeconds - Number(timestamp)) > maxAgeSeconds) return false;
  const expected = createHmac('sha256', secret).update(`${timestamp}\n${signedTarget}`).digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
};

export const verifyPressSchedulerRequest = (
  request: Request,
  nowSeconds = Math.floor(Date.now() / 1000),
  secret = process.env.PRESS_SCHEDULER_SECRET,
) => {
  const signedTarget = 'GET\n/api/press-conferences?action=check';
  const url = new URL(request.url);
  const keys = [...url.searchParams.keys()];
  const only = (key: string, value: string) => {
    const values = url.searchParams.getAll(key);
    return values.length > 0 && values.every(entry => entry === value);
  };
  const direct = url.pathname === '/api/press-conferences' && keys.every(key => key === 'action' || key === 'view')
    && only('action','check') && (!url.searchParams.has('view') || only('view','press-conferences'));
  const rewritten = url.pathname === '/api/club-tools' && keys.every(key => key === 'action' || key === 'view')
    && only('view','press-conferences') && only('action','check');
  if (request.method !== 'GET' || (!direct && !rewritten)) return false;
  return verifySchedulerRequest(request, signedTarget, nowSeconds, secret);
};

export const verifySocialsSchedulerRequest = (request: Request, nowSeconds = Math.floor(Date.now() / 1000), secret = process.env.PRESS_SCHEDULER_SECRET) => verifySchedulerRequest(request, 'GET\n/api/club-tools?view=socials-match-stats-retry', nowSeconds, secret);
