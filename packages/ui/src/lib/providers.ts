export const PROVIDERS = [
  { name: 'ChatGPT', icon: '/providers/chatgpt.svg' },
  { name: 'Claude', icon: '/providers/claude.svg' },
  { name: 'Cursor', icon: '/providers/cursor.svg', darkIcon: '/providers/cursor-dark.svg' },
  { name: 'Gemini CLI', icon: '/providers/gemini-cli.png' },
  { name: 'GitHub Copilot', icon: '/providers/github-copilot.png' },
  { name: 'Google Antigravity', icon: '/providers/google-antigravity.svg' },
  {
    name: 'Hermes Agent',
    icon: '/providers/hermes-agent.png',
    darkIcon: '/providers/hermes-agent-dark.png',
  },
  { name: 'OmO', icon: '/providers/omo.svg' },
  { name: 'OpenClaw', icon: '/providers/openclaw.svg' },
  { name: 'OpenCode', icon: '/providers/opencode.svg', darkIcon: '/providers/opencode-dark.svg' },
  { name: 'Pi', icon: '/providers/pi.svg' },
];

export type Provider = (typeof PROVIDERS)[number];
