import { defineConfig } from "astro/config";

// Custom domain: DNS on Cloudflare (DNS only, not proxied), domain set in the
// repo's Settings > Pages. App Store URLs point at paths under this host.
export default defineConfig({
  site: "https://timothytay.dev",
  trailingSlash: "ignore",
});
