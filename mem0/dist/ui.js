export function mount(root) {
  const content = document.createElement('main');
  content.style.cssText = 'max-width: 42rem; margin: 0 auto; padding: 2rem; line-height: 1.55; overflow-wrap: anywhere';

  const title = document.createElement('h1');
  title.textContent = 'Mem0 Memory';

  const settings = document.createElement('p');
  settings.textContent = 'Save your Mem0 settings in atelier-memory.json in the Atelier engine data folder.';

  const setup = document.createElement('p');
  setup.textContent = 'Extract the official Mem0 release archive. Run the service from the extracted archive and restart Atelier.';

  const command = document.createElement('pre');
  command.style.cssText = 'padding: 0.75rem; border: 1px solid currentColor; border-radius: 0.5rem; white-space: pre-wrap; user-select: text';
  command.textContent = './mem0/bin/atelier-mem0 serve "${XDG_DATA_HOME:-$HOME/.local/share}/local.hoh.desktop/engine"';

  const usage = document.createElement('p');
  usage.textContent = 'In a new chat, use “Remember about me” for personal facts or “Remember for this project” for project facts.';

  content.append(title, settings, setup, command, usage);
  root.replaceChildren(content);
}
