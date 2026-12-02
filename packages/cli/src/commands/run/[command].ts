import { defineCommand } from '@parshjs/core';
import { imageFromReference } from '@repo/app-operations';
import { z } from 'zod';
import { DEPLOYMENT_APP_ID_FLAG, GITHUB_TRUSTED_OIDC_FLAG, SHARED_OPTIONS } from '#config.ts';
import { selectApp } from '#lib/apps.ts';
import { parseCommandLine } from '#lib/command-line.ts';
import { requireSignedIn } from '#lib/credentials.ts';
import { binaryFrom, deploy } from '#lib/deploy.ts';
import { UsageError } from '#lib/errors.ts';
import {
  deployWithGitHubOidc,
  GITHUB_OIDC_DEPLOYMENT_OUTPUT,
} from '#lib/github-oidc-deployment.ts';
import { initialDataFrom } from '#lib/initial-data.ts';
import { ACCESS_OPTIONS, accessFrom } from '#lib/jwt-access.ts';
import { createOutput } from '#lib/output.ts';
import { completeOptions } from '#lib/plan.ts';
import { RELEASE_OUTPUT } from '#lib/release.ts';

// parsh spells a flag exactly as its key, and this one is read back out of the options it was
// declared in — so the two halves are one name rather than two spellings of it.
const DATA_FOLDER_FLAG = 'data-folder';

export const command = defineCommand('run [command]', {
  description:
    'Deploy a compiled binary or a public digest-pinned OCI image and run it, from this machine or from an https url nibrun fetches it at. Quote the binary with its arguments to pass them on: nib run "./my-server serve --port 8080". Every option a deploy takes is listed by nib run anything --help — any word will do in place of the binary, because the help does not read it.',
  params: {
    command: { schema: z.string().min(1) },
  },
  options: {
    ...ACCESS_OPTIONS,
    image: {
      schema: z.boolean().optional(),
      description:
        'Run a public Linux amd64 OCI image pinned as registry/repository@sha256:digest.',
    },
    program: {
      schema: z.string().optional(),
      description:
        'Absolute program path inside the image. Required with --image; image ENTRYPOINT and CMD are not imported.',
    },
    'working-directory': {
      schema: z.string().optional(),
      description: 'Working directory inside the image. Defaults to /app. Only with --image.',
    },
    [GITHUB_TRUSTED_OIDC_FLAG]: {
      schema: z.boolean().optional(),
      hidden: true,
    },
    [DEPLOYMENT_APP_ID_FLAG]: {
      schema: z.string().min(1).optional(),
      hidden: true,
    },
    [SHARED_OPTIONS.app.name]: {
      ...SHARED_OPTIONS.app.option,
      description:
        'Name of an existing app to deploy onto, or its slug where two share a name. Asked for when omitted.',
    },
    [SHARED_OPTIONS.name.name]: {
      ...SHARED_OPTIONS.name.option,
      description: 'Name for the new app. Defaults to the binary filename.',
    },
    sha256: {
      schema: z.string().optional(),
      description:
        'What the file at the url should hash to, as its release publishes it — for an archive, the archive rather than the executable inside it. nibrun refuses a download that hashes to anything else. Only for a url: a file on this machine is not fetched.',
    },
    [DATA_FOLDER_FLAG]: {
      schema: z.string().optional(),
      description:
        "A folder on this machine the app's data/ is created holding, a local .tar.gz or .zip already holding it, or an https archive url nibrun fetches. A folder is packed here; either way it is the root of the archive that becomes the root of data/, so a folder is not itself a directory inside it. Only for an app being created: the data of one that already exists was created when it was.",
    },
    [SHARED_OPTIONS.port.name]: SHARED_OPTIONS.port.option,
    [SHARED_OPTIONS.env.name]: SHARED_OPTIONS.env.option,
    [SHARED_OPTIONS.unset.name]: SHARED_OPTIONS.unset.option,
    [SHARED_OPTIONS.detach.name]: SHARED_OPTIONS.detach.option,
  },
  beforeHandler: ({ context, options }) => {
    if (options[GITHUB_TRUSTED_OIDC_FLAG] === true) {
      return;
    }
    if (options[DEPLOYMENT_APP_ID_FLAG] !== undefined) {
      throw new UsageError(`--${DEPLOYMENT_APP_ID_FLAG} requires --${GITHUB_TRUSTED_OIDC_FLAG}.`);
    }
    return requireSignedIn(context);
  },
  handler: async ({ params, options, context, print, rootOptions }) => {
    const { binarySource, args } = parseCommandLine(params.command);
    const registryImage = runImage({ reference: binarySource, options });
    if (options[GITHUB_TRUSTED_OIDC_FLAG] === true) {
      const { emit } = createOutput({
        output: GITHUB_OIDC_DEPLOYMENT_OUTPUT,
        print,
        json: rootOptions.json,
      });
      emit(
        await deployWithGitHubOidc({
          source: registryImage ?? binarySource,
          args,
          options,
          apiUrl: context.apiUrl,
        }),
      );
      return;
    }
    // parsh names an option as it is typed, so a flag with hyphens in it does not arrive under the
    // name the deploy takes and has to be renamed rather than spread through.
    const {
      [GITHUB_TRUSTED_OIDC_FLAG]: _githubTrustedOidc,
      [DEPLOYMENT_APP_ID_FLAG]: _appId,
      detach,
      sha256,
      image: _image,
      program: _program,
      'working-directory': _workingDirectory,
      [DATA_FOLDER_FLAG]: dataFolderPath,
      ...flags
    } = options;
    const access = accessFrom(options);
    const { api } = context;

    const { interactive, ui, emit } = createOutput({
      output: RELEASE_OUTPUT,
      print,
      json: rootOptions.json,
    });

    // Before anything is asked, so a path nobody can read costs one line rather than a
    // questionnaire whose answers are then thrown away. A url is not opened here at all: the api
    // is the end that fetches it, and it is the end that says whether it could.
    const binary = registryImage ?? (await binaryFrom({ source: binarySource, sha256 }));
    const dataFolder = await initialDataFrom({ path: dataFolderPath, app: flags.app });
    ui.open('nib run');
    const app =
      flags.app === undefined ? undefined : await selectApp({ api, name: flags.app, interactive });
    const given = { ...flags, app, dataFolder };

    const resolved = interactive
      ? await completeOptions({ api, options: given, binarySource, args })
      : given;

    if (resolved.app === undefined) {
      ui.step(
        'New apps sleep after five minutes without incoming traffic. Background jobs and timers do not run while asleep; activation cannot currently be changed.',
      );
    }

    emit(await deploy({ ...resolved, access, api, ui, binary, args, detach }));
  },
});

function runImage({
  reference,
  options: { image, program, 'working-directory': workingDirectory, sha256 },
}: {
  reference: string;
  options: {
    image: boolean | undefined;
    program: string | undefined;
    'working-directory': string | undefined;
    sha256: string | undefined;
  };
}) {
  if (!image) {
    if (program !== undefined || workingDirectory !== undefined) {
      throw new UsageError('--program and --working-directory require --image.');
    }
    return undefined;
  }
  if (program === undefined || sha256 !== undefined) {
    throw new UsageError(
      '--image requires --program and a digest in the image reference; omit --sha256.',
    );
  }
  return imageFromReference({ reference, program, workingDirectory: workingDirectory ?? '/app' });
}
