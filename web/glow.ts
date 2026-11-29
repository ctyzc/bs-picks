// Свечение фона: три мягких пятна плывут за указателем и прокруткой с разной инерцией.
// Двигаем только transform, поэтому страница не перерисовывается. Когда всё остановилось, цикл засыпает.
export function startGlow() {
  const root = document.createElement('div'); root.className = 'glow'; root.setAttribute('aria-hidden', 'true');
  const spots = [0, 1, 2].map(() => root.appendChild(document.createElement('i')));
  document.body.prepend(root);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const depth = [[0.30, 0.24, 0.045], [-0.22, -0.18, 0.028], [0.14, -0.26, 0.018]]; // сдвиг по x, по y, скорость догоняния
  const pos = depth.map(() => ({ x: 0, y: 0 }));
  let mx = 0, my = 0, scroll = 0, last = scrollY, raf = 0;
  const frame = () => {
    let moving = Math.abs(scroll) > 0.002;
    scroll *= 0.955;
    depth.forEach(([dx, dy, k], i) => {
      const tx = mx * dx * innerWidth, ty = (my * dy + scroll * (i === 1 ? -0.5 : 0.75)) * innerHeight, p = pos[i];
      p.x += (tx - p.x) * k; p.y += (ty - p.y) * k;
      if (Math.abs(tx - p.x) + Math.abs(ty - p.y) > 0.4) moving = true;
      spots[i].style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`;
    });
    raf = moving && !document.hidden ? requestAnimationFrame(frame) : 0;
  };
  const wake = () => { raf ||= requestAnimationFrame(frame); };
  window.addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; wake(); }, { passive: true });
  const push = (d: number) => { scroll = Math.max(-0.6, Math.min(0.6, scroll + d / innerHeight * 0.35)); wake(); };
  // прокрутка страницы, а также колесо там, где прокручивать нечего
  addEventListener('scroll', () => { push(scrollY - last); last = scrollY; }, { passive: true });
  window.addEventListener('wheel', (e) => { if (document.documentElement.scrollHeight <= innerHeight + 2) push(e.deltaY * 0.6); }, { passive: true });
  addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
}
