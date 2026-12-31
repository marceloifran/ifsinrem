import React, { Component, ReactNode } from 'react';
import { TriangleAlert, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Props {
    children: ReactNode;
    fallback?: ReactNode;
}

interface State {
    hasError: boolean;
    error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
        console.error('ErrorBoundary caught an error:', error, errorInfo);
    }

    handleReset = () => {
        this.setState({ hasError: false, error: null });
        window.location.reload();
    };

    render() {
        if (this.state.hasError) {
            if (this.props.fallback) {
                return this.props.fallback;
            }

            // Puede fallar antes de que cargue el idioma: se lee directo.
            const en = localStorage.getItem('language') === 'en';
            return (
                <div className="mx-auto flex min-h-[100dvh] max-w-[1200px] flex-col items-start justify-center gap-6 px-4 py-10 sm:px-8">
                    <TriangleAlert className="h-[38px] w-[38px] text-landing-warn" aria-hidden="true" />
                    <h1 className="text-balance text-[44px] font-semibold leading-[1.02] tracking-[-0.05em] sm:text-[68px]">
                        {en ? 'Something went wrong' : 'Algo salió mal'}
                    </h1>
                    <p className="max-w-[44ch] text-[19px] text-landing-soft">
                        {en ? 'Reload the page to continue. What you already saved is not lost.' : 'Recargá la página para seguir. Lo que ya guardaste no se pierde.'}
                    </p>
                    <Button size="lg" onClick={this.handleReset}>
                        <RefreshCw aria-hidden="true" />
                        {en ? 'Reload page' : 'Recargar página'}
                    </Button>
                    {this.state.error && (
                        <details className="w-full max-w-[68ch] text-sm text-landing-muted">
                            <summary className="cursor-pointer py-2 hover:text-landing-ink">{en ? 'Technical details' : 'Detalles técnicos'}</summary>
                            <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded-xl bg-landing-stage p-4">{this.state.error.message}</pre>
                        </details>
                    )}
                </div>
            );
        }

        return this.props.children;
    }
}
