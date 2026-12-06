import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import { LogoMark } from "./icons";
import ThaiPattern from "./ThaiPattern";
import { ThaiCorners, ThaiCrest } from "./ThaiOrnaments";

interface AuthShellProps {
  /** ข้อความมุมขวาบนของแถบนำทาง */
  altPrompt: string;
  altLabel: string;
  altTo: string;
  /** หัวข้อเหนือการ์ด */
  heading: string;
  subheading: string;
  /** เนื้อหาเสริมใต้การ์ด (ไม่ใส่ก็ได้) */
  aside?: ReactNode;
  /** การ์ดกว้างขึ้นสำหรับหน้าที่มี 2 คอลัมน์ เช่น หน้าเข้าสู่ระบบที่มี QR */
  wide?: boolean;
  /** ฟอร์มด้านขวา */
  children: ReactNode;
}

export default function AuthShell({
  altPrompt,
  altLabel,
  altTo,
  heading,
  subheading,
  aside,
  wide,
  children,
}: AuthShellProps) {
  return (
    <div className="app-shell">
      <ThaiPattern />

      <header className="navbar">
        <div className="shell navbar__inner" style={{ paddingBlock: 20 }}>
          <Link to="/" className="brand">
            <LogoMark />
            <span className="brand__name">HAFTSTAR GAME</span>
          </Link>
          <Link to="/" className="nav-link" style={{ color: "var(--text-muted)" }}>
            ← กลับไปหน้าร้านค้า
          </Link>
          <span className="grow" />
          <span className="muted">{altPrompt}</span>
          <Link to={altTo} className="btn btn--secondary">
            {altLabel}
          </Link>
        </div>
      </header>

      <main className={wide ? "auth auth--wide" : "auth"}>
        <div className="auth__head">
          <ThaiCrest />
          <h1 className="auth__title">{heading}</h1>
          <p className="dim" style={{ margin: 0, fontSize: 16 }}>
            {subheading}
          </p>
        </div>

        <div className="auth__card card card--pad">
          <ThaiCorners />
          {children}
        </div>

        {aside}
      </main>
    </div>
  );
}
