import type { MetadataRoute } from "next";
import { siteUrl } from "../lib/site-meta";

/** The landing page can be found; everything behind a sign-in is private and asked to stay out of search. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/workspace", "/account", "/auth", "/join", "/offline"] },
    sitemap: new URL("/sitemap.xml", siteUrl()).toString(),
  };
}
