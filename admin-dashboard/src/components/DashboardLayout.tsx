'use client';

import { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { SangyaanLoader, LOADER_TOTAL_MS } from './SangyaanLoader';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { MobileTabBar } from './MobileTabBar';
import { AuthProvider, useAuth } from '@/lib/auth';
import { patchGlobalFetch } from '@/lib/api-client';
import { SIDEBAR_WIDTH, SIDEBAR_WIDTH_COLLAPSED } from './nav-config';

interface DashboardLayoutProps {
    children: React.ReactNode;
}

function DashboardContent({ children }: DashboardLayoutProps) {
    const { user, isLoading } = useAuth();
    // The loader holds for LOADER_TOTAL_MS on every full page load (open /
    // refresh). In-app navigation never remounts this layout, so it won't
    // replay when moving between pages.
    const [introDone, setIntroDone] = useState(false);

    useEffect(() => {
        const t = window.setTimeout(() => setIntroDone(true), LOADER_TOTAL_MS);
        return () => window.clearTimeout(t);
    }, []);
    const pathname = usePathname();
    const router = useRouter();
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
    const [isMobile, setIsMobile] = useState(false);

    // Patch global fetch to auto-attach auth tokens on /api/* calls
    useEffect(() => {
        patchGlobalFetch();
    }, []);

    const isLoginPage = pathname === '/login';
    // The story page is a full-screen experience: no sidebar or top bar
    const isFullscreenPage = pathname === '/story';

    useEffect(() => {
        const checkMobile = () => {
            setIsMobile(window.innerWidth < 1024);
            if (window.innerWidth < 1024) {
                setSidebarCollapsed(true);
            }
        };

        checkMobile();
        window.addEventListener('resize', checkMobile);
        return () => window.removeEventListener('resize', checkMobile);
    }, []);

    // On phones the sidebar is an overlay drawer — close it after navigating
    useEffect(() => {
        if (isMobile) setSidebarCollapsed(true);
    }, [pathname, isMobile]);

    // Lock background scrolling while the drawer is open on a phone
    useEffect(() => {
        if (isMobile && !sidebarCollapsed) {
            const previous = document.body.style.overflow;
            document.body.style.overflow = 'hidden';
            return () => { document.body.style.overflow = previous; };
        }
    }, [isMobile, sidebarCollapsed]);

    useEffect(() => {
        if (!isLoading && !user && !isLoginPage) {
            router.push('/login');
        }
    }, [user, isLoading, isLoginPage, router]);

    const toggleSidebar = () => {
        setSidebarCollapsed(prev => !prev);
    };

    const showLoader = isLoading || !introDone;

    // The loader sits on top and fades out over whatever is ready underneath
    const loader = (
        <AnimatePresence>
            {showLoader && <SangyaanLoader key="sangyaan-loader" />}
        </AnimatePresence>
    );

    // App shell (sidebar + top bar + page) for a signed-in admin.
    // Header height, safe areas and page padding come from globals.css
    // (.app-main / .app-content) so phones and desktops share one source.
    const shell = (
        <div className="min-h-screen bg-[var(--background)]">
            {/* Dim the page while the menu drawer is open on a phone/tablet */}
            {isMobile && !sidebarCollapsed && (
                <div className="app-backdrop" onClick={() => setSidebarCollapsed(true)} aria-hidden />
            )}
            <Sidebar collapsed={sidebarCollapsed} onToggle={toggleSidebar} />
            <Header sidebarCollapsed={sidebarCollapsed} onMenuClick={toggleSidebar} />

            <motion.main
                initial={false}
                animate={{
                    marginLeft: isMobile ? 0 : (sidebarCollapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH),
                }}
                transition={{ duration: 0.35, ease: [0.32, 0.72, 0, 1] }}
                className="app-main"
            >
                <div className="app-content">
                    {children}
                </div>
            </motion.main>

            {/* Phones: iOS tab bar (hidden by CSS from 768px up) */}
            <MobileTabBar menuOpen={isMobile && !sidebarCollapsed} onMore={toggleSidebar} />
        </div>
    );

    // The loader keeps the same place in the tree in every state, so it is
    // never remounted (and its rolling text never restarts) as auth settles.
    let content: React.ReactNode = null;
    if (isLoading) {
        content = null;                 // still checking who is signed in
    } else if (isLoginPage) {
        content = children;             // login renders without sidebar/header
    } else if (user) {
        content = isFullscreenPage ? children : shell;
    }                                   // else: not signed in, redirecting to /login

    return (
        <>
            {loader}
            {content}
        </>
    );
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
    return (
        <AuthProvider>
            <DashboardContent>{children}</DashboardContent>
        </AuthProvider>
    );
}
