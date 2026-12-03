import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { Providers } from "@/components/app/providers";
import "./globals.css";

// Display: Bricolage Grotesque (headings). Body: IBM Plex Sans, which reads like a document.
const heading = Bricolage_Grotesque({ variable: "--font-heading", subsets: ["latin"], weight: ["500", "600", "700"] });
const body = IBM_Plex_Sans({ variable: "--font-body", subsets: ["latin"], weight: ["400", "500", "600"] });
const code = IBM_Plex_Mono({ variable: "--font-code", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: { default: "Fitproof — evidence-based career intelligence", template: "%s · Fitproof" },
  description: "Build your verified professional profile once. Match it against any job description, see exactly what's missing, and close the gaps with real projects.",
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f9f8fc" }, { media: "(prefers-color-scheme: dark)", color: "#100c24" }] };

// Applies the saved theme before paint to avoid a flash.
const themeScript = `try{var t=JSON.parse(localStorage.getItem('cl-ui')||'{}').state?.theme||'system';if(t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={`${heading.variable} ${body.variable} ${code.variable} antialiased`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
