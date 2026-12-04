import type { MetadataRoute } from 'next';
import { getPublicAppUrl } from '@/src/lib/env';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getPublicAppUrl();
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/trajets', '/planner', '/install', '/legal'],
        disallow: [
          '/api/',
          '/messages',
          '/my-offers',
          '/profile',
          '/favorites',
          '/onboarding',
          '/report',
          '/auth',
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
