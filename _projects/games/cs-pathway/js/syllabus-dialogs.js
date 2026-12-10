export function mountSyllabuses(root) {
  const dialog = root.querySelector('[data-syllabus-dialog]');
  const body = dialog.querySelector('[data-syllabus-body]');
  const title = dialog.querySelector('#syllabus-dialog-title');
  const status = root.querySelector('[data-syllabus-status]');
  let opener = null;

  function open(code, link) {
    const syllabus = [...root.querySelectorAll('[data-syllabus]')]
      .find(element => element.dataset.syllabus === code);
    if (!syllabus) throw new Error(`Unknown course syllabus: ${code}`);
    if (dialog.open) return;
    title.textContent = `${syllabus.dataset.courseTitle} syllabus`;
    body.replaceChildren(syllabus.querySelector('[data-syllabus-content]').cloneNode(true));
    opener = link || root.querySelector('[data-hook="pause"]');
    dialog.showModal();
    root.dispatchEvent(new Event('ocs:syllabus-opened'));
    status.textContent = `Exploring ${syllabus.dataset.courseTitle}.`;
  }

  root.querySelectorAll('[data-syllabus-open]').forEach(link => {
    link.addEventListener('click', event => {
      event.preventDefault();
      open(link.dataset.syllabusOpen, link);
    });
  });
  root.addEventListener('ocs:course-syllabus', event => {
    open(event.detail.code);
  });
  dialog.addEventListener('close', () => {
    body.replaceChildren();
    root.dispatchEvent(new Event('ocs:syllabus-closed'));
    opener?.focus();
    status.textContent = 'Choose another syllabus, or keep exploring the course characters.';
  });
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    dialog.close();
  }, { capture: true });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
}
