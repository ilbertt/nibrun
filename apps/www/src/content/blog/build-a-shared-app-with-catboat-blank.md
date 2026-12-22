---
title: Build a shared app from scratch with CatBoat Blank
description: Make a volunteer sign-up sheet with an AI agent, then add a feature while people are using it.
date: 2026-12-22
---

Your Saturday market needs two people to set up, three to run the stall and two to clean up.
Volunteers should see which shifts still need help and be able to cancel their own sign-up
without deleting anyone else's.

CatBoat Blank gives you an empty page with sign-in, invitations, a SQLite database and live
updates already in place. You tell an AI agent how sign-ups should work. It proposes a change
to the running app. You try it and decide whether to make it live.

CatBoat stores the app's code and the sign-ups in the same SQLite file. On nibrun, that
file stays on disk across restarts and redeploys. You don't need a separate database service.

## Deploy the blank app

1. Open [CatBoat Blank](https://nibrun.com/apps/catboat-blank) and click **Deploy on nibrun**.
2. Use a password manager to generate at least 32 random letters and digits. Save the result
   and paste it into `ROOT_TOKEN`.
3. Deploy the app. When it's running, append `/in/<your-root-token>` to its URL,
   replacing `<your-root-token>` with the value you saved. Open that link to sign in as the owner.

Keep the owner link private. Anyone who opens it signs in as you.

## Connect your agent

The blank page shows a command for Claude Code. Click **Copy**, run the command in your
terminal, then start Claude Code in the same directory.

If you use another agent that supports the Model Context Protocol (MCP) over HTTP, add a
remote MCP server named `blank`. Use the URL at the end of the command.

Keep this **writer link** private too. The agent can read and edit live data with your
permissions, but it can't approve its own changes to the app.

## Build the sign-up sheet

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

## Invite a volunteer

Open your avatar menu, type a volunteer's name in **Invite** and press Enter. Click their name
to copy their sign-in link and send it to them privately.

Keep the sheet open and ask them to join setup. Their name should appear without a refresh.
Check that you can't cancel their sign-up. Now take the second spot yourself.

## Change the app without losing sign-ups

Once a shift fills up, volunteers have to scan past it to find work. Ask the agent:

```
Use the blank MCP server.
Propose an “Open shifts only”
checkbox. Leave it unchecked
by default. When checked,
hide full shifts. Keep all
existing sign-ups.
```

Open **Preview** and check the box. Setup should disappear. Uncheck it, cancel your spot
and turn the filter back on. Setup should now appear with one opening.

Your volunteer still sees a full shift. The preview runs on a copy of the live database.
When you click **Approve**, CatBoat applies the proposed change, not the actions you took
while testing it. The team gets the filter and both of you are still signed up.
