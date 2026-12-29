import { LibraryProvider } from "../features/Library";

import "@fontsource-variable/inter/index.css";
import "@fontsource/barlow-condensed/latin-800-italic.css";
import "./globals.css";
import "./performance.css";
import "./motion.css";
import "./studio.css";
import "./map.css";
import "./atlas.css";
import "./training.css";
import "./coach.css";
import "./discover.css";
import "./nutrition.css";
import "./progress.css";
import "./admin.css";
import "./member.css";
import "./business.css";
import "./billing.css";
import { MotionProvider } from "../components/Motion";
export const metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? "https://"+process.env.VERCEL_PROJECT_PRODUCTION_URL : "http://localhost:3000"),
  ),
  title: { default: "FitAI Pro | Train smarter", template: "%s | FitAI Pro" },
  description:
    "Explore exercises, muscle groups and training plans with FitAI Pro.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <MotionProvider>
          <LibraryProvider>{children}</LibraryProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
