import { interpolableRuntimeValue, RUNTIME_VALUES } from '@repo/protocol/runtime-values';
import type { DeployLink } from '#link.ts';
import boopPage from '../content/boop.md?raw';
import bugstagePage from '../content/bugstage.md?raw';
import calnodePage from '../content/calnode.md?raw';
import catboatBlankPage from '../content/catboat-blank.md?raw';
import catboatCafePage from '../content/catboat-cafe.md?raw';
import contextUsePage from '../content/context-use.md?raw';
import drizzleGatewayPage from '../content/drizzle-gateway.md?raw';
import excalidrawPage from '../content/excalidraw.md?raw';
import filebrowserPage from '../content/filebrowser.md?raw';
import fliptPage from '../content/flipt.md?raw';
import forgejoPage from '../content/forgejo.md?raw';
import fusionPage from '../content/fusion.md?raw';
import giteaPage from '../content/gitea.md?raw';
import goatcounterPage from '../content/goatcounter.md?raw';
import gotifyPage from '../content/gotify.md?raw';
import libredbStudioPage from '../content/libredb-studio.md?raw';
import memosPage from '../content/memos.md?raw';
import microbinPage from '../content/microbin.md?raw';
import netronPage from '../content/netron.md?raw';
import nibrunVitalsPage from '../content/nibrun-vitals.md?raw';
import openConnectorPage from '../content/open-connector.md?raw';
import openSyncPage from '../content/open-sync.md?raw';
import openbaoPage from '../content/openbao.md?raw';
import opencloudPage from '../content/opencloud.md?raw';
import openlistPage from '../content/openlist.md?raw';
import orbitPage from '../content/orbit.md?raw';
import owleePage from '../content/owlee.md?raw';
import pdfSignerPage from '../content/pdf-signer.md?raw';
import picosharePage from '../content/picoshare.md?raw';
import plaintextPage from '../content/plaintext.md?raw';
import pocketbasePage from '../content/pocketbase.md?raw';
import pocketonePage from '../content/pocketone.md?raw';
import purjamPage from '../content/purjam.md?raw';
import remark42Page from '../content/remark42.md?raw';
import restServerPage from '../content/rest-server.md?raw';
import sharkordPage from '../content/sharkord.md?raw';
import shioriPage from '../content/shiori.md?raw';
import squarespherePage from '../content/squaresphere.md?raw';
import traggoPage from '../content/traggo.md?raw';
import uptimeKumaPage from '../content/uptime-kuma.md?raw';
import webdavPage from '../content/webdav.md?raw';
import yarrPage from '../content/yarr.md?raw';
import zeroclawPage from '../content/zeroclaw.md?raw';

/**
 * What a preset is filed under, in the order a catalog should offer them.
 *
 * A closed set rather than free text: a category invented at one entry is a filter that appears
 * once and sorts nothing, and the order the members are written in is a decision about what to
 * show first rather than whatever order the presets happen to be in.
 */
export enum DeployCategory {
  Backends = 'Backends',
  NotesAndKnowledge = 'Notes & knowledge',
  FilesAndSharing = 'Files & sharing',
  Feeds = 'Feeds',
  Communication = 'Communication',
  DeveloperTools = 'Developer tools',
  Analytics = 'Analytics',
  Productivity = 'Productivity',
}

export type DeployPreset = {
  title: string;
  subtitle: string;
  category: DeployCategory;
  isRecommended: boolean;
  projectUrl: string;
  /** The upstream release the link pins, so anything offering it says what it would deploy. */
  version: string;
  markdownContent: string;
  deployLink: DeployLink;
};

const EXCALIDRAW_IMAGE_DIGEST = '4542f30bea392b833822d0e7db4fa2220e6706ca962c082add2665159fa91758';
const EXCALIDRAW_PORT = 8080;
const OWLEE_IMAGE_DIGEST = 'ade19a33060c1ad214a0893defcdefe9ccf63ed347aa30e48160d9c3b673738b';
const SHORT_DIGEST_LENGTH = 12;
const CATBOAT_REPO = 'https://github.com/blueshed/catboat';
const CATBOAT_BLANK_REVISION = '7b59e95e672d26d09364d66899896de0bf1824e2';
const CATBOAT_CAFE_REVISION = '0906e38ae38e1972990a0e37e09cab3a6e18a351';
const CATBOAT_BUN_ARTIFACT = {
  binary: 'https://github.com/oven-sh/bun/releases/download/bun-v1.5.0/bun-linux-x64-baseline.zip',
  sha256: '95e57eecbe15d4570b0353bad0e9eee33656c8a4e533aee867781adbe2da701d',
} as const;
const NETRON_REPO = 'https://github.com/lutzroeder/netron';
const NETRON_VERSION = 'v9.4.1';
const FORGEJO_VERSION = 'v17.0.5';
const FORGEJO_BINARY = `https://code.forgejo.org/forgejo/forgejo/releases/download/${FORGEJO_VERSION}/forgejo-${FORGEJO_VERSION.slice(1)}-linux-amd64.xz`;
const FORGEJO_SHA256 = '01d198eadd0f992aea4c8de3a4719f2639e3475f2252d691f506663e490c865d';

const FORGEJO_START = [
  'umask 077;',
  'export HOME="$NIBRUN_DATA_DIR";',
  'cd "$NIBRUN_DATA_DIR";',
  `if ! printf '%s  .forgejo\\n' '${FORGEJO_SHA256}' | sha256sum -cs 2>/dev/null; then`,
  'set -o pipefail;',
  `wget -T 20 -O - '${FORGEJO_BINARY}' | unxz -c > .forgejo.tmp;`,
  `printf '%s  .forgejo.tmp\\n' '${FORGEJO_SHA256}' | sha256sum -c;`,
  'chmod 700 .forgejo.tmp;',
  'mv .forgejo.tmp .forgejo;',
  'fi;',
  'if [ ! -f app.ini ]; then',
  `printf '%s\\n' "RUN_USER = $(id -un)" "[server]" "HTTP_ADDR = 0.0.0.0" "HTTP_PORT = $PORT" "DOMAIN = $NIBRUN_HOSTNAME" "ROOT_URL = https://$NIBRUN_HOSTNAME/" "DISABLE_SSH = true" "[database]" "DB_TYPE = sqlite3" "[repository]" "SCRIPT_TYPE = sh" "[service]" "DISABLE_REGISTRATION = true" > app.ini;`,
  'fi;',
  'exec ./.forgejo --work-path "$PWD" --config "$PWD/app.ini" web',
].join(' ');

const REST_SERVER_START = [
  // biome-ignore lint/suspicious/noTemplateCurlyInString: shell parameter expansion the guest runs, not a template
  ': "${REST_SERVER_HTPASSWD:?Set REST_SERVER_HTPASSWD}";',
  'umask 077;',
  'printf "%s\\n" "$REST_SERVER_HTPASSWD" > /tmp/rest-server.htpasswd;',
  'unset REST_SERVER_HTPASSWD;',
  'exec /usr/bin/rest-server --listen ":$PORT" --path "$NIBRUN_DATA_DIR" --htpasswd-file /tmp/rest-server.htpasswd',
].join(' ');

const EXCALIDRAW_NGINX_CONFIG = [
  'worker_processes 1;',
  'error_log stderr;',
  'pid /tmp/nginx.pid;',
  'events {}',
  'http {',
  'include /etc/nginx/mime.types;',
  'access_log off;',
  'client_body_temp_path /tmp/client_temp;',
  'proxy_temp_path /tmp/proxy_temp;',
  'fastcgi_temp_path /tmp/fastcgi_temp;',
  'uwsgi_temp_path /tmp/uwsgi_temp;',
  'scgi_temp_path /tmp/scgi_temp;',
  `server { listen ${EXCALIDRAW_PORT}; root /usr/share/nginx/html; location / { try_files $uri $uri/ /index.html; } }`,
  '}',
].join(' ');

export const DEPLOY_PRESETS = {
  pocketbase: {
    isRecommended: true,
    projectUrl: 'https://ganigeorgiev.com/pocketbase/pocketbase',
    version: 'v0.43.3',
    markdownContent: pocketbasePage,
    category: DeployCategory.Backends,
    title: 'PocketBase',
    subtitle: 'A database, auth, file storage and an admin UI, in one file.',
    deployLink: {
      name: 'pocketbase',
      binary:
        'https://ganigeorgiev.com/meta/pocketbase/pocketbase/download/v0.43.3/pocketbase_0.43.3_linux_amd64.zip',
      sha256: '9e34bd66faa6fbb972d17964f980a47947c1f1e8175edaecc9ad02845f07f607',
      port: 8090,
      arg: ['serve', '--http=0.0.0.0:8090', '--dir=./data/pb_data', '--publicDir=./data/pb_public'],
      minimal: true,
    },
  },
  pocketone: {
    isRecommended: false,
    projectUrl: 'https://github.com/pocketonehq/pocketone',
    version: 'v0.0.1-alpha.17',
    markdownContent: pocketonePage,
    category: DeployCategory.Backends,
    title: 'PocketOne',
    subtitle: 'A PocketBase fork with server-rendered pages, point-in-time restore, and MCP.',
    deployLink: {
      name: 'pocketone',
      binary:
        'https://github.com/pocketonehq/pocketone/releases/download/v0.0.1-alpha.17/pocketone_0.0.1-alpha.17_linux_amd64.zip',
      sha256: 'e4a119e0533aaf7c39dbc5d111a86436f31a5d25482bead5d2bf586990f0198f',
      port: 8090,
      arg: [
        'serve',
        '--http=0.0.0.0:8090',
        '--dir=./data/pb_data',
        '--publicDir=./data/pb_public',
        '--hooksDir=./data/pb_hooks',
        '--migrationsDir=./data/pb_migrations',
        '--pagesDir=./data/pb_pages',
      ],
      minimal: true,
    },
  },
  openbao: {
    isRecommended: false,
    projectUrl: 'https://github.com/openbao/openbao',
    version: 'v2.7.4',
    markdownContent: openbaoPage,
    category: DeployCategory.DeveloperTools,
    title: 'OpenBao',
    subtitle: 'A secrets manager with encrypted storage, access policies and a web UI.',
    deployLink: {
      name: 'openbao',
      binary:
        'https://github.com/openbao/openbao/releases/download/v2.7.4/openbao_2.7.4_linux_amd64.tar.gz',
      sha256: '07da74902ea02b35acf06dd5e446e02fd8dd982f82ca06a0ae6c4e27a38d0cd4',
      port: 8200,
      arg: ['server', '-config=/app/data/openbao.hcl'],
      env: [
        `HOME=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}`,
        `BAO_API_ADDR=https://${interpolableRuntimeValue(RUNTIME_VALUES.HOSTNAME.name)}`,
        'GOMEMLIMIT=128MiB',
      ],
      // The upstream server needs a configuration file supplied through Initial data.
      minimal: false,
    },
  },
  opencloud: {
    isRecommended: false,
    projectUrl: 'https://github.com/opencloud-eu/opencloud',
    version: 'v9.3.0',
    markdownContent: opencloudPage,
    category: DeployCategory.FilesAndSharing,
    title: 'OpenCloud',
    subtitle: 'A private file cloud with a web interface, sharing and WebDAV access.',
    deployLink: {
      name: 'opencloud',
      binary:
        'https://github.com/opencloud-eu/opencloud/releases/download/v9.3.0/opencloud-9.3.0-linux-amd64',
      sha256: 'b481d520b383e8fe2c1cac2cd0e2b08c65a1dddd1be857f89d33b75c70c7897c',
      port: 9200,
      arg: ['server'],
      env: [
        `HOME=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}`,
        `OC_CONFIG_DIR=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}`,
        `OC_BASE_DATA_PATH=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/opencloud`,
        `OC_URL=https://${interpolableRuntimeValue(RUNTIME_VALUES.HOSTNAME.name)}`,
        'OC_INSECURE=true',
        'PROXY_TLS=false',
        'PROXY_INSECURE_BACKENDS=true',
        `PROXY_HTTP_ADDR=0.0.0.0:${interpolableRuntimeValue(RUNTIME_VALUES.HTTP_PORT.name)}`,
        'IDM_CREATE_DEMO_USERS=false',
        'STORAGE_USERS_POSIX_WATCH_FS=false',
        'OC_LOG_LEVEL=warn',
        'OC_MAX_CONCURRENCY=4',
        'GOMEMLIMIT=160MiB',
        'GOGC=50',
        'GOMAXPROCS=1',
        'AUTOMEMLIMIT=off',
      ],
      // Each installation needs its own initialized configuration supplied through Initial data.
      minimal: false,
    },
  },
  sharkord: {
    isRecommended: false,
    projectUrl: 'https://github.com/sharkord/sharkord',
    version: 'v0.0.35',
    markdownContent: sharkordPage,
    category: DeployCategory.Communication,
    title: 'Sharkord',
    subtitle: 'A self-hosted chat server with voice, video and screen sharing.',
    deployLink: {
      name: 'sharkord',
      binary: 'https://github.com/Sharkord/sharkord/releases/download/v0.0.35/sharkord-linux-x64',
      sha256: '54682085034cf36d697cd879a83c29951cfbd0252ecb5e0ca948b0805c9da1a2',
      port: 4991,
      env: ['SHARKORD_DATA_PATH=data', 'SHARKORD_AUTOUPDATE=false'],
      minimal: true,
    },
  },
  boop: {
    isRecommended: false,
    projectUrl: 'https://github.com/chrisgreg/boop',
    version: 'v1.3.0',
    markdownContent: boopPage,
    category: DeployCategory.Communication,
    title: 'Boop',
    subtitle: 'A self-hosted notification inbox for your own apps.',
    deployLink: {
      name: 'boop',
      binary:
        'https://github.com/chrisgreg/boop/releases/download/v1.3.0/boop_1.3.0_linux_amd64.tar.gz',
      sha256: 'e68ea6a7dec4bf6f8fe6133735b0b1db4ccb4089d5e6b76e9813a1a63f4797a8',
      port: 8080,
      env: [
        `BOOP_PORT=${interpolableRuntimeValue(RUNTIME_VALUES.HTTP_PORT.name)}`,
        `BOOP_DATABASE_PATH=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/boop.db`,
        `BOOP_BASE_URL=https://${interpolableRuntimeValue(RUNTIME_VALUES.HOSTNAME.name)}`,
        // Carried without values: the pair is what stands between the admin api and everyone who
        // reaches the url, and a link is read by more people than the one who follows it.
        'BOOP_ADMIN_USER',
        'BOOP_ADMIN_PASSWORD',
      ],
      minimal: true,
    },
  },
  gitea: {
    isRecommended: false,
    projectUrl: 'https://github.com/go-gitea/gitea',
    version: 'v28.1.0-nibrun.1',
    markdownContent: giteaPage,
    category: DeployCategory.DeveloperTools,
    title: 'Gitea',
    subtitle:
      'A self-hosted Git service with repositories, issues, pull requests, packages and CI.',
    deployLink: {
      name: 'gitea',
      binary:
        'https://github.com/ilbertt/gitea/releases/download/v28.1.0-nibrun.1/gitea-nibrun-linux-amd64',
      sha256: 'af760ba79cc9633ab686433806344227d6c8d1dd69536026a3c03281a72ccaf6',
      port: 3000,
      arg: ['nibrun'],
      minimal: true,
    },
  },
  forgejo: {
    isRecommended: false,
    projectUrl: 'https://forgejo.org/',
    version: FORGEJO_VERSION,
    markdownContent: forgejoPage,
    category: DeployCategory.DeveloperTools,
    title: 'Forgejo',
    subtitle: 'Host Git repositories and collaborate on issues, pull requests, and releases.',
    deployLink: {
      name: 'forgejo',
      // The upstream binary needs Git, and its own image is hosted on Codeberg.
      image:
        'docker.io/alpine/git@sha256:722ae3d0512ccb8e44e3385f97e1e5714300cc08948250181e9213711d4dd17e',
      program: '/bin/busybox',
      'working-directory': '/',
      arg: ['sh', '-ec', FORGEJO_START],
      port: 3000,
      // A Git push runs Forgejo hook processes alongside the web server.
      env: ['GOMEMLIMIT=24MiB', 'GOGC=30', 'GOMAXPROCS=1'],
      minimal: true,
    },
  },
  bugstage: {
    isRecommended: false,
    projectUrl: 'https://bugstage.dev',
    version: 'v0.2.3',
    markdownContent: bugstagePage,
    category: DeployCategory.DeveloperTools,
    title: 'BugStage',
    subtitle: 'A lightweight Git web server and discussion board for solo maintainers.',
    deployLink: {
      name: 'bugstage',
      binary:
        'https://ganigeorgiev.com/meta/bugstage/bugstage/download/v0.2.3/bugstage_0.2.3_linux_amd64.zip',
      sha256: 'b3f30f5c06cd09ecc963e801a2efeed2f7acada30e7d429f0c6f0b5eb50700ea',
      port: 8090,
      arg: ['serve', '--http=0.0.0.0:8090', '--dir=./data/pb_data', '--ssh=127.0.0.1:8022'],
      minimal: true,
    },
  },
  'drizzle-gateway': {
    isRecommended: false,
    projectUrl: 'https://gateway.drizzle.team',
    version: 'v1.8.0',
    markdownContent: drizzleGatewayPage,
    category: DeployCategory.DeveloperTools,
    title: 'Drizzle Gateway',
    subtitle: 'A self-hosted Drizzle Studio for browsing and managing your SQL databases.',
    deployLink: {
      name: 'drizzle-gateway',
      binary: 'https://pub-e240a4fd7085425baf4a7951e7611520.r2.dev/drizzle-gateway-1.8.0-linux-x64',
      sha256: 'd3e1892a87c5fe7f8ca11d6dd15c20ed73547217ec531c980402290e8e46cc18',
      port: 4983,
      env: [`STORE_PATH=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}`],
      minimal: true,
    },
  },
  'libredb-studio': {
    isRecommended: false,
    projectUrl: 'https://github.com/libredb/libredb-studio',
    version: '2.0.0',
    markdownContent: libredbStudioPage,
    category: DeployCategory.DeveloperTools,
    title: 'LibreDB Studio',
    subtitle: 'A SQL workspace for browsing and querying your databases from one browser tab.',
    deployLink: {
      name: 'libredb-studio',
      image:
        'ghcr.io/libredb/libredb-studio@sha256:d2c238af97da7b95ad3798b5ca491d347947161deb65d1c77f82ec220eb28d1b',
      program: '/usr/local/bin/node',
      'working-directory': '/app',
      port: 3000,
      arg: ['/app/server.js'],
      env: [
        'NODE_ENV=production',
        'NEXT_TELEMETRY_DISABLED=1',
        'NODE_OPTIONS=--max-old-space-size=128',
        'GLIBC_TUNABLES=glibc.malloc.mmap_threshold=131072',
        'LIBREDB_BUNDLED_PROVIDERS_DIR=/app/providers',
        'HOSTNAME=0.0.0.0',
        `HOME=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}`,
        'AUTH_BOOTSTRAP=off',
        'ADMIN_EMAIL=admin@libredb.org',
        'ADMIN_PASSWORD',
        'JWT_SECRET',
        'STORAGE_PROVIDER=sqlite',
        `STORAGE_SQLITE_PATH=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/data/libredb-storage.db`,
        `WORKFLOW_LOCAL_DATA_DIR=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/data/workflow`,
        'AUTH_COOKIE_SECURE=true',
        `ALLOWED_ORIGINS=https://${interpolableRuntimeValue(RUNTIME_VALUES.HOSTNAME.name)}`,
      ],
      minimal: true,
    },
  },
  'open-connector': {
    isRecommended: false,
    projectUrl: 'https://github.com/oomol-lab/open-connector',
    version: 'v1.13.0',
    markdownContent: openConnectorPage,
    category: DeployCategory.DeveloperTools,
    title: 'OpenConnector',
    subtitle: 'One OAuth hub for 1,000+ providers, with prebuilt actions your agents can call.',
    deployLink: {
      name: 'open-connector',
      binary:
        'https://github.com/oomol-lab/open-connector/releases/download/v1.13.0/open-connector-linux-x64',
      sha256: '0671834c6c3612d3e78c456416d7132a80ab14dee8abb00eb318b470f4375845',
      port: 3000,
      env: [
        'HOST=0.0.0.0',
        `OOMOL_CONNECT_DATA_DIR=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}`,
        `OOMOL_CONNECT_ORIGIN=https://${interpolableRuntimeValue(RUNTIME_VALUES.HOSTNAME.name)}`,
        // The catalog held in memory is the largest allocation openconnector makes, and upstream
        // names the 256 MiB machine as the case for reading its schemas off disk instead.
        'OOMOL_CONNECT_CATALOG_LAZY_SCHEMAS=true',
        'OOMOL_CONNECT_ENCRYPTION_KEY',
        'OOMOL_CONNECT_ADMIN_TOKEN',
        'OOMOL_CONNECT_RUNTIME_TOKEN',
      ],
      minimal: true,
    },
  },
  'context-use': {
    isRecommended: true,
    projectUrl: 'https://github.com/massimoalbarello/context-use',
    version: 'nibrun-latest',
    markdownContent: contextUsePage,
    category: DeployCategory.NotesAndKnowledge,
    title: 'Context Use',
    subtitle: 'A personal knowledge base your agents read and write over MCP, behind a passkey.',
    deployLink: {
      name: 'context-use',
      // The only release is a rolling tag whose asset is replaced on every build, so a checksum
      // written here would refuse the next one. Left out, the download is still held to something:
      // the digest the release publishes for whatever the asset currently is.
      binary:
        'https://github.com/massimoalbarello/context-use/releases/download/nibrun-latest/context-use',
      port: 3000,
      minimal: true,
    },
  },
  'nibrun-vitals': {
    isRecommended: false,
    projectUrl: 'https://github.com/ilbertt/nibrun-vitals',
    version: 'v2026.11.9-1',
    markdownContent: nibrunVitalsPage,
    category: DeployCategory.Analytics,
    title: 'nibrun-vitals',
    subtitle:
      'The microVM it runs on, as a face you can boop: live CPU, memory, disk, network, visitors and naps.',
    deployLink: {
      name: 'nibrun-vitals',
      binary:
        'https://github.com/ilbertt/nibrun-vitals/releases/download/v2026.11.9-1/vitals-linux-x64',
      sha256: 'e4e16a77025b65134581b7da8bb60538acd7c08508db70b84acf3f75563866b9',
      port: 3000,
      minimal: true,
    },
  },
  picoshare: {
    isRecommended: false,
    projectUrl: 'https://github.com/mtlynch/picoshare',
    version: 'v1.5.5',
    markdownContent: picosharePage,
    category: DeployCategory.FilesAndSharing,
    title: 'PicoShare',
    subtitle: 'A minimalist file host: upload a file, share a link, no account needed to download.',
    deployLink: {
      name: 'picoshare',
      binary:
        'https://github.com/mtlynch/picoshare/releases/download/v1.5.5/picoshare-v1.5.5-linux-amd64.tar.gz',
      sha256: '72ab7116e861c2daecae6dbeb9912cdfe33182fdace86b5b7780671971f07bb4',
      port: 4001,
      arg: ['-db', '/app/data/store.db'],
      env: [
        `PORT=${interpolableRuntimeValue(RUNTIME_VALUES.HTTP_PORT.name)}`,
        'PS_BEHIND_PROXY=true',
        'PS_SHARED_SECRET',
      ],
      minimal: true,
    },
  },
  memos: {
    isRecommended: false,
    projectUrl: 'https://github.com/usememos/memos',
    version: '26.11.3',
    markdownContent: memosPage,
    category: DeployCategory.NotesAndKnowledge,
    title: 'Memos',
    subtitle: 'A place for short notes, one card to a thought, with tags and search.',
    deployLink: {
      name: 'memos',
      binary:
        'https://github.com/usememos/memos/releases/download/26.11.3/memos_26.11.3_linux_amd64.tar.gz',
      sha256: '971f68a2ecd5ab97a42d058deec8b2e91a52eb43de7d3128b16b7b04fa5b5590',
      port: 5230,
      env: [
        `MEMOS_PORT=${interpolableRuntimeValue(RUNTIME_VALUES.HTTP_PORT.name)}`,
        'MEMOS_ADDR=0.0.0.0',
        `MEMOS_DATA=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}`,
      ],
      minimal: true,
    },
  },
  shiori: {
    isRecommended: false,
    projectUrl: 'https://github.com/go-shiori/shiori',
    version: 'v1.8.0',
    markdownContent: shioriPage,
    category: DeployCategory.NotesAndKnowledge,
    title: 'Shiori',
    subtitle: 'Bookmarks, each with a readable copy of the page saved beside it.',
    deployLink: {
      name: 'shiori',
      binary:
        'https://github.com/go-shiori/shiori/releases/download/v1.8.0/shiori_Linux_x86_64_1.8.0.tar.gz',
      sha256: '20552c4d91c720dc9786d73a7f5b68abd9ed32addb177861f89ea5d4e5937d3f',
      port: 8080,
      arg: ['serve', '--address', '0.0.0.0', '--port', '8080'],
      env: [`SHIORI_DIR=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}`],
      minimal: true,
    },
  },
  fusion: {
    isRecommended: false,
    projectUrl: 'https://github.com/0x2E/fusion',
    version: 'v1.3.2',
    markdownContent: fusionPage,
    category: DeployCategory.Feeds,
    title: 'Fusion',
    subtitle: 'An RSS reader for your own feeds, behind a password.',
    deployLink: {
      name: 'fusion',
      binary: 'https://github.com/0x2E/fusion/releases/download/v1.3.2/fusion-linux-amd64',
      sha256: 'f544df5848b8271c3f1f5b99b46d3c96478fd159cc14e8ef2f5f0b646280d4e9',
      port: 8080,
      env: [
        `FUSION_PORT=${interpolableRuntimeValue(RUNTIME_VALUES.HTTP_PORT.name)}`,
        `FUSION_DB_PATH=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/fusion.db`,
        // Carried without a value: it is the whole of what stands between the feeds and everyone
        // else who reaches the url.
        'FUSION_PASSWORD',
      ],
      minimal: true,
    },
  },
  filebrowser: {
    isRecommended: false,
    projectUrl: 'https://github.com/filebrowser/filebrowser',
    version: 'v2.63.23',
    markdownContent: filebrowserPage,
    category: DeployCategory.FilesAndSharing,
    title: 'File Browser',
    subtitle: 'A file manager for the volume in a browser: upload, preview, rename, share.',
    deployLink: {
      name: 'filebrowser',
      binary:
        'https://github.com/filebrowser/filebrowser/releases/download/v2.63.23/linux-amd64-filebrowser.tar.gz',
      sha256: 'b14db2bb8033caa3f80205eb6578b2ed0744ebd9e716b790bc4a9703ce909e88',
      port: 8080,
      // Rooted at the volume rather than the working directory, which is the one place a file put
      // here is still here after a redeploy.
      arg: ['-r', '/app/data', '-d', '/app/data/filebrowser.db', '-a', '0.0.0.0', '-p', '8080'],
      minimal: true,
    },
  },
  openlist: {
    isRecommended: false,
    projectUrl: 'https://github.com/OpenListTeam/OpenList',
    version: 'v4.2.10',
    markdownContent: openlistPage,
    category: DeployCategory.FilesAndSharing,
    title: 'OpenList',
    subtitle: 'A file browser and WebDAV gateway for local files and cloud storage.',
    deployLink: {
      name: 'openlist',
      binary:
        'https://github.com/OpenListTeam/OpenList/releases/download/v4.2.10/openlist-linux-amd64.tar.gz',
      sha256: '060dee6fc8adfa79688a35760d218581a64b00cd10359edec097a8de82cef849',
      port: 5244,
      arg: ['server', '--data', '/app/data', '--log-std'],
      env: [
        `HOME=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}`,
        `OPENLIST_HTTP_PORT=${interpolableRuntimeValue(RUNTIME_VALUES.HTTP_PORT.name)}`,
        `OPENLIST_SITE_URL=https://${interpolableRuntimeValue(RUNTIME_VALUES.HOSTNAME.name)}`,
        'GOMEMLIMIT=128MiB',
        'OPENLIST_ADMIN_PASSWORD',
      ],
      minimal: true,
    },
  },
  'uptime-kuma': {
    isRecommended: false,
    projectUrl: 'https://github.com/louislam/uptime-kuma',
    version: '2.5.12',
    markdownContent: uptimeKumaPage,
    title: 'Uptime Kuma',
    subtitle: 'Monitor websites and services, send alerts, and publish status pages.',
    category: DeployCategory.DeveloperTools,
    deployLink: {
      name: 'uptime-kuma',
      image:
        'docker.io/louislam/uptime-kuma@sha256:769dd414551fa203e97bf2667d89402b82186ea5cb0a7e5a2953cffef994bac5',
      program: '/usr/local/bin/node',
      'working-directory': '/app',
      arg: ['server/server.js'],
      port: 3001,
      env: [
        'UPTIME_KUMA_IS_CONTAINER=1',
        'UPTIME_KUMA_HOST=0.0.0.0',
        `UPTIME_KUMA_PORT=${interpolableRuntimeValue(RUNTIME_VALUES.HTTP_PORT.name)}`,
        `DATA_DIR=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}`,
      ],
      minimal: true,
    },
  },
  owlee: {
    isRecommended: false,
    projectUrl: 'https://github.com/coollabsio/owlee',
    version: `sha256:${OWLEE_IMAGE_DIGEST.slice(0, SHORT_DIGEST_LENGTH)}`,
    markdownContent: owleePage,
    title: 'Owlee',
    subtitle: 'Uptime monitoring, status pages, error tracking, and cookieless web analytics.',
    category: DeployCategory.DeveloperTools,
    deployLink: {
      name: 'owlee',
      image: `ghcr.io/coollabsio/owlee@sha256:${OWLEE_IMAGE_DIGEST}`,
      program: '/owlee',
      'working-directory': '/app',
      arg: ['serve'],
      port: 8080,
      env: [
        'OWLEE_ENV=production',
        'OWLEE_BIND=0.0.0.0',
        `OWLEE_PORT=${interpolableRuntimeValue(RUNTIME_VALUES.HTTP_PORT.name)}`,
        `OWLEE_DATABASE_PATH=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/owlee.sqlite`,
        `OWLEE_PUBLIC_ORIGIN=https://${interpolableRuntimeValue(RUNTIME_VALUES.HOSTNAME.name)}`,
        'OWLEE_APP_KEY',
      ],
      minimal: true,
    },
  },
  orbit: {
    isRecommended: false,
    projectUrl: 'https://github.com/coollabsio/orbit',
    version: 'v0.6.0',
    markdownContent: orbitPage,
    title: 'Orbit',
    subtitle: 'A self-hosted workspace for team tasks, collaborative docs, and chat.',
    category: DeployCategory.Productivity,
    deployLink: {
      name: 'orbit',
      image:
        'ghcr.io/coollabsio/orbit@sha256:2481c36f0d5009f8d8cbf5cb8c749d97bc4c1b3694c772ff48dabb2da2fd4b29',
      program: '/orbit',
      'working-directory': '/app',
      arg: ['serve'],
      port: 8080,
      env: [
        'ORBIT_ENV=production',
        'ORBIT_BIND=0.0.0.0',
        `ORBIT_PORT=${interpolableRuntimeValue(RUNTIME_VALUES.HTTP_PORT.name)}`,
        `ORBIT_DATABASE_PATH=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/orbit.sqlite`,
        `ORBIT_ATTACHMENTS_PATH=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/attachments`,
        `ORBIT_BACKUPS_PATH=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/backups`,
        `ORBIT_PUBLIC_ORIGIN=https://${interpolableRuntimeValue(RUNTIME_VALUES.HOSTNAME.name)}`,
        // nibrunner's guest subnet; its firewall only permits HTTP ingress through the host proxy.
        'ORBIT_TRUSTED_PROXIES=127.0.0.1/32,10.201.0.0/16',
        'ORBIT_APP_KEY',
      ],
      minimal: true,
    },
  },
  netron: {
    isRecommended: false,
    projectUrl: NETRON_REPO,
    version: NETRON_VERSION,
    markdownContent: netronPage,
    title: 'Netron',
    subtitle: 'Explore the layers, inputs, and outputs of machine learning models in your browser.',
    category: DeployCategory.DeveloperTools,
    deployLink: {
      name: 'netron',
      binary: 'https://github.com/ilbertt/nibrun/releases/download/cli-v2026.12.1/nib-linux-x64',
      sha256: '66a7306e8a68d67359e9ed0d7e5c752075cc1f7d878ab95cc4f40ab7874fbdae',
      'initial-data': `${NETRON_REPO}/archive/refs/tags/${NETRON_VERSION}.tar.gz`,
      arg: ['serve', `/app/data/netron-${NETRON_VERSION.slice(1)}/source`],
      port: 3000,
      minimal: true,
    },
  },
  excalidraw: {
    isRecommended: false,
    projectUrl: 'https://github.com/excalidraw/excalidraw',
    version: `sha256:${EXCALIDRAW_IMAGE_DIGEST.slice(0, SHORT_DIGEST_LENGTH)}`,
    markdownContent: excalidrawPage,
    title: 'Excalidraw',
    subtitle: 'Sketch whiteboards, flowcharts, and wireframes with a hand-drawn look.',
    category: DeployCategory.Productivity,
    deployLink: {
      name: 'excalidraw',
      image: `docker.io/excalidraw/excalidraw@sha256:${EXCALIDRAW_IMAGE_DIGEST}`,
      program: '/bin/busybox',
      'working-directory': '/',
      arg: [
        'sh',
        '-ec',
        `printf '%s\\n' '${EXCALIDRAW_NGINX_CONFIG}' >/tmp/nginx.conf && exec /usr/sbin/nginx -e stderr -c /tmp/nginx.conf -g 'daemon off;'`,
      ],
      port: EXCALIDRAW_PORT,
      minimal: true,
    },
  },
  webdav: {
    isRecommended: false,
    projectUrl: 'https://github.com/rclone/rclone',
    version: 'v1.76.1',
    markdownContent: webdavPage,
    category: DeployCategory.FilesAndSharing,
    title: 'WebDAV',
    subtitle: 'A private file server you can connect to with any WebDAV client, powered by rclone.',
    deployLink: {
      name: 'webdav',
      binary:
        'https://github.com/rclone/rclone/releases/download/v1.76.1/rclone-v1.76.1-linux-amd64.zip',
      sha256: '76e009a1d5d9325eeec3f9e0f6140c48f7b06a8cc66cec4d8ce8f1024ffa6c31',
      port: 8080,
      arg: [
        'serve',
        'webdav',
        '/app/data',
        '--addr',
        '0.0.0.0:8080',
        '--config',
        '/dev/null',
        '--cache-dir',
        '/tmp/rclone',
        '--buffer-size',
        '1M',
      ],
      env: ['RCLONE_USER', 'RCLONE_PASS'],
      minimal: true,
    },
  },
  'rest-server': {
    isRecommended: false,
    projectUrl: 'https://github.com/restic/rest-server',
    version: 'v0.15.0',
    markdownContent: restServerPage,
    title: 'restic REST Server',
    subtitle: 'Store and restore encrypted restic backups over HTTPS.',
    category: DeployCategory.FilesAndSharing,
    deployLink: {
      name: 'rest-server',
      image:
        'docker.io/restic/rest-server@sha256:cc52902e6d55bbb01eeb8f56b5e7f6993c474db825187c85c4e44b6a00ad4beb',
      program: '/bin/busybox',
      'working-directory': '/',
      arg: ['sh', '-ec', REST_SERVER_START],
      port: 8000,
      env: ['REST_SERVER_HTPASSWD'],
      minimal: true,
    },
  },
  microbin: {
    isRecommended: false,
    projectUrl: 'https://github.com/szabodanika/microbin',
    version: 'v2.1.0',
    markdownContent: microbinPage,
    category: DeployCategory.FilesAndSharing,
    title: 'MicroBin',
    subtitle: 'A pastebin for text, files and links, with expiry and QR codes.',
    deployLink: {
      name: 'microbin',
      binary:
        'https://github.com/szabodanika/microbin/releases/download/v2.1.0/microbin-v2.1.0-x86_64-unknown-linux-musl.tar.gz',
      sha256: '3d6285b4520340c0611875916a7b1dbfa880973541f044c3d18efce799725f45',
      port: 8080,
      env: [
        `MICROBIN_PORT=${interpolableRuntimeValue(RUNTIME_VALUES.HTTP_PORT.name)}`,
        'MICROBIN_BIND=0.0.0.0',
        `MICROBIN_DATA_DIR=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}`,
        // The address it prints into the links it hands out, which is the one the reader followed.
        `MICROBIN_PUBLIC_PATH=https://${interpolableRuntimeValue(RUNTIME_VALUES.HOSTNAME.name)}`,
        'MICROBIN_ADMIN_USERNAME',
        'MICROBIN_ADMIN_PASSWORD',
      ],
      minimal: true,
    },
  },
  goatcounter: {
    isRecommended: true,
    projectUrl: 'https://github.com/arp242/goatcounter',
    version: 'v2.7.0',
    markdownContent: goatcounterPage,
    category: DeployCategory.Analytics,
    title: 'GoatCounter',
    subtitle: 'Web analytics without cookies, and without following anyone between sites.',
    deployLink: {
      name: 'goatcounter',
      binary:
        'https://github.com/arp242/goatcounter/releases/download/v2.7.0/goatcounter-v2.7.0-linux-amd64.gz',
      sha256: '98d221cb9c8ef2bf76d8daa9cca647839f8d8b0bb5bc7400ff9337c5da834511',
      port: 8080,
      arg: [
        'serve',
        '-listen',
        '0.0.0.0:8080',
        '-db',
        'sqlite+/app/data/goatcounter.sqlite3',
        // TLS is already terminated at the edge, and left to itself it would go and ask for a
        // certificate of its own for a name it cannot answer the challenge on.
        '-tls',
        'none',
        '-automigrate',
      ],
      minimal: true,
    },
  },
  remark42: {
    isRecommended: false,
    projectUrl: 'https://github.com/umputun/remark42',
    version: 'v1.19.0',
    markdownContent: remark42Page,
    category: DeployCategory.Communication,
    title: 'Remark42',
    subtitle: 'Comments for a static blog, with no tracking and no third party.',
    deployLink: {
      name: 'remark42',
      binary:
        'https://github.com/umputun/remark42/releases/download/v1.19.0/remark42.linux-amd64.tar.gz',
      sha256: 'c9f0f07623e4dc9119dc4f91b5d3bb513322caa381dc1a33e8788816a738e12f',
      port: 8080,
      arg: ['server'],
      env: [
        `REMARK_URL=https://${interpolableRuntimeValue(RUNTIME_VALUES.HOSTNAME.name)}`,
        'LISTEN=0.0.0.0:8080',
        `STORE_BOLT_PATH=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}`,
        `BACKUP_PATH=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/backup`,
        // Both default under `./var`, which is the working directory the tenant cannot write: left
        // alone it panics on the first mkdir rather than starting.
        `IMAGE_FS_PATH=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/pictures`,
        `AVATAR_FS_PATH=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/avatars`,
        'SECRET',
      ],
      minimal: true,
    },
  },
  squaresphere: {
    isRecommended: false,
    projectUrl: 'https://github.com/lourencovales/squaresphere',
    version: 'v2.0',
    markdownContent: squarespherePage,
    category: DeployCategory.Communication,
    title: 'Squaresphere',
    subtitle: 'Webmail for your existing IMAP and SMTP stack, with calendar and contacts.',
    deployLink: {
      name: 'squaresphere',
      binary:
        'https://git.assilvestrar.club/lourenco/squaresphere/releases/download/v2.0/squaresphere-linux-amd64',
      sha256: 'add6e9f971921fb37eb963d2a9bb969c2b0b71ad6c8a7a91be2ccf896735c7a8',
      port: 8080,
      env: [
        `SQUARESPHERE_SERVER_LISTEN_ADDR=0.0.0.0:${interpolableRuntimeValue(RUNTIME_VALUES.HTTP_PORT.name)}`,
        `SQUARESPHERE_SERVER_BASE_URL=https://${interpolableRuntimeValue(RUNTIME_VALUES.HOSTNAME.name)}`,
        'SQUARESPHERE_STORAGE_DRIVER=sqlite',
        `SQUARESPHERE_SQLITE_PATH=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/squaresphere.db`,
        'SQUARESPHERE_SESSION_ENCRYPTION_KEY',
        'SQUARESPHERE_IMAP_HOST',
        'SQUARESPHERE_SMTP_HOST',
      ],
      minimal: true,
    },
  },
  'catboat-blank': {
    isRecommended: false,
    projectUrl: 'https://github.com/blueshed/blank',
    version: 'v0.4.5',
    markdownContent: catboatBlankPage,
    category: DeployCategory.DeveloperTools,
    title: 'CatBoat Blank',
    subtitle: 'Build a shared app with an AI agent, one change you preview and approve at a time.',
    deployLink: {
      name: 'catboat-blank',
      ...CATBOAT_BUN_ARTIFACT,
      'initial-data': `${CATBOAT_REPO}/archive/${CATBOAT_BLANK_REVISION}.tar.gz`,
      arg: ['--smol', `/app/data/catboat-${CATBOAT_BLANK_REVISION}/examples/blank/main.ts`],
      port: 3433,
      env: [
        'NODE_ENV=production',
        'ROOT_TOKEN',
        `BLANK=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/blank.sqlite`,
        `FILES=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/files`,
        'GUEST_LINKS=0',
        'PUBLIC_FILES=0',
      ],
      minimal: true,
    },
  },
  'catboat-cafe': {
    isRecommended: false,
    projectUrl: CATBOAT_REPO,
    version: CATBOAT_CAFE_REVISION.slice(0, SHORT_DIGEST_LENGTH),
    markdownContent: catboatCafePage,
    category: DeployCategory.Productivity,
    title: 'CatBoat Café',
    subtitle: 'A realtime café demo for front-of-house staff, the kitchen, and customers.',
    deployLink: {
      name: 'catboat-cafe',
      ...CATBOAT_BUN_ARTIFACT,
      'initial-data': `${CATBOAT_REPO}/archive/${CATBOAT_CAFE_REVISION}.tar.gz`,
      arg: ['run', `/app/data/catboat-${CATBOAT_CAFE_REVISION}/examples/cafe/main.ts`],
      port: 3450,
      env: [
        'NODE_ENV=production',
        'ROOT_TOKEN',
        `CAFE=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/cafe.sqlite`,
        `FILES=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/files`,
        'PUBLIC_FILES=0',
      ],
      minimal: true,
    },
  },
  calnode: {
    isRecommended: false,
    projectUrl: 'https://github.com/Calnode/calnode',
    version: 'v0.14.0',
    markdownContent: calnodePage,
    title: 'Calnode',
    subtitle: 'A scheduling and booking app with calendar integrations, an API and an MCP server.',
    category: DeployCategory.Productivity,
    deployLink: {
      name: 'calnode',
      binary:
        'https://github.com/Calnode/calnode/releases/download/v0.14.0/calnode_0.14.0_linux_amd64.tar.gz',
      sha256: '54b702fa54c7e27df0b11a932595b13834b83985c9359f3b6dd33c6f3d9ed2b2',
      port: 3000,
      env: [
        `BASE_URL=https://${interpolableRuntimeValue(RUNTIME_VALUES.HOSTNAME.name)}`,
        `DATABASE_URL=sqlite://${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/calnode.db`,
        `DATA_DIR=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}`,
        'TRUSTED_PROXY_CIDRS=127.0.0.1',
        'CALNODE_ENCRYPTION_KEY',
        'CALNODE_RECOVERY_SECRET',
      ],
      minimal: true,
    },
  },
  purjam: {
    isRecommended: false,
    projectUrl: 'https://github.com/boracomet/purjam',
    version: 'v0.5.5',
    markdownContent: purjamPage,
    title: 'PurJam',
    subtitle: 'A real-time whiteboard with sticky notes, tasks, and a focus timer.',
    category: DeployCategory.Productivity,
    deployLink: {
      name: 'purjam',
      binary:
        'https://github.com/boracomet/purjam/releases/download/v0.5.5/purjam-0.5.5-linux-amd64.tar.gz',
      sha256: 'a64cac133288003ddbf67786b5070e5d9ccb5fc5de5425745a4b0b79bd9a5cf8',
      port: 3000,
      env: [
        `DATA=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}`,
        `PUBLIC_URL=https://${interpolableRuntimeValue(RUNTIME_VALUES.HOSTNAME.name)}`,
      ],
      minimal: true,
    },
  },
  plaintext: {
    isRecommended: false,
    projectUrl: 'https://getplaintext.org/',
    version: 'v0.1.16',
    markdownContent: plaintextPage,
    title: 'Plaintext',
    subtitle: 'A self-hosted password manager with end-to-end encrypted vaults.',
    category: DeployCategory.Productivity,
    deployLink: {
      name: 'plaintext',
      binary:
        'https://github.com/backmeupplz/plaintext/releases/download/v0.1.16/plaintext-server-x86_64-unknown-linux-musl.tar.gz',
      sha256: 'a6d18ebb65c84d707314ed2183e75022d381d9f441e56f9104dbf046f988f3d4',
      port: 8080,
      env: [
        `PLAINTEXT_ADDR=0.0.0.0:${interpolableRuntimeValue(RUNTIME_VALUES.HTTP_PORT.name)}`,
        `PLAINTEXT_DB=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/plaintext.db`,
        `PLAINTEXT_URL=https://${interpolableRuntimeValue(RUNTIME_VALUES.HOSTNAME.name)}`,
        'PLAINTEXT_SETUP_CODE',
      ],
      minimal: true,
    },
  },
  traggo: {
    isRecommended: false,
    projectUrl: 'https://github.com/traggo/server',
    version: 'v0.8.3',
    markdownContent: traggoPage,
    title: 'Traggo',
    subtitle: 'Time tracking where an entry is a set of tags rather than a project.',
    category: DeployCategory.Productivity,
    deployLink: {
      name: 'traggo',
      binary:
        'https://github.com/traggo/server/releases/download/v0.8.3/traggo_0.8.3_linux_amd64.tar.gz',
      sha256: 'c14012c5d4975c23e8214770bba02a106de7fa8fcf1d10c7a127ebec30536639',
      port: 3030,
      env: [
        `TRAGGO_PORT=${interpolableRuntimeValue(RUNTIME_VALUES.HTTP_PORT.name)}`,
        'TRAGGO_DATABASE_DIALECT=sqlite3',
        `TRAGGO_DATABASE_CONNECTION=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/traggo.db`,
        'TRAGGO_DEFAULT_USER_NAME',
        'TRAGGO_DEFAULT_USER_PASS',
      ],
      minimal: true,
    },
  },
  gotify: {
    isRecommended: false,
    projectUrl: 'https://github.com/gotify/server',
    version: 'v3.2.0',
    markdownContent: gotifyPage,
    title: 'Gotify',
    subtitle: 'A push notification server your own scripts post to, with apps to receive them.',
    category: DeployCategory.Communication,
    deployLink: {
      name: 'gotify',
      binary: 'https://github.com/gotify/server/releases/download/v3.2.0/gotify-linux-amd64.zip',
      sha256: 'fc2d43dd405df179df2b1d2dd1295a020777987193c3f4b368fc49db6452cda2',
      port: 8080,
      env: [
        `GOTIFY_SERVER_PORT=${interpolableRuntimeValue(RUNTIME_VALUES.HTTP_PORT.name)}`,
        'GOTIFY_DATABASE_DIALECT=sqlite3',
        `GOTIFY_DATABASE_CONNECTION=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/gotify.db`,
        `GOTIFY_UPLOADEDIMAGESDIR=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/images`,
        `GOTIFY_PLUGINSDIR=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/plugins`,
        'GOTIFY_DEFAULTUSER_PASS',
      ],
      minimal: true,
    },
  },
  flipt: {
    isRecommended: false,
    projectUrl: 'https://github.com/flipt-io/flipt',
    version: 'v2.14.3',
    markdownContent: fliptPage,
    title: 'Flipt',
    subtitle: 'Feature flags with a UI, evaluated over HTTP or gRPC.',
    category: DeployCategory.DeveloperTools,
    deployLink: {
      name: 'flipt',
      binary:
        'https://github.com/flipt-io/flipt/releases/download/v2.14.3/flipt_linux_x86_64.tar.gz',
      sha256: 'd138c8d626a757b9e7c6ffc72650bad6e6ebf32fe5bed172d8d08ccfa3044481',
      port: 8080,
      arg: ['server'],
      env: [
        'FLIPT_SERVER_HOST=0.0.0.0',
        `FLIPT_SERVER_HTTP_PORT=${interpolableRuntimeValue(RUNTIME_VALUES.HTTP_PORT.name)}`,
        // v2 keeps the flags in a git repository it writes under `$HOME`, which is a directory the
        // tenant does not own — so it is given one it does.
        `HOME=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}`,
      ],
      minimal: true,
    },
  },
  'open-sync': {
    isRecommended: false,
    projectUrl: 'https://github.com/massimoalbarello/open-sync',
    version: 'nibrun-latest',
    markdownContent: openSyncPage,
    title: 'Open Sync',
    subtitle:
      'Your GitHub pull requests, Gmail and Slack threads and Granola meetings, synced to a copy you keep.',
    category: DeployCategory.Productivity,
    deployLink: {
      name: 'open-sync',
      // No checksum, for the reason context-use carries none.
      binary:
        'https://github.com/massimoalbarello/open-sync/releases/download/nibrun-latest/open-sync',
      port: 3000,
      minimal: true,
    },
  },
  'pdf-signer': {
    isRecommended: false,
    projectUrl: 'https://github.com/massimoalbarello/pdf-signer',
    version: 'nibrun-latest',
    markdownContent: pdfSignerPage,
    title: 'PDF Signer',
    subtitle: 'Your handwritten signature, kept once and stamped onto any PDF, behind a passkey.',
    category: DeployCategory.Productivity,
    deployLink: {
      name: 'pdf-signer',
      // No checksum, for the reason context-use carries none.
      binary:
        'https://github.com/massimoalbarello/pdf-signer/releases/download/nibrun-latest/pdf-signer',
      port: 3000,
      minimal: true,
    },
  },
  yarr: {
    isRecommended: false,
    projectUrl: 'https://github.com/nkanaev/yarr',
    version: 'v3.0',
    markdownContent: yarrPage,
    title: 'yarr',
    subtitle: 'A small feed reader, driven from the keyboard, that keeps everything in one file.',
    category: DeployCategory.Feeds,
    deployLink: {
      name: 'yarr',
      binary: 'https://github.com/nkanaev/yarr/releases/download/v3.0/yarr_linux_amd64.zip',
      sha256: 'd8bda8b1f6eb7b632fa2bdd208c65d3abf2e858b3ee7c3488c342262e97094b9',
      port: 7070,
      env: [
        'YARR_ADDR=0.0.0.0:7070',
        `YARR_DB=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/yarr.db`,
        // Carried without a value, as `username:password`: yarr serves its api to anyone who
        // asks until this is set.
        'YARR_AUTH',
      ],
      minimal: true,
    },
  },
  zeroclaw: {
    isRecommended: false,
    projectUrl: 'https://github.com/zeroclaw-labs/zeroclaw',
    version: 'v0.9.1',
    markdownContent: zeroclawPage,
    category: DeployCategory.Productivity,
    title: 'ZeroClaw',
    subtitle: 'A personal AI agent with a web dashboard, chat and webhook integrations.',
    deployLink: {
      name: 'zeroclaw',
      binary:
        'https://github.com/zeroclaw-labs/zeroclaw/releases/download/v0.9.1/zeroclaw-x86_64-unknown-linux-musl.tar.gz',
      sha256: '0fee052e761f3c36ac83c39f2003ab3b5c58d36059f1ab3c4457051f6b1700ff',
      // The gateway executable and its web/dist dashboard ship in the same release archive.
      'initial-data':
        'https://github.com/zeroclaw-labs/zeroclaw/releases/download/v0.9.1/zeroclaw-x86_64-unknown-linux-musl.tar.gz',
      port: 42617,
      arg: ['daemon'],
      env: [
        `HOME=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}`,
        'ZEROCLAW_gateway__host=0.0.0.0',
        `ZEROCLAW_gateway__port=${interpolableRuntimeValue(RUNTIME_VALUES.HTTP_PORT.name)}`,
        'ZEROCLAW_gateway__allow_public_bind=true',
        'ZEROCLAW_gateway__require_pairing=true',
        `ZEROCLAW_gateway__web_dist_dir=${interpolableRuntimeValue(RUNTIME_VALUES.DATA_DIR.name)}/web/dist`,
      ],
      minimal: true,
    },
  },
} satisfies Record<string, DeployPreset>;

export type DeploySlug = keyof typeof DEPLOY_PRESETS;

/** Every preset, in the order they are written above, for anything that offers them all. */
export const DEPLOY_PRESET_SLUGS = Object.keys(DEPLOY_PRESETS) as [DeploySlug, ...DeploySlug[]];

export function findPreset(slug: string): DeployPreset | undefined {
  return Object.hasOwn(DEPLOY_PRESETS, slug) ? DEPLOY_PRESETS[slug as DeploySlug] : undefined;
}
