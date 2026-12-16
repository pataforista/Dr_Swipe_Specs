import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { reportError } from "../utils/monitoring";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  errorStack?: string;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: ""
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message,
      errorStack: error.stack
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("ErrorBoundary caught an error:", {
      message: error.message,
      stack: error.stack,
      componentStack: errorInfo.componentStack
    });
    reportError(error, { componentStack: errorInfo.componentStack });
  }

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return this.props.fallback || (
        <div className="fixed inset-0 flex items-center justify-center bg-paper/95 z-50">
          <div className="max-w-md w-full mx-4 p-8 bg-surface border border-danger-500/40 rounded-3xl text-center shadow-2xl">
            <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-danger-500/10 border border-danger-500/30 flex items-center justify-center text-danger-500">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-black text-danger-500 mb-4">Error de Aplicación</h1>
            <p className="text-muted-600 mb-6 text-sm">
              {(import.meta.env.DEV && this.state.errorMessage) || "Algo salió mal. Tu progreso está guardado; recarga la página para continuar."}
            </p>
            {import.meta.env.DEV && this.state.errorStack && (
              <details className="mb-6 text-left">
                <summary className="text-xs text-muted-500 cursor-pointer hover:text-muted-600">
                  Detalles técnicos
                </summary>
                <pre className="mt-2 text-xs bg-muted-100 p-3 rounded overflow-auto max-h-40 text-muted-600">
                  {this.state.errorStack}
                </pre>
              </details>
            )}
            <button
              onClick={this.handleReload}
              className="marker-btn w-full py-3"
            >
              Recargar Aplicación
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
