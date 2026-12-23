---
title: How to build an app with AI as a team
description: Build a volunteer sign-up app from scratch with Claude Code and CatBoat Blank on nibrun. Any member can propose a change. Only the owner can make it live.
date: 2026-12-22
---

Deploy CatBoat Blank on nibrun to run a single-binary SQLite app in its own Firecracker
microVM with persistent storage and an HTTPS URL, without Docker or server setup.
Teammates can propose changes with Claude Code or another MCP-compatible AI agent,
but only the owner can approve what goes live.

You run a Saturday market. Sam, one of the volunteers, wants the sign-up sheet to hide
full shifts. You want volunteers to see who they're working with, even after a shift fills up.

With CatBoat Blank, Sam can ask an AI agent to build the feature and show you a working
version right in the app. You can try it, ask for a revision or approve it for everyone.
Sam doesn't need your admin credentials. The team can keep signing up while you decide.

## Connect Claude Code to CatBoat over MCP

Follow the first two steps in the [CatBoat Blank quick start](https://nibrun.com/apps/catboat-blank)
to deploy the app and sign in as the owner.

The page is blank, but sign-in, invitations and live updates already work. CatBoat stores
the app's code and sign-ups in one SQLite file. On nibrun, that file survives restarts and
redeploys.

The blank page shows a command for Claude Code. Click **Copy**, run the command in your
terminal, then start Claude Code in the same directory.

If you use another agent that supports the Model Context Protocol (MCP) over HTTP, add a
remote MCP server named `blank`. Use the URL at the end of the command.

Keep this **writer link** private. The agent can read and edit live data with your
permissions, but it can't approve changes to the app.

## Build a volunteer sign-up app from a prompt

Give your agent this prompt:

```
Use the blank MCP server.
Propose one assembly for a
Saturday market sign-up sheet.

Set up: 2 people
Run the stall: 3 people
Clean up: 2 people

Show names and open spots
for each shift. Enforce these
rules in the database:
- No overbooking.
- One sign-up per member
  per shift.
- Members can cancel only
  their own sign-ups.
```

CatBoat calls a proposed change an **assembly**. It bundles the page and the database changes
that go with it. When **1 assembly** appears at the top right, click it and choose **Preview**.

Join the setup shift. You should see your name and one open spot. Check that you can't join
twice, then cancel. Both spots should be open again.

If a check fails, close the preview, tell the agent what happened and preview its revision.
When the sheet works, click **Approve**. CatBoat applies the change to the live app without
a rebuild or a second deployment.

## Invite a teammate to propose a change

Open your avatar menu, type `Sam` in **Invite** and press Enter. Click Sam's name to copy
their sign-in link and send it to them privately.

Ask Sam to join setup. Their name should appear on your screen without a refresh. Take the
second spot yourself. The shift is now full.

Sam can propose a change using their own agent. Here's what Sam does:

1. Open the avatar menu and type `Market` in **Link for an agent**. Press Enter.
2. Click **Market** to copy the private link. Add it to the agent as an HTTP MCP server
   named `blank`.
3. Give the agent this prompt:

```
Use the blank MCP server.
Propose a change to hide
full shifts on the sheet.
Keep all existing sign-ups.
```

## Review AI-generated changes before they go live

Open **1 assembly** on your screen and select **Preview**. Look for setup. If the draft
hides every full shift, neither of you can see your own shift or cancel your spot.

Close the preview without clicking **Approve**. The live sheet stays as it was. You can
leave the proposal unpublished, or ask Sam to have their agent revise the same draft:

```
Revise the pending assembly.
Add an “Open shifts only”
checkbox instead. Show all
shifts by default.
```

Preview the revision. Check the box. Setup should disappear. Uncheck it, cancel your
spot and turn the filter back on. Setup should reappear with one opening.

Sam still sees a full shift. The preview runs on a copy of the database, so your test
cancellation never reached the live sheet.

Click **Approve**. Everyone gets Sam's filter. Both of you are still signed up.

## How it runs on nibrun

nibrun runs CatBoat Blank with a single Bun binary in a dedicated Firecracker microVM
and sets up HTTPS automatically. The SQLite database stays in `data/` across restarts
and redeploys. To self-host elsewhere, export the binary, source and data as a `.tar.gz`
archive with one click in the dashboard.

Deploy [other single-binary apps](https://nibrun.com/apps) like PocketBase and Gitea
in one click, or deploy your own Linux x86-64 binary with `nib run`.
