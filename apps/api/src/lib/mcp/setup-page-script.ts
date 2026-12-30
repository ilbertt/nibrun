export const setupPageScript = `(() => {
  const search = document.querySelector('[data-tool-search]');
  const input = search.querySelector('input');
  const tools = Array.from(document.querySelectorAll('[data-mcp-tool]'));
  const empty = document.querySelector('[data-no-tools]');
  search.hidden = false;
  input.addEventListener('input', () => {
    const query = input.value.trim().toLowerCase();
    for (const tool of tools) tool.hidden = !tool.textContent.toLowerCase().includes(query);
    empty.textContent = tools.every((tool) => tool.hidden) ? 'No matching tools.' : '';
  });

  for (const controls of document.querySelectorAll('[data-copy-controls]')) {
    const button = controls.querySelector('button');
    const label = button.textContent;
    const status = controls.querySelector('[role="status"]');
    const skill = controls.closest('[data-mcp-skill]')?.querySelector('textarea');
    if (!navigator.clipboard && !skill) continue;
    let reset;
    controls.hidden = false;
    button.addEventListener('click', async () => {
      clearTimeout(reset);
      button.textContent = label;
      status.textContent = '';
      try {
        await navigator.clipboard.writeText(button.dataset.copy);
        if (skill) skill.hidden = true;
        status.classList.add('sr-only');
        status.textContent = 'Copied.';
        button.textContent = 'Copied';
        reset = setTimeout(() => {
          status.textContent = '';
          button.textContent = label;
        }, 1500);
      } catch {
        if (skill) {
          skill.value = button.dataset.copy;
          skill.hidden = false;
          skill.focus();
          skill.select();
          status.textContent = 'Skill selected. Copy it manually.';
          return;
        }
        status.classList.remove('sr-only');
        status.textContent = 'Select the text and copy it manually.';
      }
    });
  }
})();`;
