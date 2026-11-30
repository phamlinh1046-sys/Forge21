import './globals.css';

export const metadata = {
  title: 'AI L&D Forge 21',
  description: '21 ngày, 21 sản phẩm thật: tự dựng một chương trình đào tạo hoàn chỉnh với Claude và Copilot.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="vi">
      <head>
        <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
