import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/index.css";

function Bootstrap() {
  return (
    <main className="p-8">
      <h1 className="text-2xl font-bold">MojGrad.ba</h1>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Bootstrap />
  </StrictMode>,
);
