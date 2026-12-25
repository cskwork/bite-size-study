/* Says so in the top bar while the connection is gone. Every page is in the offline cache
 * once the service worker controls this one; before that only this page is safe. */
import { el } from './dom.js';

export function initOfflineStatus() {
  const bar = document.querySelector('.topbar-inner');
  if (!bar) return;
  const status = el('p', { class: 'offline-status', role: 'status' });
  bar.querySelector('.brand').after(status);
  const render = () => {
    status.replaceChildren(...(navigator.onLine ? [] : [
      el('strong', { text: '인터넷이 끊겼어요' }),
      el('span', { text: navigator.serviceWorker?.controller ? '계속 풀어도 기록이 저장돼요' : '이 화면은 쓸 수 있어요' })
    ]));
  };
  window.addEventListener('online', render);
  window.addEventListener('offline', render);
  render();
}
