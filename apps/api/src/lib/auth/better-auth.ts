import { agentid } from '@agentmail/agentid-better-auth';
import { apiKey } from '@better-auth/api-key';
import { cimd } from '@better-auth/cimd';
import { mcp } from '@better-auth/mcp';
import { SignInProvider } from '@repo/api-constants';
import { Value } from '@sinclair/typebox/value';
import { type BetterAuthOptions, betterAuth } from 'better-auth';
import { anonymous, bearer, deviceAuthorization, genericOAuth, jwt } from 'better-auth/plugins';
import { type OwnerId, OwnerIdSchema } from '#lib/api/identifiers.ts';
import {
  protectShortLivedDeploymentTokens,
  shortLivedDeploymentTokenConfiguration,
} from '#lib/auth/deployment-api-keys.ts';
import { OAUTH_ISSUER } from '#lib/auth/oauth-issuer.ts';
import { AUTH_BASE_PATH, AUTH_JWKS_PATH } from '#lib/auth/paths.ts';
import { env } from '#lib/env.ts';
import { MCP_RESOURCE, MCP_SCOPE } from '#lib/mcp/auth.ts';
import { fetchClientMetadataResource } from '#lib/mcp/cimd-transport.ts';
import type { AppsService } from '#services/apps.service.ts';

const DEVICE_VERIFICATION_PATH = '/device';

/**
 * A stranger who signed in with an identity, and the person they now are. Whatever the stranger
 * held is the person's to keep, and moving it is the caller's — better-auth deletes the stranger
 * the moment the hook returns.
 */
export type AccountLink = { from: OwnerId; to: OwnerId };

/** What signing in needs of the apps service, and nothing else it can do. */
export type AppClaimServiceContract = Pick<AppsService, 'claim'>;

/**
 * A factory rather than an instance, so that what better-auth is given to call back into is
 * handed to it where the rest of the graph is wired — `src/services/plugins.ts` — rather than
 * reached for from here. The one instance the api serves is made there; the schema the CLI
 * prints is read off another, in `scripts/auth-schema.ts`, with nothing behind it.
 */
export function createAuth({
  appsService,
  database,
}: {
  appsService: AppClaimServiceContract;
  database: NonNullable<BetterAuthOptions['database']>;
}) {
  return betterAuth({
    database,
    baseURL: env.BASE_URL.origin,
    basePath: AUTH_BASE_PATH,
    secret: env.BETTER_AUTH_SECRET,
    disabledPaths: ['/token'],
    hooks: { before: protectShortLivedDeploymentTokens },
    emailAndPassword: { enabled: true, disableSignUp: true },
    socialProviders: {
      [SignInProvider.GitHub]: {
        clientId: env.GITHUB_CLIENT_ID,
        clientSecret: env.GITHUB_CLIENT_SECRET,
      },
      [SignInProvider.Google]: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        // Google only vouches for current mailbox ownership on Gmail and Workspace accounts.
        mapProfileToUser(profile) {
          return {
            emailVerified:
              profile.email_verified === true &&
              (profile.email.toLowerCase().endsWith('@gmail.com') || Boolean(profile.hd)),
          };
        },
      },
    },
    plugins: [
      genericOAuth({
        config: [
          {
            ...agentid({
              clientId: env.AGENTID_CLIENT_ID,
              clientSecret: env.AGENTID_CLIENT_SECRET,
            }),
            // An agent's inbox is contact information, not proof it owns another nibrun account.
            mapProfileToUser() {
              return { emailVerified: false };
            },
          },
        ],
      }),
      apiKey([shortLivedDeploymentTokenConfiguration]),
      jwt({
        jwt: { issuer: OAUTH_ISSUER },
        jwks: { jwksPath: AUTH_JWKS_PATH },
        disableSettingJwtHeader: true,
      }),
      mcp({
        loginPage: '/login',
        consentPage: '/consent',
        resource: MCP_RESOURCE.href,
        scopes: [MCP_SCOPE, 'offline_access'],
        grantTypes: ['authorization_code', 'refresh_token'],
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
        clientRegistrationDefaultApplicationType: 'infer',
        allowPublicClientPrelogin: true,
        clientPrivileges() {
          return false;
        },
        resourcePrivileges() {
          return false;
        },
      }),
      cimd({
        metadataProfile: 'mcp-2026-07-28',
        fetchClientMetadataResource,
      }),
      deviceAuthorization({ verificationUri: DEVICE_VERIFICATION_PATH }),
      bearer(),
      anonymous({
        async onLinkAccount({ anonymousUser, newUser }) {
          await appsService.claim({
            from: Value.Parse(OwnerIdSchema, anonymousUser.user.id),
            to: Value.Parse(OwnerIdSchema, newUser.user.id),
          });
        },
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
