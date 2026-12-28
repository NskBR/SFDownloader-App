/** Refresh UI-only data immediately on return. Never use this for transfer or persistence work. */
export function visibleInterval(refresh: () => void, delay: number) {
  let timer: number | undefined;
  const sync = () => {
    window.clearInterval(timer);
    if (document.hidden) return;
    refresh();
    timer = window.setInterval(refresh, delay);
  };
  document.addEventListener("visibilitychange", sync);
  sync();
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", sync);
  };
}
