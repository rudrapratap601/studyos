import type { MetadataRoute } from 'next';

// Lets StudyOS be installed as an app on phones and desktops.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'StudyOS',
    short_name: 'StudyOS',
    description: 'Your private learning workspace for courses, planning and practice.',
    start_url: '/app',
    display: 'standalone',
    background_color: '#faf8f5',
    theme_color: '#1c1917',
    icons: [
      { src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/brand/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
