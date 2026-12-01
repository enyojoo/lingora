import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Lingora",
    short_name: "Lingora",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait",
    categories: ["education", "lifestyle"],
    background_color: "#faf8f3",
    theme_color: "#28584b",
    icons: [192, 512].map((n) => ({
      src: "/lingora-" + n + ".png",
      sizes: n + "x" + n,
      type: "image/png",
    })),
  };
}
