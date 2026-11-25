import { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Astra AI — Unrestricted Intelligence',
    short_name: 'Astra AI',
    description: 'The most advanced unrestricted AI companion. Canvas, Vision, Thinking — all in one.',
    start_url: '/',
    display: 'standalone',
    background_color: '#212121',
    theme_color: '#000000',
    icons: [
      {
        src: '/ASTRA_LOGO.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/ASTRA_LOGO.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}
