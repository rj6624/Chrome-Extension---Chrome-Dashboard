import React from "react";
import { createRoot } from "react-dom/client";
import Dashboard from "./Dashboard";
import { Popup } from "./ui";
import "./style.css";
import "./canvas.css";
const target = document.getElementById("app")!;
createRoot(target).render(
  location.pathname.endsWith("popup.html") ? (
    <Popup />
  ) : (
    <Dashboard options={location.pathname.endsWith("options.html")} />
  ),
);
