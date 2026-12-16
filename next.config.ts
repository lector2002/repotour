import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["kokoro-js", "@huggingface/transformers", "onnxruntime-node", "playwright"],
};

export default nextConfig;
