export default defineNuxtPlugin(() => {
  const config = useRuntimeConfig();
  const baseURL = config.app.baseURL.endsWith('/')
    ? config.app.baseURL
    : `${config.app.baseURL}/`;

  // Nuxt mounts server routes under app.baseURL, so keep the client and SSR
  // fetcher in sync with the runtime-configured mount path.
  const api = $fetch.create({
    baseURL: `${baseURL}api`,
  });

  return {
    provide: { api },
  };
});
