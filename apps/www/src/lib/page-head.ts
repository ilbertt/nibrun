import { LLMS_TXT_PATH, PRODUCT_NAME, WWW_SITE } from '@repo/global-constants';

type StructuredData = Readonly<{ '@type': string } & Record<string, unknown>>;

function jsonLdScript(data: StructuredData) {
  return {
    type: 'application/ld+json',
    children: JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(
      /</g,
      '\\u003c',
    ),
  };
}

/**
 * The tags that differ per page, kept in one place because some of them cannot be repeated:
 * the router dedupes `meta` by name, so a route overriding the root's is free, but it renders
 * every `link` a match contributes — a canonical or a Markdown alternate declared by both the
 * root and a route would emit both, and a post would advertise the site's Markdown beside its own.
 */
export function pageHead({
  path,
  title,
  description,
  socialTitle = title,
  publishedAt,
  image,
  markdown = { path: LLMS_TXT_PATH, title: `${PRODUCT_NAME} for agents` },
  structuredData = [],
}: {
  path: string;
  title: string;
  description: string;
  /** The unfurl headline. The document title stays the search string when the two differ. */
  socialTitle?: string;
  publishedAt?: string;
  /** Root-relative, and 1200x630 to match the dimensions the root route declares. */
  image?: string;
  /** The Markdown this page reads as, for agents; the site-wide entry point unless a page has one. */
  markdown?: { path: string; title: string };
  structuredData?: readonly StructuredData[];
}) {
  const url = `${WWW_SITE.url}${path}`;
  const card =
    image === undefined
      ? []
      : [
          { property: 'og:image', content: `${WWW_SITE.url}${image}` },
          { property: 'og:image:alt', content: title },
          { name: 'twitter:image', content: `${WWW_SITE.url}${image}` },
          { name: 'twitter:image:alt', content: title },
        ];

  const scripts = structuredData.map(jsonLdScript);
  if (publishedAt !== undefined) {
    scripts.push(
      jsonLdScript({
        '@type': 'BlogPosting',
        headline: title,
        description,
        datePublished: publishedAt,
        mainEntityOfPage: url,
        image: image === undefined ? WWW_SITE.ogImage.url : `${WWW_SITE.url}${image}`,
        publisher: {
          '@type': 'Organization',
          name: PRODUCT_NAME,
          url: WWW_SITE.url,
        },
      }),
    );
  }

  return {
    scripts,
    meta: [
      { title },
      { name: 'description', content: description },
      { property: 'og:type', content: publishedAt === undefined ? 'website' : 'article' },
      { property: 'og:url', content: url },
      { property: 'og:title', content: socialTitle },
      { property: 'og:description', content: description },
      { name: 'twitter:title', content: socialTitle },
      { name: 'twitter:description', content: description },
      ...(publishedAt === undefined
        ? []
        : [{ property: 'article:published_time', content: publishedAt }]),
      ...card,
    ],
    links: [
      { rel: 'canonical', href: url },
      {
        rel: 'alternate',
        type: 'text/markdown',
        href: `${WWW_SITE.url}${markdown.path}`,
        title: markdown.title,
      },
    ],
  };
}
