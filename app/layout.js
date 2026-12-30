import "./globals.css";

export const metadata = {
  title: "দোকান হিসাব — বাকির খাতা",
  description: "দোকানের বাকি, বিক্রি-খরচ, স্টক আর মহাজনের হিসাব এক জায়গায়। ফ্রি।",
};

export const viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="bn">
      <body>{children}</body>
    </html>
  );
}
