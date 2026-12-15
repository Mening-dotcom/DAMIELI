/** @type {import('next').NextConfig} */
const path = require('path')

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' }, // clickjacking
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  // Conservative CSP: hardens framing/base/plugins/form targets without
  // breaking Next's inline scripts or the app's inline styles.
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
]

const nextConfig = {
  turbopack: {
    root: __dirname,
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
}

module.exports = nextConfig
