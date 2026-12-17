import type { MetadataRoute } from "next";

// Lets "Add to Home Screen" open the app full screen, like a real app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Money Coach",
    short_name: "Money",
    start_url: "/",
    display: "standalone",
    background_color: "#fbf5ea",
    theme_color: "#fbf5ea",
    icons: [{ src: "/icon", sizes: "512x512", type: "image/png" }],
  };
}
