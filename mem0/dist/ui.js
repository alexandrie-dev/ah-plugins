export function mount(root) {
  const content = document.createElement('main');
  content.style.cssText = 'max-width: 42rem; margin: 0 auto; padding: 2rem; line-height: 1.55; overflow-wrap: anywhere';

  const title = document.createElement('h1');
  title.textContent = 'Mem0 Memory';

  const setup = document.createElement('p');
  setup.textContent = 'In a compatible Atelier build, open Plugins → Marketplace → Mem0 Memory, enter your Mem0 REST API address and choose Set up Mem0. Atelier shows the download, extraction and service start.';

  const release = document.createElement('p');
  release.style.userSelect = 'text';
  release.textContent = 'https://github.com/alexandrie-dev/ah-plugins/releases/tag/mem0-v0.1.1';

  const settings = document.createElement('p');
  settings.textContent = 'For manual setup, save atelier-memory.json in the active Atelier engine data folder. Start the extracted service using that folder, then restart Atelier.';

  const command = document.createElement('pre');
  command.style.cssText = 'padding: 0.75rem; border: 1px solid currentColor; border-radius: 0.5rem; white-space: pre-wrap; user-select: text';
  command.textContent = './mem0/bin/atelier-mem0 serve "/path/to/active/Atelier/engine"';

  const usage = document.createElement('p');
  usage.textContent = 'In a new chat, use “Remember about me: …” for personal facts or “Remember for this project: …” for project facts.';

  content.append(title, setup, release, settings, command, usage);
  root.replaceChildren(content);
}
