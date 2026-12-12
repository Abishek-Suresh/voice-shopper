FROM node:22-alpine
WORKDIR /app

# Neural TTS (Pallavi / Swara / Sobhana / Neerja) needs Python + edge-tts on the host.
RUN apk add --no-cache python3 py3-pip \
  && pip3 install --no-cache-dir --break-system-packages edge-tts

COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js budget.js guard.js ./
COPY public ./public
COPY services/lib ./services/lib
COPY services/auth/server.js ./services/auth/server.js
COPY services/catalog/server.js ./services/catalog/server.js

ENV PORT=3000
EXPOSE 3000
CMD ["node", "server.js"]
