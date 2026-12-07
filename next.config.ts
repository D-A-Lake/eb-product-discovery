import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components: static shell + 'use cache' + streamed dynamic holes.
  // Used so shared product content is cached while subsidiary prices stream.
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
