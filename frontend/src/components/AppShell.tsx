import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import { AppBar, Box, Container, IconButton, Stack, Tab, Tabs, Toolbar, Typography } from '@mui/material';
import type { PropsWithChildren, SyntheticEvent } from 'react';

interface AppShellProps extends PropsWithChildren {
  tab: number;
  onTabChange: (_event: SyntheticEvent, nextTab: number) => void;
  mode: 'light' | 'dark';
  onToggleMode: () => void;
}

export function AppShell({ children, tab, onTabChange, mode, onToggleMode }: AppShellProps) {
  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar position="sticky" color="transparent" elevation={0} sx={{ backdropFilter: 'blur(10px)' }}>
        <Toolbar sx={{ gap: 2 }}>
          <UploadFileOutlinedIcon color="primary" />
          <Box sx={{ flexGrow: 1 }}>
            <Typography variant="h5" fontWeight={700}>
              ShebaShift
            </Typography>
            <Typography variant="body2" color="text.secondary">
              מערכת שיבוץ משמרות עבור יחצ&quot;ב שיבא
            </Typography>
          </Box>
          <IconButton color="primary" onClick={onToggleMode}>
            {mode === 'dark' ? <LightModeOutlinedIcon /> : <DarkModeOutlinedIcon />}
          </IconButton>
        </Toolbar>
      </AppBar>

      <Container maxWidth={false} sx={{ py: 3 }}>
        <Stack spacing={3}>
          <Tabs value={tab} onChange={onTabChange} variant="scrollable" allowScrollButtonsMobile>
            <Tab label="הגדרות והעלאה" />
            <Tab label="לוח תכנון" />
            <Tab label="חופשים" />
            <Tab label="סידור עובד" />
            <Tab label="דשבורד עובדים" />
          </Tabs>
          {children}
        </Stack>
      </Container>
    </Box>
  );
}
