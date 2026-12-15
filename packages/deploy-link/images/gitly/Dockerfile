# Build from the pinned Gitly checkout: 5caafe986aa6445e9b76b422435e8945cad76742.
FROM debian:trixie-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates curl gcc libc6-dev libsqlite3-dev libssl-dev pkg-config sassc unzip \
    && rm -rf /var/lib/apt/lists/*
RUN curl --fail --silent --show-error --location \
    https://github.com/vlang/v/releases/download/0.5.3/v_linux.zip --output /tmp/v.zip \
    && unzip -q /tmp/v.zip -d /opt && rm /tmp/v.zip
WORKDIR /build
COPY . .
RUN sassc static/css/gitly.scss static/css/gitly.css \
    && /opt/v/v -cc gcc -d sqlite -d use_openssl -o /build/gitly .

FROM debian:trixie-slim
LABEL org.opencontainers.image.source="https://github.com/gitlylabs/gitly" \
      org.opencontainers.image.revision="5caafe986aa6445e9b76b422435e8945cad76742"
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates git libssl3t64 sqlite3 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /build/gitly /app/gitly
COPY --from=build /build/static /app/static
COPY --from=build /build/config.json /app/config.json
COPY --from=build /build/LICENSE /app/LICENSE
RUN sed -i 's/"cookie_secure": false/"cookie_secure": true/' config.json \
    && ln -s /tmp /app/logs
ENV HOME=/app/data \
    GITLY_SQLITE_PATH=/app/data/gitly.sqlite \
    GITLY_REPO_STORAGE_PATH=/app/data/repos \
    GITLY_ARCHIVE_PATH=/app/data/archives \
    GITLY_AVATARS_PATH=/app/data/avatars
COPY --chmod=755 <<'START' /app/nibrun-start
#!/bin/sh
set -eu
if ! admin=$(sqlite3 -readonly "$GITLY_SQLITE_PATH" \
    'SELECT 1 FROM User WHERE is_admin AND is_registered AND NOT is_blocked LIMIT 1') ||
    [ "$admin" != 1 ]; then
    echo 'Upload a Gitly database with an administrator as Initial data.' >&2
    exit 1
fi
exec /app/gitly
START
ENTRYPOINT ["/app/gitly"]
