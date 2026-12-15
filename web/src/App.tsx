import { useEffect, useState } from "react";
import { TopBar } from "./components/TopBar";
import { Footer } from "./components/Footer";
import { ConsolePage } from "./pages/Console";
import { EvidencePage } from "./pages/Evidence";
import { AboutPage } from "./pages/About";

function route(): string {
  return location.pathname.replace(/\/+$/, "") || "/";
}

export function App() {
  const [current, setCurrent] = useState(route());
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    const onPop = () => setCurrent(route());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const openScenarios = () => {
    if (current !== "/") {
      history.pushState({}, "", "/");
      setCurrent("/");
      window.setTimeout(() => setDrawer(true), 0);
    } else {
      setDrawer((value) => !value);
    }
  };

  return (
    <div className="app-shell">
      <TopBar route={current} onScenarios={openScenarios} />
      {current === "/evidence" ? (
        <EvidencePage />
      ) : current === "/about" ? (
        <AboutPage />
      ) : (
        <ConsolePage drawerOpen={drawer} onDrawerChange={setDrawer} />
      )}
      <Footer />
    </div>
  );
}
