# Build from the repository root (see docker-compose.yml): the app shares code with supabase/functions.
FROM node:24-slim AS build
WORKDIR /src/recipe-app
COPY recipe-app/package.json recipe-app/package-lock.json ./
RUN npm ci
COPY supabase/functions/import-recipe /src/supabase/functions/import-recipe
COPY recipe-app ./

# Vite writes these into the built files. All of them are public by design.
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
ARG VITE_IMPORT_API_URL
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL \
    VITE_SUPABASE_ANON_KEY=$VITE_SUPABASE_ANON_KEY \
    VITE_IMPORT_API_URL=$VITE_IMPORT_API_URL
RUN npm run build

FROM nginx:1.29-alpine
COPY recipe-app/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/recipe-app/dist /usr/share/nginx/html/recipe-app
