import assert from 'node:assert/strict';
import { bunSqlAdapter } from '@ilbertt/better-auth-bun-sql';
import { SignInProvider } from '@repo/api-constants';
import { SQL } from 'bun';
import { StatusMap } from 'elysia';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { agentIdCredentials, createAgentIdProvider } from '#tests/support/agent-id.ts';
import { TEST_SECRETS_KEY_BASE64 } from '#tests/support/secrets.ts';

const ORIGIN = 'http://localhost:3000';
const DATABASE_URL = 'postgres://nibrun:nibrun@127.0.0.1:55432/nibrun_test';
const LEGACY_USER_ID = 'github-existing-owner';
const LEGACY_ACCOUNT_ID = 'github-existing-account';
const LEGACY_GITHUB_ID = 123;
const NEW_GITHUB_ID = 456;
const ANONYMOUS_GITHUB_ID = 789;
const SECRET_BYTES = 32;
const REPORT_START = new Date('2001-01-01T00:00:00Z');
const LEGACY_CREATED_AT = new Date('2000-01-01T00:00:00Z');

Object.assign(process.env, {
  BASE_URL: ORIGIN,
  DATABASE_URL,
  BETTER_AUTH_SECRET: Buffer.from(crypto.getRandomValues(new Uint8Array(SECRET_BYTES))).toString(
    'hex',
  ),
  GITHUB_CLIENT_ID: 'test',
  GITHUB_CLIENT_SECRET: 'test',
  GOOGLE_CLIENT_ID: 'test',
  GOOGLE_CLIENT_SECRET: 'test',
  ...agentIdCredentials,
  S3_ENDPOINT: 'http://127.0.0.1:1',
  VICTORIALOGS_ENDPOINT: 'http://127.0.0.1:1',
  ARTIFACTS_BUCKET: 'test',
  EXPORTS_BUCKET: 'test-exports',
  IMPORTS_BUCKET: 'test-imports',
  S3_ACCESS_KEY_ID: 'test',
  S3_SECRET_ACCESS_KEY: 'test',
  S3_REGION: 'test',
  APP_HOST_DOMAIN: 'apps.test',
  TENANT_SECRETS_KEY: TEST_SECRETS_KEY_BASE64,
});

const googleKeys = await generateKeyPair('RS256');
const agentIdProvider = await createAgentIdProvider();
const googleJwk = {
  ...(await exportJWK(googleKeys.publicKey)),
  kid: 'test-google-key',
  alg: 'RS256',
};
const googleProfile = {
  sub: 'google-owner',
  email: 'new-owner@gmail.com',
  name: 'Google owner',
  email_verified: true,
  hd: undefined as string | undefined,
};
let googleNonce: string | null = null;
let githubId = NEW_GITHUB_ID;
const originalFetch = globalThis.fetch;
globalThis.fetch = Object.assign(
  async function providerResponse(...[input, init]: Parameters<typeof fetch>) {
    const url = String(input instanceof Request ? input.url : input);
    if (new URL(url).origin === agentIdProvider.issuer) {
      const request = input instanceof Request ? new Request(input, init) : new Request(url, init);
      return agentIdProvider.respond(request);
    }
    if (url === 'https://www.googleapis.com/oauth2/v3/certs') {
      return Response.json({ keys: [googleJwk] });
    }
    if (url === 'https://oauth2.googleapis.com/token') {
      const idToken = await new SignJWT({ ...googleProfile, nonce: googleNonce })
        .setProtectedHeader({ alg: 'RS256', kid: googleJwk.kid })
        .setIssuer('https://accounts.google.com')
        .setAudience('test')
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(googleKeys.privateKey);
      return Response.json({
        id_token: idToken,
        access_token: 'test-google-token',
        token_type: 'Bearer',
      });
    }
    if (url === 'https://github.com/login/oauth/access_token') {
      return Promise.resolve(
        Response.json({
          access_token: 'test-github-token',
          token_type: 'bearer',
          scope: 'read:user,user:email',
        }),
      );
    }
    if (url === 'https://api.github.com/user') {
      return Promise.resolve(
        Response.json({
          id: githubId,
          login: `github-${githubId}`,
          name: 'GitHub owner',
          email: `github-${githubId}@example.test`,
        }),
      );
    }
    if (url === 'https://api.github.com/user/emails') {
      return Promise.resolve(
        Response.json([
          { email: `github-${githubId}@example.test`, primary: true, verified: true },
        ]),
      );
    }
    throw new Error(`Unexpected outbound request: ${url}`);
  },
  { preconnect: originalFetch.preconnect },
);

const { createAuth } = await import('#lib/auth/better-auth.ts');
const sql = new SQL(DATABASE_URL);
const claims: Array<{ from: string; to: string }> = [];
const auth = createAuth({
  database: bunSqlAdapter({ sql, pgSchema: 'auth' }),
  appsService: {
    claim(input) {
      claims.push(input);
      return Promise.resolve();
    },
  },
});

function cookies(headers: Headers) {
  return headers
    .getSetCookie()
    .map(function cookieValue(value) {
      return value.split(';')[0];
    })
    .join('; ');
}

async function socialCallback({
  provider,
  cookie = '',
}: {
  provider: SignInProvider;
  cookie?: string;
}) {
  const started = await auth.handler(
    new Request(`${ORIGIN}/api/auth/sign-in/social`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN, cookie },
      body: JSON.stringify({
        provider,
        callbackURL: `${ORIGIN}/signed-in`,
        disableRedirect: true,
      }),
    }),
  );
  assert.equal(started.status, StatusMap.OK, await started.clone().text());
  const { url } = (await started.json()) as { url: string };
  const authorization = new URL(url);
  if (provider === SignInProvider.Google) {
    assert.equal(authorization.origin, 'https://accounts.google.com');
    assert.equal(
      authorization.searchParams.get('redirect_uri'),
      `${ORIGIN}/api/auth/callback/google`,
    );
    assert.deepEqual(authorization.searchParams.get('scope')?.split(' ').sort(), [
      'email',
      'openid',
      'profile',
    ]);
    googleNonce = authorization.searchParams.get('nonce');
  }
  if (provider === SignInProvider.AgentID) {
    agentIdProvider.authorize({
      url: authorization,
      callback: `${ORIGIN}/api/auth/callback/agentid`,
    });
  }
  const state = authorization.searchParams.get('state');
  assert.ok(state);
  return auth.handler(
    new Request(
      `${ORIGIN}/api/auth/callback/${provider}?code=test-code&state=${encodeURIComponent(state)}`,
      {
        headers: { cookie: [cookie, cookies(started.headers)].filter(Boolean).join('; ') },
      },
    ),
  );
}

async function socialLogin(input: Parameters<typeof socialCallback>[0]) {
  const callback = await socialCallback(input);
  assert.equal(callback.status, StatusMap.Found);
  assert.equal(callback.headers.get('location'), `${ORIGIN}/signed-in`);
  const session = await auth.api.getSession({
    headers: new Headers({ cookie: cookies(callback.headers) }),
  });
  assert.ok(session);
  return { session, cookie: cookies(callback.headers) };
}

try {
  const signup = await socialLogin({ provider: SignInProvider.GitHub });
  assert.equal(signup.session.user.email, `github-${NEW_GITHUB_ID}@example.test`);
  const [newAccount] =
    await sql`SELECT "providerId", "accountId" FROM auth.account WHERE "userId" = ${signup.session.user.id}`;
  assert.equal(newAccount.providerId, 'github');
  assert.equal(newAccount.accountId, String(NEW_GITHUB_ID));

  await sql`INSERT INTO auth."user" (id,name,email,"emailVerified","createdAt")
    VALUES (${LEGACY_USER_ID}, 'Existing owner', ${`github-${LEGACY_GITHUB_ID}@example.test`}, true, ${LEGACY_CREATED_AT})`;
  await sql`INSERT INTO auth.account (id,"accountId","providerId","userId","updatedAt") VALUES (${LEGACY_ACCOUNT_ID},${String(LEGACY_GITHUB_ID)},'github',${LEGACY_USER_ID},now())`;
  githubId = LEGACY_GITHUB_ID;
  const returning = await socialLogin({ provider: SignInProvider.GitHub });
  assert.equal(returning.session.user.id, LEGACY_USER_ID);
  const [legacyAccount] =
    await sql`SELECT id, "providerId", "accountId" FROM auth.account WHERE "userId" = ${LEGACY_USER_ID}`;
  assert.deepEqual(legacyAccount, {
    id: LEGACY_ACCOUNT_ID,
    providerId: 'github',
    accountId: String(LEGACY_GITHUB_ID),
  });

  const anonymous = await auth.api.signInAnonymous({ returnHeaders: true });
  githubId = ANONYMOUS_GITHUB_ID;
  const upgraded = await socialLogin({
    provider: SignInProvider.GitHub,
    cookie: cookies(anonymous.headers),
  });
  assert.notEqual(upgraded.session.user.isAnonymous, true);
  assert.deepEqual(claims, [{ from: anonymous.response.user.id, to: upgraded.session.user.id }]);
  const [deletedAnonymous] =
    await sql`SELECT count(*)::integer AS count FROM auth."user" WHERE id=${anonymous.response.user.id}`;
  assert.equal(deletedAnonymous.count, 0);
  const googleAnonymous = await auth.api.signInAnonymous({ returnHeaders: true });
  const googleSignup = await socialLogin({
    provider: SignInProvider.Google,
    cookie: cookies(googleAnonymous.headers),
  });
  assert.equal(googleSignup.session.user.emailVerified, true);
  assert.deepEqual(claims.at(-1), {
    from: googleAnonymous.response.user.id,
    to: googleSignup.session.user.id,
  });
  const googleReturn = await socialLogin({ provider: SignInProvider.Google });
  assert.equal(googleReturn.session.user.id, googleSignup.session.user.id);

  googleProfile.sub = 'workspace-owner';
  googleProfile.email = returning.session.user.email;
  googleProfile.hd = 'example.test';
  const linked = await socialLogin({ provider: SignInProvider.Google });
  assert.equal(linked.session.user.id, LEGACY_USER_ID);

  googleProfile.sub = 'external-owner';
  googleProfile.email = 'external@other.test';
  googleProfile.hd = undefined;
  const external = await socialLogin({ provider: SignInProvider.Google });
  assert.equal(external.session.user.emailVerified, false);

  const agentId = { provider: SignInProvider.AgentID };
  const agentAnonymous = await auth.api.signInAnonymous({ returnHeaders: true });
  const agentSignup = await socialLogin({ ...agentId, cookie: cookies(agentAnonymous.headers) });
  assert.equal(agentSignup.session.user.email, agentIdProvider.profile.email);
  assert.equal(agentSignup.session.user.emailVerified, false);
  assert.notEqual(agentSignup.session.user.isAnonymous, true);
  assert.deepEqual(claims.at(-1), {
    from: agentAnonymous.response.user.id,
    to: agentSignup.session.user.id,
  });
  const [agentAccount] = await sql`
    SELECT "providerId", "accountId" FROM auth.account WHERE "userId" = ${agentSignup.session.user.id}
  `;
  assert.equal(agentAccount.providerId, 'agentid');
  assert.equal(agentAccount.accountId, agentIdProvider.profile.sub);
  const agentReturn = await socialLogin(agentId);
  assert.equal(agentReturn.session.user.id, agentSignup.session.user.id);

  agentIdProvider.token.audience = 'different-relying-party';
  const wrongAudience = await socialCallback(agentId);
  assert.notEqual(wrongAudience.headers.get('location'), `${ORIGIN}/signed-in`);
  assert.equal(
    await auth.api.getSession({ headers: new Headers({ cookie: cookies(wrongAudience.headers) }) }),
    null,
  );

  agentIdProvider.token.audience = agentIdCredentials.AGENTID_CLIENT_ID;
  agentIdProvider.profile.sub = 'another-agent-id-subject';
  agentIdProvider.profile.email = returning.session.user.email;
  const emailCollision = await socialCallback(agentId);
  assert.notEqual(emailCollision.headers.get('location'), `${ORIGIN}/signed-in`);
  assert.equal(
    await auth.api.getSession({
      headers: new Headers({ cookie: cookies(emailCollision.headers) }),
    }),
    null,
  );

  const existingSession = await auth.api.getSession({
    headers: new Headers({ cookie: signup.cookie }),
  });
  assert.equal(existingSession?.user.id, signup.session.user.id);

  await auth.api.signInAnonymous();
  const accountCreations = await sql<{ id: string }[]>`
    SELECT id FROM auth."user"
    WHERE "isAnonymous" IS NOT TRUE AND "createdAt" >= ${REPORT_START}
  `;
  assert.deepEqual(
    accountCreations.map(({ id }) => id).sort(),
    [
      signup.session.user.id,
      upgraded.session.user.id,
      googleSignup.session.user.id,
      external.session.user.id,
      agentSignup.session.user.id,
    ].sort(),
  );
} finally {
  globalThis.fetch = originalFetch;
  await sql.end();
}
