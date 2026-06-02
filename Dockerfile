# Official Playwright image ships Chromium + all system deps preinstalled —
# the reliable way to run headless browsers on Render.
FROM mcr.microsoft.com/playwright:v1.48.0-jammy

WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .

# Render injects PORT; the app reads it. Expose for clarity.
EXPOSE 10000
CMD ["node", "server.js"]
