import { withWorkflow } from 'workflow/next'

/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['@napi-rs/canvas', '@react-pdf/renderer'],
  outputFileTracingIncludes: {
    '/student/library': ['./.v0-cms/library-*/**/*.md'],
    '/student/library/**': ['./.v0-cms/library-*/**/*.md'],
    '/api/student/results/**': [
      './node_modules/@fontsource/noto-sans/files/noto-sans-latin-{400,700}-normal.woff',
      './node_modules/@fontsource/noto-sans/files/noto-sans-greek-400-normal.woff',
      './node_modules/@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-400-normal.woff',
      './node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff',
    ],
  },
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
        ],
      },
    ]
  },
}

export default withWorkflow(nextConfig)
