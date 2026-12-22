# ReelDesk server: Node + Chromium (from the Playwright image) + ffmpeg + espeak-ng + zip
FROM mcr.microsoft.com/playwright:v1.63.0-noble
ENV NODE_ENV=production DATA_DIR=/data PORT=3200
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg espeak-ng zip fonts-noto-color-emoji \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
# (the optional "ca" secret is only for building behind a company proxy)
RUN --mount=type=secret,id=ca,required=false \
    if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca npm_config_cafile=/run/secrets/ca; fi; \
    npm ci --omit=dev --no-audit --no-fund
COPY src ./src
COPY public ./public
COPY docs ./docs
RUN mkdir -p /data && chown -R pwuser:pwuser /data
USER pwuser
VOLUME /data
EXPOSE 3200
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:3200/manifest.webmanifest').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--no-warnings", "src/server.js"]
