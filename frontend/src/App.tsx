import type { ReactNode } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import Layout from "./components/Layout";
import type { Role } from "./lib/api";
import { loginHref, SessionProvider, useSession } from "./lib/session";
import StorePage from "./pages/StorePage";
import GameDetailPage from "./pages/GameDetailPage";
import CartPage from "./pages/CartPage";
import CheckoutPage from "./pages/CheckoutPage";
import OrderSuccessPage from "./pages/OrderSuccessPage";
import LibraryPage from "./pages/LibraryPage";
import OrdersPage from "./pages/OrdersPage";
import TermsPage from "./pages/TermsPage";
import DevDashboardPage from "./pages/DevDashboardPage";
import AdminDashboardPage from "./pages/AdminDashboardPage";
import { ForgotPasswordPage, LoginPage, RegisterPage, VerifyEmailPage } from "./pages/AuthPages";

/**
 * 4 บทบาท
 *   ผู้เยี่ยมชม : ร้านค้า รายละเอียดเกม ข้อกำหนด สมัคร/เข้าสู่ระบบ
 *   ผู้เล่น     : + ตะกร้า ชำระเงินจำลอง คลังเกม ประวัติการสั่งซื้อ
 *   ผู้พัฒนา    : + แดชบอร์ดผู้พัฒนา (เพิ่ม/แก้ไขเกม อัปโหลดไฟล์ทดสอบ)
 *   ผู้ดูแลระบบ : แดชบอร์ดผู้ดูแลระบบ (ตรวจเกม อนุมัติผู้พัฒนา ผู้ใช้ คำสั่งซื้อ/คีย์)
 */
function Require({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { user } = useSession();
  const location = useLocation();
  if (!user) return <Navigate to={loginHref(location.pathname)} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function NotFound() {
  return (
    <div className="stack">
      <h1 className="page-title">ไม่พบหน้านี้</h1>
      <Link to="/" className="btn btn--primary" style={{ alignSelf: "flex-start" }}>กลับไปหน้าร้านค้า</Link>
    </div>
  );
}

export default function App() {
  return (
    <SessionProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<StorePage />} />
          <Route path="/games/:slug" element={<GameDetailPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/cart" element={<Require><CartPage /></Require>} />
          <Route path="/checkout" element={<Require><CheckoutPage /></Require>} />
          <Route path="/checkout/success" element={<Require><OrderSuccessPage /></Require>} />
          <Route path="/library" element={<Require><LibraryPage /></Require>} />
          <Route path="/orders" element={<Require><OrdersPage /></Require>} />
          <Route path="/developer" element={<Require roles={["DEVELOPER"]}><DevDashboardPage /></Require>} />
          <Route path="/admin" element={<Require roles={["ADMIN"]}><AdminDashboardPage /></Require>} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Routes>
    </SessionProvider>
  );
}
