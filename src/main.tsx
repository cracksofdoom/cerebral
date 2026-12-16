import "@/styles/globals.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@/app/App";
import { BrowserNotice } from "@/app/BrowserNotice";
import { installErrorReporting, reportInfo } from "@/lib/logger";
import { isTauri } from "@/lib/platform";

installErrorReporting();

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(<StrictMode>{isTauri ? <App /> : <BrowserNotice />}</StrictMode>);

reportInfo("frontend started");
