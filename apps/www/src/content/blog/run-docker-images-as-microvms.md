---
title: Run Docker images as microVMs on nibrun
description: How nibrunner turns a Docker image into a filesystem for Firecracker, with Uptime Kuma as a working example.
date: 2026-12-03
---

You can now deploy a public Linux amd64 Docker image to nibrun. We added Uptime Kuma to the
catalog this way. Its maintainers already ship Node, the server code and its dependencies in
one image. We use that image as published and run the server in its own Firecracker microVM.

## What nibrunner does with the image

A Docker image describes a filesystem as a series of changes. One layer might install a
package and the next might delete one of its files. That second layer contains a deletion
marker, called a whiteout, telling the unpacker which file to remove.

nibrunner, the engine behind nibrun, does that work on the host. It pulls the image by
digest, selects the Linux amd64 manifest if the digest points to a multi-platform index,
and verifies the layers it downloads. It flattens those
layers into a single ext4 filesystem and caches it by digest. Two apps using the same
image on the same host can reuse that filesystem. [nibrunner's layer documentation](https://nibrunner.dev/docs/guides/layers#from-an-oci-image)

Firecracker boots a guest kernel for each app. Inside the VM, the guest mounts the prepared
filesystem read-only above its Debian base, with the app's writable volume on top. The guest
then starts the program you configured. Docker itself plays no part in booting the VM or
running the process.

## Starting Uptime Kuma

To deploy your own image, choose **Container image** on the deploy screen and enter the
full registry reference pinned to a SHA-256 digest. Set the working directory, HTTP port
and environment variables your app needs. nibrun also asks for the program and arguments
you'd normally get from `ENTRYPOINT` and `CMD`. If your image uses an entrypoint script for
setup, include it in the command. The process runs as UID 65534, so check that this user
can write to the app's data directory.

Our Uptime Kuma preset uses the upstream slim rootless image and runs this command from `/app`.

```sh
/usr/local/bin/node server/server.js
```

The preset tells Kuma to listen on `0.0.0.0:3001` and points `DATA_DIR` at the persistent
volume. Choose SQLite on first launch and Kuma stores your monitors and their history there.
That database survives an image update. For continuous monitoring, enable **Always on** so
Kuma keeps checking your sites between visits.

[Deploy Uptime Kuma on nibrun](https://nibrun.com/deploy/uptime-kuma)
