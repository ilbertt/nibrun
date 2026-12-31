# @repo/www

The public marketing site is prerendered by TanStack Start and served by Cloudflare
static assets. Keep indexable content, links, and metadata in the initial HTML.

- Every public page declares one absolute canonical through `pageHead`.
- `scripts/sitemap.ts` derives sitemap URLs from the prerendered pages and fails
  the build if their canonical URLs disagree with their paths. Keep the standard
  sitemap namespace. For `lastmod`, use the post's frontmatter date for blog
  articles and the latest website content commit date for other pages, not the
  deployment date.
- Markdown responses point to their HTML equivalents with an HTTP canonical link
  and are not indexed. Deploy redirects and private dashboard screens are not
  search destinations; the clean, signed-out deploy form has its own sitemap.
- Keep catalog and blog links available on mobile. Featured links derive from
  the existing catalogs rather than a separate maintained list.
- Markdown rendering belongs in article components, separate from metadata
  parsing, so the homepage does not download the Markdown renderer.
- `src/styles/site.css` excludes dashboard-only sources from Tailwind scanning.
  Verify shared components still render correctly when changing those sources.
- The root `ws` override supplies the security fixes in 8.23.4 while the Cloudflare Vite
  plugin and Miniflare pin older versions. Recheck both pins when upgrading Wrangler or the plugin.
