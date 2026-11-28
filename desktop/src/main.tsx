import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";

import FloatingButton from "./components/FloatingButton";
import Widget from "./components/Widget";
import "./styles/global.css";

/**
 * Both windows ("main" and "button") load this same bundle. We branch on the
 * Tauri window label so each window renders its own root component.
 */
function resolveWindowLabel(): string {
  try {
    return getCurrentWindow().label;
  } catch {
    // Running outside Tauri (e.g. plain `vite` preview in a browser).
    return "main";
  }
}

const label = resolveWindowLabel();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {label === "button" ? <FloatingButton /> : <Widget />}
  </React.StrictMode>,
);
