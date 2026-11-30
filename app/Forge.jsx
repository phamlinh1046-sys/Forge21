'use client';
import { useEffect } from 'react';

export default function Forge() {
  useEffect(() => { import('@/lib/ui.js').then((m) => m.start()); }, []);
  return (
    <>
      <header className="top g">
        <div className="wrap">
          <nav className="nav" id="nav">
            <a className="brand" href="#hanh-trinh"><i></i>AI L&amp;D Forge 21</a>
            <a className="t" href="#hanh-trinh" data-r="hanh-trinh">Hành trình</a>
            <a className="t" href="#xep-hang" data-r="xep-hang">Bảng xếp hạng</a>
            <a className="t" href="#kho-loi" data-r="kho-loi">Kho lỗi AI</a>
            <a className="t" href="#luat" data-r="luat">Luật chơi</a>
            <a className="t" href="#coach" data-r="coach" id="navCoach" hidden>Coach</a>
            <a className="t" href="#" id="navOut" hidden>Đăng xuất</a>
          </nav>
          <div id="hero"></div>
        </div>
      </header>
      <main id="app"><section className="band g"><div className="wrap"><p className="mut">Đang mở lò...</p></div></section></main>
    </>
  );
}
