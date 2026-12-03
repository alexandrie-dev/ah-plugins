type Choice = [value: string, label: string];

let nextId = 0;

// The SDK mounts this page in its own document. All Cabinet pickers share this control.
export function createSelect(choices: Choice[], value: string, className: string) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className + ' cab-select';
  button.setAttribute('role', 'combobox');
  button.setAttribute('aria-haspopup', 'listbox');
  button.setAttribute('aria-expanded', 'false');

  const list = document.createElement('div');
  list.className = 'cab-select-list';
  list.id = 'cab-options-' + (++nextId);
  list.popover = 'auto';
  list.setAttribute('role', 'listbox');
  let active = 0;
  let pressedOpen = false;
  let prefix = '';
  let lastTyped = 0;

  function setValue(next: string) {
    const selected = choices.find(([key]) => key === next) ?? choices[0];
    button.value = selected?.[0] ?? '';
    button.textContent = selected?.[1] ?? '';
  }
  function setOptions(options: Choice[], selected: string) {
    if (list.matches(':popover-open')) list.hidePopover();
    choices = options;
    setValue(selected);
  }
  function highlight(index: number) {
    active = Math.max(0, Math.min(choices.length - 1, index));
    for (const [i, option] of Array.from(list.children).entries()) {
      option.classList.toggle('cab-option-active', i === active);
    }
    const option = list.children[active];
    if (option) {
      button.setAttribute('aria-activedescendant', option.id);
      option.scrollIntoView({ block: 'nearest' });
    }
  }
  function choose(index: number) {
    const next = choices[index]?.[0];
    list.hidePopover();
    if (next === undefined || next === button.value) return;
    setValue(next);
    button.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function position() {
    const bounds = button.getBoundingClientRect();
    const below = window.innerHeight - bounds.bottom - 6;
    const above = bounds.top - 6;
    const upward = below < Math.min(240, choices.length * 34 + 10) && above > below;
    list.style.width = Math.min(Math.max(144, bounds.width), window.innerWidth - 8) + 'px';
    list.style.left = Math.max(4, Math.min(bounds.left, window.innerWidth - parseFloat(list.style.width) - 4)) + 'px';
    list.style.top = upward ? 'auto' : bounds.bottom + 3 + 'px';
    list.style.bottom = upward ? window.innerHeight - bounds.top + 3 + 'px' : 'auto';
    list.style.maxHeight = Math.max(0, Math.min(300, upward ? above : below)) + 'px';
  }
  function closeOnScroll(event: Event) {
    if (!(event.target instanceof Node && list.contains(event.target))) list.hidePopover();
  }
  const observer = new MutationObserver(() => {
    if (!button.isConnected && list.matches(':popover-open')) list.hidePopover();
  });
  function close() {
    observer.disconnect();
    window.removeEventListener('resize', position);
    window.removeEventListener('scroll', closeOnScroll, true);
    button.setAttribute('aria-expanded', 'false');
    button.removeAttribute('aria-activedescendant');
    button.removeAttribute('aria-controls');
    list.remove();
  }
  list.addEventListener('toggle', () => {
    if (!list.matches(':popover-open')) close();
  });
  function open() {
    if (!choices.length || list.matches(':popover-open')) return;
    const parent = button.closest('dialog, .cab-app');
    if (!parent) return;
    parent.append(list);
    list.setAttribute('aria-label', button.getAttribute('aria-label') ?? button.labels?.[0]?.textContent ?? '');
    list.replaceChildren(...choices.map(([key, label], index) => {
      const option = document.createElement('div');
      option.id = list.id + '-' + index;
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', String(key === button.value));
      option.textContent = label;
      option.onpointerdown = event => event.preventDefault();
      option.onclick = () => choose(index);
      return option;
    }));
    position();
    list.showPopover();
    button.focus({ preventScroll: true });
    button.setAttribute('aria-expanded', 'true');
    button.setAttribute('aria-controls', list.id);
    highlight(choices.findIndex(([key]) => key === button.value));
    observer.observe(parent, { childList: true, subtree: true });
    window.addEventListener('resize', position);
    window.addEventListener('scroll', closeOnScroll, true);
  }
  button.onpointerdown = () => { pressedOpen = list.matches(':popover-open'); };
  button.onclick = event => {
    event.preventDefault();
    if (list.matches(':popover-open')) list.hidePopover();
    else if (!event.detail || !pressedOpen) open();
    pressedOpen = false;
  };
  button.onkeydown = event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const shown = list.matches(':popover-open');
    if (event.key === 'Tab') {
      if (shown) list.hidePopover();
      return;
    }
    if (event.key === 'Escape') {
      if (!shown) return;
      list.hidePopover();
    } else if (event.key === 'Enter' || event.key === ' ') {
      if (shown) choose(active); else open();
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      if (!shown) open();
      if (event.key === 'Home') highlight(0);
      if (event.key === 'End') highlight(choices.length - 1);
      if (shown && event.key === 'ArrowDown') highlight(active + 1);
      if (shown && event.key === 'ArrowUp') highlight(active - 1);
    } else if (event.key.length === 1 && !event.isComposing) {
      if (!shown) open();
      const now = performance.now();
      prefix = (now - lastTyped < 600 ? prefix : '') + event.key.toLocaleLowerCase('ru');
      lastTyped = now;
      const match = choices.findIndex(([, name]) => name.toLocaleLowerCase('ru').startsWith(prefix));
      if (match >= 0) highlight(match);
    } else return;
    event.preventDefault();
    event.stopPropagation();
  };
  setValue(value);
  return Object.assign(button, { setOptions, setValue });
}
