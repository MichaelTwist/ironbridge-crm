import type { MetadataRoute } from 'next';

/** The preview is not for search engines (PR 31): nothing may be indexed. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', disallow: '/' } };
}
