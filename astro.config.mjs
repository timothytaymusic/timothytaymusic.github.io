import { defineConfig } from "astro/config";

// When the custom domain is bought: change `site` to it and add public/CNAME
// containing just the domain. Every path stays the same, so App Store URLs
// only change host once.
export default defineConfig({
  site: "https://timothytaymusic.github.io",
  trailingSlash: "ignore",
});
