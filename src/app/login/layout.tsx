import type { Metadata } from "next";

// Halaman login tidak perlu terindeks; metadata di layout server karena
// page-nya client component.
export const metadata: Metadata = {
  title: "Masuk",
  description: "Masuk ke CrestTools dengan akun Google atau Discord.",
  alternates: { canonical: "/login" },
  robots: { index: false, follow: false },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
