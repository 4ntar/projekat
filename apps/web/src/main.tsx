import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./i18n";
import "./pwa/install"; // must listen before the browser fires its one-time install prompt
import "./styles/index.css";
import { App } from "./app/App";
import { applyMotionPreference } from "./features/preferences/motion";

applyMotionPreference();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
