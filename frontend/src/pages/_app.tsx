import '@/styles/globals.css';
import type { AppProps } from 'next/app';
import { useRouter } from 'next/router';
import Layout from '@/components/Layout';
import AdminShell from '@/components/admin/AdminShell';
import { AuthProvider } from '@/contexts/AuthContext';
import { PermissionsProvider } from '@/contexts/PermissionsContext';
import ProtectedRoute from '@/components/ProtectedRoute';

const publicPages = ['/login', '/register'];

export default function App({ Component, pageProps }: AppProps) {
  const router = useRouter();
  const isPublicPage = publicPages.includes(router.pathname);
  const isAdminPage = router.pathname.startsWith('/admin');

  if (isPublicPage) {
    return (
      <AuthProvider>
        <Component {...pageProps} />
      </AuthProvider>
    );
  }

  if (isAdminPage) {
    return (
      <AuthProvider>
        <PermissionsProvider>
          <ProtectedRoute>
            <AdminShell>
              <Component {...pageProps} />
            </AdminShell>
          </ProtectedRoute>
        </PermissionsProvider>
      </AuthProvider>
    );
  }

  return (
    <AuthProvider>
      <PermissionsProvider>
        <ProtectedRoute>
          <Layout>
            <Component {...pageProps} />
          </Layout>
        </ProtectedRoute>
      </PermissionsProvider>
    </AuthProvider>
  );
}
