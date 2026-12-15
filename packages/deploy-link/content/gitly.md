Gitly is a lightweight, self-hosted Git forge. This preset uses SQLite, serves the web interface
and Git over HTTPS, and keeps repositories and user data on the persistent volume. SSH and the
separate CI runner are not included.

## Set up the administrator before deploying

Gitly makes the first registered user an administrator. Initialize your account locally before
making the app public.

1. Copy the full **Image reference** from the deploy form and substitute it for `IMAGE` below.
   Run the image with a local-only port and a dedicated data directory:

   ```sh
   mkdir -p gitly-data
   docker run --rm --platform linux/amd64 -p 127.0.0.1:8080:8080 \
     --user "$(id -u):$(id -g)" -v "$PWD/gitly-data:/app/data" IMAGE
   ```

2. Open `http://localhost:8080/register` and register your administrator account. Confirm you can
   reach `/admin`, then stop the container.
3. Archive the **contents** of `gitly-data` so `gitly.sqlite` is at the root:

   ```sh
   tar -C gitly-data -czf gitly-data.tar.gz .
   ```

4. Upload the archive under **Initial data** and deploy. Keep the archive private. Sign in at your
   nibrun URL, create a repository, and use the HTTPS clone URL displayed by Gitly.
