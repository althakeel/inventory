import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import { FirebaseAnalytics } from "@/components/firebase-analytics";
import { Providers } from "@/components/providers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Store1920 Inventory",
    template: "%s · Store1920",
  },
  description:
    "Warehouse inventory, purchase approvals, and goods receiving for Store1920.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body suppressHydrationWarning className="min-h-full bg-bg font-sans text-ink">
        <Script id="strip-extension-hydration-attrs" strategy="beforeInteractive">
          {`(function(){
            var ATTR = "bis_skin_checked";
            function strip(node) {
              if (!node || node.nodeType !== 1) return;
              if (node.hasAttribute(ATTR)) node.removeAttribute(ATTR);
              var marked = node.querySelectorAll("[" + ATTR + "]");
              for (var i = 0; i < marked.length; i++) marked[i].removeAttribute(ATTR);
            }
            strip(document.documentElement);
            var observer = new MutationObserver(function(records) {
              for (var i = 0; i < records.length; i++) {
                var record = records[i];
                if (record.type === "attributes" && record.target && record.target.removeAttribute) {
                  record.target.removeAttribute(ATTR);
                }
                var added = record.addedNodes;
                for (var j = 0; added && j < added.length; j++) strip(added[j]);
              }
            });
            observer.observe(document.documentElement, {
              subtree: true,
              childList: true,
              attributes: true,
              attributeFilter: [ATTR]
            });
            function stop() { observer.disconnect(); }
            if (document.readyState === "complete") setTimeout(stop, 0);
            else window.addEventListener("load", function() { setTimeout(stop, 0); });
          })();`}
        </Script>
        <Providers>{children}</Providers>
        <FirebaseAnalytics />
      </body>
    </html>
  );
}
