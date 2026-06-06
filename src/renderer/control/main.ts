export type HealthItem = {
  id: string;
  label: string;
  ok: boolean;
  message: string;
};

export type HealthResult = {
  ok: boolean;
  items: HealthItem[];
};

export type Status = {
  petVisible: boolean;
  currentState: string;
  hookWarning?: string;
};

export type ControlApi = {
  getStatus(): Promise<Status>;
  togglePet(): Promise<{ petVisible: boolean }>;
  healthCheck(): Promise<HealthResult>;
  openLogs(): Promise<void>;
};

declare global {
  interface Window {
    mypet?: ControlApi;
  }
}

type HealthText = {
  marker: "OK" | "!!";
  text: string;
};

export function formatStatus(status: Status): string {
  return `宠物：${status.petVisible ? "显示" : "隐藏"}，当前状态：${status.currentState}`;
}

export function formatHealthItem(item: HealthItem): HealthText {
  return {
    marker: item.ok ? "OK" : "!!",
    text: `${item.label}: ${item.message}`
  };
}

function renderShell(root: HTMLElement): void {
  root.innerHTML = `
    <style>
      :root {
        color: #172026;
        background: #f5f7f9;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }

      body {
        margin: 0;
      }

      .shell {
        display: grid;
        gap: 16px;
        padding: 20px;
      }

      .title {
        font-size: 20px;
        font-weight: 700;
      }

      .warning {
        display: none;
        padding: 10px 12px;
        border: 1px solid #d99b22;
        border-radius: 6px;
        color: #6f4700;
        background: #fff7e6;
      }

      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }

      button {
        min-height: 34px;
        border: 1px solid #c9d2dc;
        border-radius: 6px;
        padding: 8px 10px;
        color: #172026;
        background: #ffffff;
        font-size: 13px;
        cursor: pointer;
      }

      button:hover {
        background: #eef3f7;
      }

      .status,
      .health,
      .warning {
        font-size: 13px;
        line-height: 1.5;
      }

      .health {
        display: grid;
        gap: 4px;
      }

      .health-item {
        display: grid;
        grid-template-columns: 28px 1fr;
        gap: 8px;
        align-items: start;
      }

      .health-marker {
        font-weight: 700;
      }
    </style>
    <section class="shell">
      <div class="title">MyPet 控制台</div>
      <div id="warning" class="warning"></div>
      <div id="status" class="status"></div>
      <div class="actions">
        <button id="toggle" type="button">显示/隐藏宠物</button>
        <button id="health" type="button">健康检查</button>
        <button id="logs" type="button">打开日志目录</button>
      </div>
      <div id="health-output" class="health"></div>
    </section>
  `;
}

function requiredElement<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`missing control element ${selector}`);
  }
  return element;
}

function renderHealthOutput(container: HTMLElement, result: HealthResult): void {
  container.replaceChildren(
    ...result.items.map((item) => {
      const row = document.createElement("div");
      row.className = "health-item";

      const marker = document.createElement("span");
      marker.className = "health-marker";

      const text = document.createElement("span");
      const display = formatHealthItem(item);
      marker.textContent = display.marker;
      text.textContent = display.text;

      row.append(marker, text);
      return row;
    })
  );
}

export function mountControlApp(root: HTMLElement, api = window.mypet): void {
  renderShell(root);

  const warning = requiredElement<HTMLElement>("#warning");
  const statusView = requiredElement<HTMLElement>("#status");
  const healthOutput = requiredElement<HTMLElement>("#health-output");
  const toggleButton = requiredElement<HTMLButtonElement>("#toggle");
  const healthButton = requiredElement<HTMLButtonElement>("#health");
  const logsButton = requiredElement<HTMLButtonElement>("#logs");

  async function refreshStatus(): Promise<void> {
    const status = await api?.getStatus();
    if (!status) {
      statusView.textContent = "桌面应用接口不可用";
      return;
    }

    statusView.textContent = formatStatus(status);
    warning.style.display = status.hookWarning ? "block" : "none";
    warning.textContent = status.hookWarning ?? "";
  }

  toggleButton.addEventListener("click", async () => {
    await api?.togglePet();
    await refreshStatus();
  });

  healthButton.addEventListener("click", async () => {
    const result = await api?.healthCheck();
    if (result) {
      renderHealthOutput(healthOutput, result);
    }
  });

  logsButton.addEventListener("click", () => {
    void api?.openLogs();
  });

  void refreshStatus();
}

function main(): void {
  const root = document.querySelector<HTMLElement>("#app");
  if (!root) {
    throw new Error("missing control app root");
  }

  mountControlApp(root);
}

if (typeof document !== "undefined") {
  main();
}
