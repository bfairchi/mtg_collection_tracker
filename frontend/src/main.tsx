import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import App from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
      <Toaster
        position="bottom-center"
        toastOptions={{
          style: {
            background: "#16213e",
            color: "#e0e0e0",
            border: "1px solid rgba(255,255,255,0.1)",
          },
          success: { iconTheme: { primary: "#22c55e", secondary: "#16213e" } },
          error: { iconTheme: { primary: "#e94560", secondary: "#16213e" } },
        }}
      />
    </BrowserRouter>
  </React.StrictMode>
);
