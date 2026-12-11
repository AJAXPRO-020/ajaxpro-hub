const endpoint = 'https://ajaxpro.fans/api/press-conferences?action=check';
const socialsEndpoint = 'https://ajaxpro.fans/api/club-tools?view=socials-match-stats-retry';

export default {
  async scheduled(_controller, env) {
    if (!env.PRESS_SCHEDULER_SECRET || env.PRESS_SCHEDULER_SECRET.length < 32) throw new Error('Scheduler secret is missing');
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.PRESS_SCHEDULER_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const call = async (url, target) => {
      const timestamp = String(Math.floor(Date.now() / 1000));
      const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${timestamp}\n${target}`)));
      const signature = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
      const response = await fetch(url, { headers: { 'x-ajaxpro-timestamp': timestamp, 'x-ajaxpro-signature': signature }, signal: AbortSignal.timeout(90_000) });
      if (!response.ok) throw new Error(`AjaxPro scheduler HTTP ${response.status}`);
      return response.json();
    };
    const results = await Promise.allSettled([
      call(endpoint, 'GET\n/api/press-conferences?action=check').then(result => {
        if (result.status === 'error') throw new Error('AjaxPro monitor reported a storage error');
      }),
      call(socialsEndpoint, 'GET\n/api/club-tools?view=socials-match-stats-retry'),
    ]);
    const failures = results.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
    if (failures.length) throw new AggregateError(failures, 'AjaxPro scheduled checks failed');
  },
  fetch() { return new Response('Not found', { status: 404 }); },
};
