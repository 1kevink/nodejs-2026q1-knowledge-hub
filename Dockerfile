FROM node:24-alpine AS base
RUN apk add --no-cache curl

# Stage 1: Build
FROM base AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# Stage 2: Production
FROM base AS production
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY package*.json ./
COPY prisma ./prisma
RUN npm install
RUN npx prisma generate

ENV NODE_ENV=production
EXPOSE 3000

# Create a non-root user and switch to it
RUN addgroup --system appgroup && adduser --system --ingroup appgroup appuser
USER appuser

CMD ["node", "dist/src/main.js"]