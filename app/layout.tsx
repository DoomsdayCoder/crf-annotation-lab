import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider, THEME_INIT_SCRIPT } from "@/components/theme/theme-provider";
import { FeedbackDialog } from "@/components/study/feedback-dialog";
import { WhatsNewDialog } from "@/components/site/whats-new-dialog";


const inter = Inter({subsets:['latin'],variable:'--font-sans'});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CRF Annotation Lab",
  description: "Annotate CRF pages with SDTM variables and get them graded.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={cn("h-full", "antialiased", geistSans.variable, geistMono.variable, "font-sans", inter.variable ,"dark")}
      data-theme="dark"
      suppressHydrationWarning
    >
      <head>
        {/* Applies the saved light/dark choice before first paint (the server renders dark). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <ThemeProvider>
          <TooltipProvider>{children}</TooltipProvider>
          {/* The single toast host every route inherits (D-08); it follows the theme. */}
          <Toaster position="top-center" />
          {/* The feedback survey, opened by a Free submission or the navbar button. */}
          <FeedbackDialog />
          {/* The "What's new" changelog: opens once per new version, or from the navbar. */}
          <WhatsNewDialog />
        </ThemeProvider>
      </body>
    </html>
  );
}
