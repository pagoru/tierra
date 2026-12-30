import { createRoot } from "react-dom/client";
import { App } from "./App";
import { MAC } from "./keys";
import { quietWebview } from "./ContextMenu";
import { watchRoundedWindow } from "./roundedWindow";
import { loadSettings } from "./settings/store";
import { startSync } from "./sync/store";
import "./theme.css";
import "./app.css";
import "./settings/settings.css";
import "./search.css";
import "./issues.css";
import "./printer/printer.css";
import "./glass.css";

watchRoundedWindow();
document.documentElement.classList.toggle("mac", MAC);
quietWebview();

// Settings first, so that nothing flashes in the default look. A failure there never blocks the app.
void loadSettings().finally(() => {
  // The window shows from here on (app.css).
  document.documentElement.classList.add("ready");
  createRoot(document.getElementById("root")!).render(<App />);
  void startSync();
});
