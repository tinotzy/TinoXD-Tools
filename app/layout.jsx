import "./globals.css";
import ScrollMotion from "./components/ScrollMotion.jsx";
import ChannelInvite from "./components/ChannelInvite.jsx";
import StatsTracker from "./components/StatsTracker.jsx";

export const metadata = {
  title: "TinoTools — Tools that make work easier",
  description: "A collection of fast, free and useful online tools. No AI, no clutter.",
};

export default function RootLayout({ children }) {
  return <html lang="id"><body><ScrollMotion>{children}<ChannelInvite /><StatsTracker /></ScrollMotion></body></html>;
}
