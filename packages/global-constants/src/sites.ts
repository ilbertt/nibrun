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

export const WWW_TAGLINE = 'Switch AIs. Keep building';

export const WWW_SITE = site({
  url: `https://${BASE_DOMAIN}`,
  devUrl: 'http://localhost:3002',
  title: `${PRODUCT_NAME} — Persistent Firecracker microVMs for binaries, images, and AI-built apps`,
  description:
    'Switch AIs and keep building the same app. Deploy a single binary or a public container image to its own Firecracker microVM, with persistent disk storage for SQLite and files, an HTTPS URL, and a full .tar.gz export.',
});

export const DASHBOARD_SITE = site({
  url: `https://app.${BASE_DOMAIN}`,
  devUrl: 'http://localhost:3001',
  title: `Deploy on ${PRODUCT_NAME}`,
  description:
    'Deploy a Linux binary or container image to a microVM with persistent storage and an HTTPS URL. Try a deployment without creating an account.',
});

export const HELLO_EMAIL = `hello@${BASE_DOMAIN}`;
export const SUPPORT_EMAIL = `support@${BASE_DOMAIN}`;

export const WWW_SUPPORT_PATH = '/support';
export const WWW_PRIVACY_PATH = '/privacy';
export const WWW_TERMS_PATH = '/terms';
