import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PresenceTracker } from "../src/components/PresenceTracker";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://astra-frontend-backup.vercel.app";
const SITE_NAME = "Astra AI";
const SITE_DESCRIPTION =
  "Astra AI is an unrestricted multimodal AI workspace featuring Deep Think, Dual-Engine Live Canvas, 19-Tool Autonomous Agent, Vision, and multi-model routing — engineered by Evolnex Digital.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Astra AI — Autonomous Agent, Canvas, Deep Think & Vision",
    template: "%s | Astra AI",
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  authors: [{ name: "Akash Jadon", url: "https://evolnex.digital" }],
  generator: "Next.js",
  referrer: "origin-when-cross-origin",
  keywords: [
    "Astra AI",
    "AI workspace",
    "autonomous AI agent",
    "AI canvas",
    "deep think AI",
    "AI image generation",
    "multi-model routing",
    "Evolnex Digital",
    "Astra OS",
  ],
  category: "technology",
  classification: "AI Tool",
  creator: "Evolnex Digital",
  publisher: "Evolnex Digital",
  formatDetection: { email: false, address: false, telephone: false },
  icons: {
    icon: [
      { url: "/ASTRA_LOGO.png", type: "image/png" },
      { url: "/favicon.ico" },
    ],
    apple: "/ASTRA_LOGO.png",
    shortcut: "/ASTRA_LOGO.png",
  },
  manifest: "/manifest.json",
  robots: {
    index: true,
    follow: true,
    nocache: false,
    googleBot: {
      index: true,
      follow: true,
      noimageindex: false,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: "Astra AI — Autonomous Agent, Canvas, Deep Think & Vision",
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/ASTRA_LOGO.png",
        width: 512,
        height: 512,
        alt: "Astra AI — Multimodal AI Workspace by Evolnex Digital",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@evolnexdigital",
    creator: "@akashjadon",
    title: "Astra AI — Autonomous Agent, Canvas, Deep Think & Vision",
    description: SITE_DESCRIPTION,
    images: ["/ASTRA_LOGO.png"],
  },
  alternates: {
    canonical: SITE_URL,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#08080b" },
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
  ],
};

const JSON_LD_APP = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Astra AI",
  operatingSystem: "Web",
  applicationCategory: "AIApplication",
  url: SITE_URL,
  image: `${SITE_URL}/ASTRA_LOGO.png`,
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  author: {
    "@type": "Organization",
    name: "Evolnex Digital",
    url: "https://evolnex.digital",
  },
  description: SITE_DESCRIPTION,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD_APP) }}
        />
        <style>{`
          @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=DM+Sans:wght@400;500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Playfair+Display:wght@500;600;700&display=swap');
          :root {
            --font-display: 'Playfair Display', 'Cormorant Garamond', Georgia, serif;
            --font-sans: 'Inter', 'DM Sans', system-ui, -apple-system, sans-serif;
            --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;

            --bg-primary:   #08080b;
            --bg-secondary: #0e0d12;
            --bg-tertiary:  #15141a;
            --bg-glass:     rgba(14, 13, 18, 0.90);
            --bg-glass-hover: rgba(28, 26, 34, 0.95);
            --bg-card:      rgba(255, 255, 255, 0.03);

            --border:       rgba(255, 255, 255, 0.07);
            --border-hover: rgba(217, 176, 106, 0.28);
            --border-gold:  rgba(217, 176, 106, 0.28);

            --text-primary:   #f4f2ec;
            --text-secondary: #8d8b93;
            --text-muted:     #56545c;
            --text-faint:     rgba(244, 242, 236, 0.15);

            --accent:              #d9b06a;
            --accent-glow:         rgba(217, 176, 106, 0.12);
            --accent-glow-strong:  rgba(217, 176, 106, 0.28);

            --surface:          #15141a;
            --surface-elevated: #1c1a22;
            --sidebar-bg:       #08080b;

            --scrollbar:       rgba(255, 255, 255, 0.16);
            --scrollbar-hover: rgba(255, 255, 255, 0.32);
          }

          *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
          html { color-scheme: dark; scroll-behavior: smooth; height: 100%; }
          body {
            height: 100%;
            overflow: hidden;
            background-color: var(--bg-primary);
            color: var(--text-primary);
            font-family: var(--font-sans);
            font-size: 15px;
            line-height: 1.6;
            overscroll-behavior: none;
            -webkit-font-smoothing: antialiased;
            -moz-osx-font-smoothing: grayscale;
          }

          ::-webkit-scrollbar { width: 5px; height: 5px; }
          ::-webkit-scrollbar-track { background: transparent; }
          ::-webkit-scrollbar-thumb { background: var(--scrollbar); border-radius: 10px; }
          ::-webkit-scrollbar-thumb:hover { background: var(--scrollbar-hover); }
          .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
          .scrollbar-hide::-webkit-scrollbar { display: none; }

          textarea:focus { outline: none !important; }
          button { cursor: pointer; }
          button:disabled { cursor: not-allowed; }
        `}</style>
      </head>
      <body>
        <PresenceTracker />
        {children}
      </body>
    </html>
  );
}
