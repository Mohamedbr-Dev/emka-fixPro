import { Metadata, Viewport } from "next";
import { ReactNode } from "react";
import "./globals.css";
import ClientWrapper from "./ClientWrapper";
import { cookies } from "next/headers";

export const metadata: Metadata = {
  title: {
    default: "Emka FixPro",
    template: "%s | Emka FixPro",
  },
  description: "AI-assisted industrial maintenance: report failures, plan repairs, manage spare parts.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

// Runs before the first paint, so that the page never flashes in the other theme.
const THEME_SCRIPT = `try{var t=localStorage.getItem("theme");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const saved = (await cookies()).get("i18next")?.value;
  const lng = saved && ["en", "fr", "ar"].includes(saved) ? saved : "fr";

  return (
    <html lang={lng} dir={lng === "ar" ? "rtl" : "ltr"} suppressHydrationWarning>
      <body suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <ClientWrapper>{children}</ClientWrapper>
      </body>
    </html>
  );
}
