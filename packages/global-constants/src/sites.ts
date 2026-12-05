export const PRODUCT_NAME = 'nibrun';

export const BASE_DOMAIN = 'nibrun.com';
export const STATUS_PAGE_URL = `https://status.${BASE_DOMAIN}/status/nibrun`;

export type Site = {
  url: string;
  devUrl: string;
  title: string;
  description: string;
  ogImage: {
    url: string;
    type: string;
    width: number;
    height: number;
  };
};

function site(fields: Omit<Site, 'ogImage'>): Site {
  return {
    ...fields,
    ogImage: { url: `${fields.url}/og.png`, type: 'image/png', width: 1200, height: 630 },
  };
}

export const WWW_TAGLINE = 'Bring your apps to the AI you choose';

export const WWW_SITE = site({
  url: `https://${BASE_DOMAIN}`,
  devUrl: 'http://localhost:3002',
  title: `${PRODUCT_NAME} — ${WWW_TAGLINE}`,
  description:
    'Connect nibrun to your AI to build a web app and share it with a link. Bring your source files to another AI and keep working on the same app.',
});

export const DASHBOARD_SITE = site({
  url: `https://app.${BASE_DOMAIN}`,
  devUrl: 'http://localhost:3001',
  title: `Deploy on ${PRODUCT_NAME}`,
  description:
    'One click deployment of your app. Drop the compiled binary or point at its url, and it gets a microVM of its own, a filesystem that persists, and an HTTPS URL.',
});

export const HELLO_EMAIL = `hello@${BASE_DOMAIN}`;
export const SUPPORT_EMAIL = `support@${BASE_DOMAIN}`;

export const WWW_SUPPORT_PATH = '/support';
export const WWW_PRIVACY_PATH = '/privacy';
export const WWW_TERMS_PATH = '/terms';
