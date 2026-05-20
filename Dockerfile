# ============================================================
# FULLTECH PDF SERVICE - Dockerfile
# Basado en node:20-bookworm para EasyPanel
# ============================================================

FROM node:20-bookworm

# ============================================================
# INSTALAR DEPENDENCIAS DE PUPPETEER EN DEBIAN
# ============================================================
RUN apt-get update && apt-get install -y \
    chromium \
    chromium-sandbox \
    libnss3 \
    libnspr4 \
    libatk1.0-0 \
    libatk-bridge2.0-0 \
    libcups2 \
    libdrm2 \
    libdbus-1-3 \
    libxkbcommon0 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxrandr2 \
    libgbm1 \
    libpango-1.0-0 \
    libcairo2 \
    libasound2 \
    --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

# ============================================================
# CONFIGURAR PUPPETEER PARA USAR CHROMIUM DEL SISTEMA
# ============================================================
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true

# ============================================================
# CREAR DIRECTORIO DE TRABAJO
# ============================================================
WORKDIR /app

# ============================================================
# COPIAR ARCHIVOS DEL PROYECTO
# ============================================================
COPY package.json package-lock.json* ./

# ============================================================
# INSTALAR DEPENDENCIAS DE NODE
# ============================================================
RUN npm install --omit=dev

# ============================================================
# COPIAR CÓDIGO FUENTE
# ============================================================
COPY . .

# ============================================================
# CREAR DIRECTORIO PARA PDFs
# ============================================================
RUN mkdir -p public/pdfs

# ============================================================
# EXPONER PUERTO
# ============================================================
EXPOSE 3000

# ============================================================
# COMANDO DE INICIO
# ============================================================
CMD ["node", "server.js"]
