import "@fontsource-variable/inter";
import "./global.css";
import "./workspace.css";
import "./dashboard.css";
import "./studio.css";
export const metadata = {
  title: "Morphly AI — Your files. Any format. Just ask.",
  description:
    "Convert, understand and transform documents, images and spreadsheets.",
  icons: { icon: "/mark.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
