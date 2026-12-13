import assert from 'node:assert/strict';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';

const ISSUER = 'https://auth.agentid.com';

export const agentIdCredentials = {
  AGENTID_CLIENT_ID: 'nibrun-agentid-test',
  AGENTID_CLIENT_SECRET: 'nibrun-agentid-test-secret',
};

export async function createAgentIdProvider() {
  const keys = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(keys.publicKey)), kid: 'test-agentid-key', alg: 'RS256' };
  const profile = {
    sub: 'agent-id-subject',
    email: 'agent-id@agentmail.test',
    name: 'Test agent',
    email_verified: true,
  };
  const token = { audience: agentIdCredentials.AGENTID_CLIENT_ID };
  let codeChallenge: string | null = null;

  function authorize({ url, callback }: { url: URL; callback: string }) {
    assert.equal(url.origin + url.pathname, `${ISSUER}/v0/authorize`);
    assert.equal(url.searchParams.get('redirect_uri'), callback);
    assert.deepEqual(url.searchParams.get('scope')?.split(' ').sort(), [
      'email',
      'openid',
      'profile',
    ]);
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    codeChallenge = url.searchParams.get('code_challenge');
    assert.ok(codeChallenge);
  }

  async function exchange(request: Request) {
    const { AGENTID_CLIENT_ID, AGENTID_CLIENT_SECRET } = agentIdCredentials;
    assert.equal(
      request.headers.get('authorization'),
      `Basic ${btoa(`${AGENTID_CLIENT_ID}:${AGENTID_CLIENT_SECRET}`)}`,
    );
    const form = await request.formData();
    const verifier = form.get('code_verifier');
    assert.ok(typeof verifier === 'string');
    assert.equal(
      new Bun.CryptoHasher('sha256').update(verifier).digest('base64url'),
      codeChallenge,
    );
    const idToken = await new SignJWT({})
      .setSubject(profile.sub)
      .setProtectedHeader({ alg: 'RS256', kid: jwk.kid })
      .setIssuer(ISSUER)
      .setAudience(token.audience)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(keys.privateKey);
    return Response.json({
      id_token: idToken,
      access_token: 'test-agentid-token',
      token_type: 'Bearer',
    });
  }

  function respond(request: Request): Response | Promise<Response> {
    switch (request.url) {
      case `${ISSUER}/.well-known/openid-configuration`:
        return Response.json({
          issuer: ISSUER,
          authorization_endpoint: `${ISSUER}/v0/authorize`,
          token_endpoint: `${ISSUER}/v0/token`,
          userinfo_endpoint: `${ISSUER}/v0/userinfo`,
          jwks_uri: `${ISSUER}/v0/jwks.json`,
          id_token_signing_alg_values_supported: ['RS256'],
        });
      case `${ISSUER}/v0/jwks.json`:
        return Response.json({ keys: [jwk] });
      case `${ISSUER}/v0/token`:
        return exchange(request);
      case `${ISSUER}/v0/userinfo`:
        assert.equal(request.headers.get('authorization'), 'Bearer test-agentid-token');
        return Response.json(profile);
      default:
        throw new Error(`Unexpected AgentID endpoint: ${request.url}`);
    }
  }

  return { issuer: ISSUER, authorize, respond, profile, token };
}
