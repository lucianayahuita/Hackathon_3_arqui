# Solo para el perfil "full". Los rewrites se resuelven en build: MS*_URL se pasan como build args.
FROM node:22-alpine AS build
WORKDIR /app
ARG MS1_URL=http://ms-modulo1:3001
ARG MS2_URL=http://ms-modulo2:3002
ARG MS3_URL=http://ms-modulo3:3003
ARG MS4_URL=http://ms-modulo4:3004
ARG MS5_URL=http://ms-modulo5:3005
ARG MS6_URL=http://ms-modulo6:3006
ENV NEXT_OUTPUT=standalone
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
CMD ["node", "server.js"]
