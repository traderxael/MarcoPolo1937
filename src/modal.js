export function openModal(dialog, initialFocus = null) {
  if (!dialog || dialog.open) return;
  dialog.classList.remove('hidden');
  dialog.showModal();
  const target = initialFocus || dialog.querySelector('[autofocus]') || dialog.querySelector('button, input, select, textarea, a[href]');
  if (target) requestAnimationFrame(() => { if (dialog.open) target.focus(); });
}

export function closeModal(dialog) {
  if (!dialog) return;
  if (dialog.open) dialog.close();
}
