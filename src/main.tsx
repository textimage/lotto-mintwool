import React, { useEffect, useRef, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  NavLink,
  Route,
  Routes,
  Link,
  Navigate,
  useLocation,
} from "react-router-dom";
import {
  LayoutDashboard,
  Heart,
  Ticket,
  History,
  ListOrdered,
  BarChart3,
  Dices,
  Settings,
  LogOut,
  ChevronRight,
  Menu,
  X,
  Eye,
  EyeOff,
  LoaderCircle,
} from "lucide-react";
import {
  api,
  AppProvider,
  useApp,
  useApi,
  useMediaQuery,
  syncPollingInterval,
  type Meta,
} from "./lib";
import { PageTitle } from "./components";
import { Dashboard, Favorites } from "./pages/records";
import { Purchases } from "./pages/purchases";
import { HistoryPage, DrawsPage, StatisticsPage } from "./pages/analysis";
import { GeneratorPage } from "./pages/generator";
import { SettingsPage } from "./pages/settings";
import "./styles.css";
import "./purchases.css";
import "@fontsource-variable/noto-sans-kr";

const navigation = [
  { path: "/", name: "홈", icon: LayoutDashboard },
  { path: "/purchases", name: "내 복권", icon: Ticket },
  { path: "/favorites", name: "보관 번호", icon: Heart },
  { path: "/draws", name: "공식 추첨 결과", icon: ListOrdered },
  { path: "/history", name: "과거 번호 대조", icon: History },
  { path: "/statistics", name: "번호 통계", icon: BarChart3 },
  { path: "/generator", name: "번호 생성", icon: Dices },
  { path: "/settings", name: "설정", icon: Settings },
];
function ToolsPage() {
  return (
    <>
      <PageTitle title="번호 도구" />
      <div className="tools-list">
        {navigation
          .filter((n) =>
            ["/generator", "/statistics", "/history"].includes(n.path),
          )
          .map((n) => (
            <Link className="card" key={n.path} to={n.path}>
              <n.icon size={22} />
              <strong>{n.name}</strong>
              <ChevronRight size={18} />
            </Link>
          ))}
      </div>
    </>
  );
}
function Logo() {
  return (
    <span className="brand">
      <span className="brand-mark">
        6<span />
      </span>
      <span>로또 6/45</span>
    </span>
  );
}
function Root() {
  const [user, setUser] = useState<{ username: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    void api<{ user: { username: string } | null }>("/auth/session")
      .then((data) => setUser(data.user))
      .catch((error) => setError(error.message))
      .finally(() => setLoading(false));
    const expired = () => setUser(null);
    window.addEventListener("lotto:session-expired", expired);
    return () => window.removeEventListener("lotto:session-expired", expired);
  }, []);
  return (
    <AppProvider username={user?.username ?? ""} logout={() => setUser(null)}>
      {loading ? (
        <div className="boot-screen">
          <Logo />
          <LoaderCircle className="spin" />
        </div>
      ) : user ? (
        <Shell username={user.username} />
      ) : (
        <Login connectedError={error} done={setUser} />
      )}
    </AppProvider>
  );
}
function Login({
  done,
  connectedError,
}: {
  done: (user: { username: string }) => void;
  connectedError: string;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState(connectedError);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await api<{ user: { username: string } }>(
        "/auth/login",
        "POST",
        { username, password },
      );
      setPassword("");
      done(data.user);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-page">
      <form onSubmit={submit} className="login-form">
        <h1 className="login-brand">
          <Logo />
        </h1>
        <label>
          아이디
          <input
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            maxLength={80}
            required
          />
        </label>
        <label>
          비밀번호
          <span className="password-field">
            <input
              type={show ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              maxLength={256}
              required
            />
            <button
              type="button"
              className="icon-button"
              aria-label={show ? "비밀번호 숨기기" : "비밀번호 표시"}
              onClick={() => setShow(!show)}
            >
              {show ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </span>
        </label>
        {error && (
          <p className="login-error" role="alert">
            {error}
          </p>
        )}
        <button className="button primary full login-submit" disabled={busy}>
          {busy ? <LoaderCircle size={18} className="spin" /> : "로그인"}
        </button>
      </form>
    </main>
  );
}
function Shell({ username }: { username: string }) {
  const [menu, setMenu] = useState(false);
  const location = useLocation();
  const { logout, toast } = useApp();
  const meta = useApi<Meta>("/meta", syncPollingInterval);
  const mobile = useMediaQuery("(max-width: 760px)");
  const drawer = mobile && menu;
  const sidebar = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    setMenu(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);
  useEffect(() => {
    if (!mobile) setMenu(false);
  }, [mobile]);
  useEffect(() => {
    if (!drawer) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const initialFocus = requestAnimationFrame(() => {
      closeButton.current?.focus({ preventScroll: true });
    });
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(false);
      if (event.key !== "Tab" || !sidebar.current) return;
      const items = [
        ...sidebar.current.querySelectorAll<HTMLElement>(
          "a[href],button:not(:disabled)",
        ),
      ].filter((el) => el.getClientRects().length);
      const first = items[0],
        last = items.at(-1);
      if (!sidebar.current.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      cancelAnimationFrame(initialFocus);
      window.removeEventListener("keydown", handleKey);
      document.body.style.overflow = previous;
      trigger.current?.focus({ preventScroll: true });
    };
  }, [drawer]);
  async function signout() {
    try {
      await api("/auth/logout", "POST", {});
      logout();
    } catch (error) {
      toast((error as Error).message, true);
    }
  }
  return (
    <div className="app-layout">
      {drawer && (
        <button
          tabIndex={-1}
          className="mobile-backdrop"
          aria-label="메뉴 닫기"
          onClick={() => setMenu(false)}
        />
      )}
      <aside
        ref={sidebar}
        id="site-menu"
        role={drawer ? "dialog" : undefined}
        aria-modal={drawer || undefined}
        aria-label="사이트 메뉴"
        inert={mobile && !drawer}
        className={"sidebar" + (drawer ? " open" : "")}
      >
        <Link to="/" className="brand-link" onClick={() => setMenu(false)}>
          <Logo />
        </Link>
        <button
          ref={closeButton}
          className="mobile-close icon-button"
          aria-label="메뉴 닫기"
          onClick={() => setMenu(false)}
        >
          <X size={22} />
        </button>
        <p className="nav-section">나의 기록</p>
        <nav aria-label="주 메뉴">
          {navigation.map((item, index) => (
            <React.Fragment key={item.path}>
              {index === 4 && (
                <p className="nav-section second">데이터와 도구</p>
              )}
              <NavLink
                onClick={() => setMenu(false)}
                to={item.path}
                end={item.path === "/"}
                className={({ isActive }) =>
                  "nav-link" + (isActive ? " active" : "")
                }
              >
                <item.icon size={19} />
                <span>{item.name}</span>
              </NavLink>
            </React.Fragment>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="data-badge">
            <span className="live-dot" />
            <div>
              <strong>
                {meta.data?.latestJob &&
                ["running", "queued"].includes(meta.data.latestJob.status)
                  ? "회차 수집 중"
                  : meta.data?.coverage.latest
                    ? `${meta.data.coverage.latest}회차까지 수집`
                    : "데이터 준비 중"}
              </strong>
              {!!meta.data?.coverage.missing.length && (
                <span>{meta.data.coverage.missing.length}회차 보충 필요</span>
              )}
            </div>
          </div>
          <div className="sidebar-account">
            <div className="avatar">{username.slice(0, 1).toUpperCase()}</div>
            <div>
              <strong>{username}</strong>
              <small>개인 계정</small>
            </div>
            <button
              className="icon-button"
              aria-label="로그아웃"
              onClick={() => void signout()}
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>
      <div className="app-main" inert={drawer}>
        <header className="topbar">
          <div className="breadcrumb">
            <button
              ref={trigger}
              aria-controls="site-menu"
              aria-expanded={drawer}
              className="mobile-menu icon-button"
              aria-label="메뉴 열기"
              onClick={() => setMenu(true)}
            >
              <Menu size={23} />
            </button>
            <span>로또 6/45</span>
          </div>
        </header>
        <main className="main-content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/favorites" element={<Favorites />} />
            <Route path="/purchases" element={<Purchases />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/draws" element={<DrawsPage />} />
            <Route path="/statistics" element={<StatisticsPage />} />
            <Route path="/generator" element={<GeneratorPage />} />
            <Route path="/tools" element={<ToolsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <nav className="bottom-nav" aria-label="빠른 이동">
          {[
            {
              path: "/",
              name: "홈",
              icon: LayoutDashboard,
              active: location.pathname === "/",
            },
            {
              path: "/purchases",
              name: "내 복권",
              icon: Ticket,
              active: location.pathname === "/purchases",
            },
            {
              path: "/tools",
              name: "번호 도구",
              icon: Dices,
              active: [
                "/tools",
                "/generator",
                "/statistics",
                "/history",
              ].includes(location.pathname),
            },
          ].map((n) => (
            <Link
              key={n.path}
              to={n.path}
              aria-current={n.active ? "page" : undefined}
            >
              <n.icon size={20} />
              {n.name}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Root />
    </BrowserRouter>
  </React.StrictMode>,
);
