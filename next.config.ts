import type {NextConfig} from 'next';


const nextConfig: NextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: [
    'ais-dev-jp5kll2oalpvsurc5y6ded-532625066177.asia-east1.run.app',
    'ais-pre-jp5kll2oalpvsurc5y6ded-532625066177.asia-east1.run.app',
    'ais-dev-cepxpuxysbegyh2fp4v2cc-11693443740.asia-southeast1.run.app',
    'ais-pre-cepxpuxysbegyh2fp4v2cc-11693443740.asia-southeast1.run.app',
    '*.asia-east1.run.app',
    '*.asia-southeast1.run.app',
  ],
  experimental: {
    workerThreads: false,
    cpus: 1,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  serverExternalPackages: [
    '@whiskeysockets/baileys',
    'firebase-admin',
    'pino',
    'qrcode-terminal',
    '@google/genai'
  ],
  webpack: (config, { dev }) => {
    config.cache = false;
    if (config.resolve) {
      config.resolve.symlinks = false;
    }
    if (dev) {
      config.watchOptions = {
        ...config.watchOptions,
        ignored: [
          '**/node_modules/**',
          '**/.git/**',
          '**/server/data/**',
          '**/baileys_auth_garut/**'
        ],
      };
    }
    return config;
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'www.wisatagunung.com',
        port: '',
        pathname: '/**',
      },
    ],
  },
  transpilePackages: ['motion'],
  async redirects() {
    return [
      {
        source: '/dashboard',
        destination: '/',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
