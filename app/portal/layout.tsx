import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Client Portal",
  description: "Rogue Salad Productions client asset and details portal.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="container-max py-10 md:py-14">{children}</div>;
}
