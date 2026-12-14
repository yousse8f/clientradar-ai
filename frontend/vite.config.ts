import tailwindcss from "@tailwindcss/vite";
export default {
  plugins: [tailwindcss()],
  test: { include: ["src/**/*.test.{ts,tsx}"] },
};
