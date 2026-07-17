import * as Sentry from '@sentry/react-native';
import { AuthProvider, ThemeProvider, IndustryProvider } from './src/context';
import AppNavigator from './src/navigation/AppNavigator';
import { ErrorBoundary } from './src/components/ErrorBoundary';

if (!__DEV__) {
  Sentry.init({
    dsn: 'https://YOUR_DSN@sentry.io/YOUR_PROJECT_ID',
    tracesSampleRate: 0.2,
    environment: 'production',
  });
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <IndustryProvider>
            <AppNavigator />
          </IndustryProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default Sentry.wrap(App);
