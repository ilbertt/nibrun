import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { WWW_SITE } from '@repo/global-constants';
import { PROVIDERS } from '@repo/ui/lib/providers';

const siteDirectory = join(import.meta.dirname, '..');
const llmsTxt = await Bun.file(join(siteDirectory, 'public/llms.txt')).text();

test('llms.txt names every assistant in the homepage rotation', () => {
  const section = llmsTxt.split('## Connect an assistant')[1]?.split('##')[0];
  for (const { name } of PROVIDERS) {
    expect(section).toContain(name);
  }
});

test('llms.txt links to the Markdown URL of every published blog post', async () => {
  const expected = new Set<string>();
  for await (const file of new Bun.Glob('*.md').scan(join(siteDirectory, 'src/content/blog'))) {
    expected.add(`${WWW_SITE.url}/blog/${file}`);
  }

  const links = Array.from(
    llmsTxt.matchAll(/\]\(([^)\s]+\/blog\/[^)\s]+\.md)\)/g),
    ([, url]) => url,
  );

  expect(links.sort()).toEqual([...expected].sort());
});
