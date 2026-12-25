# Two targets. Credentials are passed at run time (docker run -e), never copied in or built in.
#   deps: Node, the browsers and node_modules, no source. CI pushes it, tagged by a hash of package-lock.json, .nvmrc
#         and this file, checks the code out inside it and links node_modules (see docker-tests.yml).
#   test: deps plus the source, for npm run docker:test on a laptop.

# Must match @playwright/test in package-lock.json and .nvmrc. The deps build fails if either drifts.
ARG PLAYWRIGHT_VERSION=1.64.0
ARG NODE_VERSION=22.24.0

FROM node:${NODE_VERSION}-bookworm-slim AS node

FROM mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble AS deps

# The Playwright image ships a newer Node major than .nvmrc. /usr/local/bin comes first in PATH, so this one wins.
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/npm
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
  && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

WORKDIR /app

# Reinstalled only when a package file changes.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund && npm cache clean --force

# launch() needs the exact browser build of the installed Playwright, so this catches a version mismatch at build time.
COPY .nvmrc ./
RUN test "$(node -v)" = "v$(cat .nvmrc)" || { echo "Node $(node -v) does not match .nvmrc"; exit 1; } \
  && node -e "require('@playwright/test').chromium.launch().then((b) => b.close())"

FROM deps AS test

COPY . .

CMD ["npx", "playwright", "test"]
