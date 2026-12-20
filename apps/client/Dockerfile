FROM node:22-alpine AS build
WORKDIR /workspace/apps/client
COPY apps/client/package*.json ./
RUN npm ci
COPY apps/client/ ./
COPY assets/ /workspace/assets/
RUN npm run build

FROM nginx:1.27-alpine AS runtime
COPY apps/client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/apps/client/dist /usr/share/nginx/html
EXPOSE 4173
