import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import AuthGate from "./components/AuthGate.jsx";
import "./index.css";

let useDarkTheme = window.matchMedia("(prefers-color-scheme: dark)").matches;

try {
  const savedTheme = localStorage.getItem("yatra360-theme");
  if (savedTheme === "dark" || savedTheme === "light") {
    useDarkTheme = savedTheme === "dark";
  }
} catch {
  // Use the system preference if browser storage is unavailable.
}

document.documentElement.classList.toggle("dark", useDarkTheme);

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AuthGate>
      <App />
    </AuthGate>
  </StrictMode>
);