import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Vetra',
    short_name: 'Vetra',
    description:
      'Bancos, gastos, faturas, assinaturas e cofrinhos num lugar só.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#030303',
    theme_color: '#030303',
    categories: ['finance', 'productivity'],
    lang: 'pt-BR',
    icons: [
      {
        src: '/logos/vetra-icon-512.png?v=8',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/logos/vetra-icon-maskable-512.png?v=8',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
