let notice = null;

export function showNotice(message) {
  if (!notice) {
    notice = document.createElement('p');
    notice.className = 'notice';
    notice.setAttribute('role', 'status');
    document.body.prepend(notice);
  }
  notice.textContent = message;
}
