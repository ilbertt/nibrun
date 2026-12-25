import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { WWW_SITE } from '@repo/global-constants';

test('llms.txt links to the Markdown URL of every published blog post', async () => {
  const siteDirectory = join(import.meta.dirname, '..');
  const expected = new Set<string>();
  for await (const file of new Bun.Glob('*.md').scan(join(siteDirectory, 'src/content/blog'))) {
    expected.add(`${WWW_SITE.url}/blog/${file}`);
  }

  const llmsTxt = await Bun.file(join(siteDirectory, 'public/llms.txt')).text();
  const links = Array.from(
    llmsTxt.matchAll(/\]\(([^)\s]+\/blog\/[^)\s]+\.md)\)/g),
    ([, url]) => url,
  );

  expect(links.sort()).toEqual([...expected].sort());
});
