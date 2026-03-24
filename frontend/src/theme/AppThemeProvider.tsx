import { PropsWithChildren, useMemo } from 'react';
import createCache from '@emotion/cache';
import { CacheProvider } from '@emotion/react';
import rtlPlugin from '@mui/stylis-plugin-rtl';
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material';
import { prefixer } from 'stylis';

interface AppThemeProviderProps extends PropsWithChildren {
  mode: 'light' | 'dark';
}

const rtlCache = createCache({
  key: 'muirtl',
  stylisPlugins: [prefixer, rtlPlugin],
});

export function AppThemeProvider({ children, mode }: AppThemeProviderProps) {
  const theme = useMemo(
    () =>
      createTheme({
        direction: 'rtl',
        palette: {
          mode,
          primary: {
            main: '#1565c0',
          },
          secondary: {
            main: '#00897b',
          },
        },
        shape: {
          borderRadius: 12,
        },
        typography: {
          fontFamily: 'Segoe UI, Arial, sans-serif',
        },
      }),
    [mode],
  );

  return (
    <CacheProvider value={rtlCache}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </CacheProvider>
  );
}
