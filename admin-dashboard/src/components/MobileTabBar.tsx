'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Ellipsis } from 'lucide-react';
import { TAB_BAR, findActive } from './nav-config';

interface MobileTabBarProps {
    /** True while the full-menu drawer is open. */
    menuOpen: boolean;
    onMore: () => void;
}

/**
 * iOS-style tab bar, shown on phones only (CSS hides it from 768px up).
 * Four main destinations plus "More", which opens the full menu drawer.
 */
export function MobileTabBar({ menuOpen, onMore }: MobileTabBarProps) {
    const pathname = usePathname();
    const activeSection = findActive(pathname)?.section.id;
    const onTab = TAB_BAR.some((t) => t.section === activeSection);

    return (
        <nav className="tabbar" aria-label="Main">
            {TAB_BAR.map((tab) => {
                const Icon = tab.icon;
                const active = !menuOpen && tab.section === activeSection;
                return (
                    <Link
                        key={tab.href}
                        href={tab.href}
                        className={`tabbar-item ${active ? 'is-active' : ''}`}
                        aria-current={active ? 'page' : undefined}
                    >
                        <Icon size={23} strokeWidth={active ? 2.3 : 1.9} />
                        <span>{tab.label}</span>
                    </Link>
                );
            })}
            <button
                type="button"
                onClick={onMore}
                className={`tabbar-item ${menuOpen || !onTab ? 'is-active' : ''}`}
                aria-expanded={menuOpen}
                aria-label="More pages"
            >
                <Ellipsis size={23} strokeWidth={menuOpen || !onTab ? 2.3 : 1.9} />
                <span>More</span>
            </button>
        </nav>
    );
}
