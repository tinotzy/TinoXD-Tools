import "./globals.css";
import { AuthProvider } from "./providers";

export const metadata = {
  title: "TinoTools — Tools that make work easier",
  description: "A collection of fast, free and useful online tools. No AI, no clutter.",
};

export default function RootLayout({ children }) {
  return <html lang="id"><body><AuthProvider>{children}</AuthProvider></body></html>;
}
