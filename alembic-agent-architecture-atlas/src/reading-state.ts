// URL 保存可分享的条件和选择。位置只属于当前阅读项，不把临时数据写入图谱或历史快照。
export function paramsOf(hash = location.hash) {
  const i = hash.indexOf('?');
  return new URLSearchParams(i < 0 ? '' : hash.slice(i + 1));
}
const local = (s: string) =>
  /^#\/(?:doc\/[a-z0-9-]+|flows(?:\/[a-z0-9-]+){0,3}|files(?:\/[^?#]*)?|scenarios|home|health)(?:\?[^#]*)?$/iu.test(
    s,
  );
export function returnRoute(hash: string) {
  const back = paramsOf(hash).get('back');
  return back && local(back) && !paramsOf(back).has('back') ? back : undefined;
}
export function update(hash: string, values: Record<string, string | undefined>) {
  const params = paramsOf(hash);
  for (const [key, value] of Object.entries(values)) {
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
  }
  return hash.split('?')[0] + (params.size ? `?${params}` : '');
}
export function withReturn(dest: string, source: string) {
  if (!local(source) || !local(dest)) {
    return dest;
  }
  return update(dest, { back: update(source, { back: undefined }) });
}
export function replaceReading(patch: Record<string, string | undefined>, base?: string) {
  const hash = update(
    base ? update(location.hash, {}).replace(/^[^?]+/u, base) : location.hash,
    patch,
  );
  history.replaceState({ ...history.state, atlas: hash, y: Math.round(scrollY) }, '', hash);
}
export function rememberPosition() {
  history.replaceState({ ...history.state, atlas: location.hash, y: Math.round(scrollY) }, '');
}
export function readingDestination(hash: string) {
  rememberPosition();
  return withReturn(hash, update(location.hash, { at: String(Math.round(scrollY)) }));
}
export function resumeReading() {
  const saved = history.state?.atlas === location.hash ? history.state?.y : undefined;
  const top = saved ?? paramsOf().get('at');
  if (top !== null && top !== undefined && Number.isFinite(+top)) {
    window.scrollTo({ top: Math.max(0, +top), behavior: 'instant' });
    return true;
  }
  return false;
}
export function enableReadingHistory() {
  history.scrollRestoration = 'manual';
  document.addEventListener(
    'click',
    (e) => {
      if (!(e.target instanceof Element)) {
        return;
      }
      const a = e.target.closest<HTMLAnchorElement>('a[href^="#/"]');
      if (!a) {
        return;
      }
      if (
        a.hasAttribute('data-return') ||
        a.hasAttribute('data-proof-tab') ||
        a.hasAttribute('data-phase')
      ) {
        return;
      }
      if (
        a.closest(
          '.journey,.dep-explorer,.check-route,.case-study,#source-dialog,.topic-proof,.handoff,.story-links,.flow-evidence,.flow-related',
        )
      ) {
        a.href = readingDestination(a.hash);
      } else {
        rememberPosition();
      }
    },
    true,
  );
  window.addEventListener('pagehide', rememberPosition);
}
