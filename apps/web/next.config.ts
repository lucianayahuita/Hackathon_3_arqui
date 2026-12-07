import type { NextConfig } from "next";

/**
 * API Gateway: el navegador SOLO llama a /api/mN/*; Next reescribe al servicio.
 * Dueño: Axl. En el perfil docker "full" se sobreescribe con MS1_URL..MS6_URL.
 */
const servicios = [1, 2, 3, 4, 5, 6].map((n) => ({
  n,
  url: process.env[`MS${n}_URL`] ?? `http://localhost:${3000 + n}`,
}));

const nextConfig: NextConfig = {
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  async rewrites() {
    return servicios.map(({ n, url }) => ({
      source: `/api/m${n}/:path*`,
      destination: `${url}/:path*`,
    }));
  },
};

export default nextConfig;
