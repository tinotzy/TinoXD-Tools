import "./globals.css";
import ScrollMotion from "./components/ScrollMotion.jsx";
import ChannelInvite from "./components/ChannelInvite.jsx";
import StatsTracker from "./components/StatsTracker.jsx";

export const metadata = {
  title: "TinoTools — Tools that make work easier",
  description: "A collection of fast, free and useful online tools. No AI, no clutter.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <head>
        <script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1296410117789859"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        <ScrollMotion>
          {children}
          <ChannelInvite />
          <StatsTracker />
        </ScrollMotion>
      </body>
    </html>
  );
}
