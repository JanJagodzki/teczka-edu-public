let dialogReturnFocus;
const accessibleModal = modal;
const accessibleClose = closeModal;
modal = function (html) {
  if (!$('#modalRoot').children.length) {
    dialogReturnFocus = document.activeElement;
  }
  accessibleModal(html);
  const dialog = $('#modalRoot .modal');
  dialog.tabIndex = -1;
  const heading = dialog.querySelector('h2');
  if (heading) {
    heading.id = 'dialogHeading';
    dialog.setAttribute('aria-labelledby', 'dialogHeading');
  }
  dialog.focus();
};
closeModal = function () {
  accessibleClose();
  if (dialogReturnFocus?.isConnected) {
    dialogReturnFocus.focus();
  }
};
document.addEventListener('keydown', (e) => {
  const dialog = $('#modalRoot .modal');
  if (!dialog) {
    return;
  }
  if (e.key === 'Escape') {
    closeModal();
    return;
  }
  if (e.key !== 'Tab') {
    return;
  }
  const controls = [
    ...dialog.querySelectorAll('button,input,select,a[href],[tabindex="0"]'),
  ].filter((el) => !el.disabled && el.getClientRects().length);
  const first = controls[0];
  const last = controls.at(-1);
  if (!first) {
    e.preventDefault();
    return;
  }
  if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
    e.preventDefault();
    last.focus();
  } else if (
    !e.shiftKey &&
    (document.activeElement === last || document.activeElement === dialog)
  ) {
    e.preventDefault();
    first.focus();
  }
});
