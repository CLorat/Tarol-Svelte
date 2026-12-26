# The component catalogue as static files on :8080, for the test site https://svelte.dev.lorat.eu (SV-56, deployed by
# CLorat/tarol-deploy). It takes the Pages build (VITE_TAROL_PAGES=1, no backend) that pages.yml has already built and checked:
#
#   pnpm --filter "./packages/**" build && VITE_TAROL_PAGES=1 pnpm --filter @clorat/tarol-docs build
#   docker build --build-arg CADDY="$(eng/image.sh caddy)" -t tarol-svelte-docs apps/docs

# caddy's version stands in eng/images/Dockerfile, which Dependabot raises
ARG CADDY
FROM ${CADDY}
LABEL org.opencontainers.image.source=https://github.com/CLorat/Tarol-Svelte \
      org.opencontainers.image.description="The component catalogue of tarol-svelte"
COPY dist /srv
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s \
  CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/"]
CMD ["caddy", "file-server", "--root", "/srv", "--listen", ":8080"]
