import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: ""
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || "Beklenmeyen bir arayüz hatası oluştu."
    };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: "" });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[ecosystem] Uncaught render error:", error, info.componentStack);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: "" });
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          padding: "24px",
          background: "var(--canvas, #141413)",
          color: "var(--text, #f5f5f4)",
          fontFamily: "var(--font-sans, Inter, system-ui, sans-serif)"
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "460px",
            background: "var(--surface, #1c1c1a)",
            border: "1px solid var(--border, #2e2e2b)",
            borderRadius: "12px",
            padding: "24px",
            display: "grid",
            gap: "14px"
          }}
        >
          <div style={{ fontSize: "1.05rem", fontWeight: 700, color: "var(--accent, #FF9000)" }}>
            Uygulama Kurtarma Ekranı
          </div>
          <p style={{ margin: 0, fontSize: "0.9rem", lineHeight: 1.5, opacity: 0.9 }}>
            Beklenmeyen bir hata oluştu. Verilerin güvende; aşağıdan tekrar deneyebilir veya
            uygulamayı yeniden yükleyebilirsin.
          </p>
          <pre
            style={{
              margin: 0,
              padding: "10px 12px",
              borderRadius: "8px",
              background: "var(--canvas, #141413)",
              border: "1px solid var(--border, #2e2e2b)",
              fontSize: "0.78rem",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              maxHeight: "140px",
              overflow: "auto"
            }}
          >
            {this.state.errorMessage}
          </pre>
          <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
            <button
              type="button"
              onClick={this.handleRetry}
              style={{
                height: "36px",
                padding: "0 14px",
                borderRadius: "8px",
                border: "1px solid var(--border, #2e2e2b)",
                background: "transparent",
                color: "inherit",
                cursor: "pointer",
                fontWeight: 600
              }}
            >
              Tekrar Dene
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              style={{
                height: "36px",
                padding: "0 14px",
                borderRadius: "8px",
                border: "1px solid var(--accent, #FF9000)",
                background: "var(--accent, #FF9000)",
                color: "var(--canvas, #141413)",
                cursor: "pointer",
                fontWeight: 700
              }}
            >
              Yeniden Yükle
            </button>
          </div>
        </div>
      </div>
    );
  }
}
