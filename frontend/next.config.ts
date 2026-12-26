import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  reactCompiler: true,
  // Every route is a prerendered shell that links fetch ahead of the click;
  // pages read their ids in the browser, so opening one waits for no server.
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
