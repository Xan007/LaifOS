// Only relay Android Dropbox flows. The native app checks the exact state and holds the verifier.
export function androidReturn(query: URLSearchParams) {
  const states = query.getAll('state');
  if (states.length !== 1 || !/^android-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(states[0])) return;
  const codes = query.getAll('code');
  const errors = query.getAll('error');
  const target = new URL('laifos://oauth/callback');
  target.searchParams.set('state', states[0]);
  if (errors.length === 1 && !codes.length) target.searchParams.set('error', 'denied');
  else if (!errors.length && codes.length === 1 && /^[a-zA-Z0-9._~-]{1,8192}$/.test(codes[0]))
    target.searchParams.set('code', codes[0]);
  else return;
  return target.href;
}
