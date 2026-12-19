'use client';

import { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { auth } from '@/lib/auth';
import {
  LayoutDashboard,
  Users,
  Store,
  Package,
  Truck,
  ClipboardList,
  BarChart3,
  History,
  Settings,
  FileSpreadsheet,
  ChevronDown,
  Menu,
  X,
} from 'lucide-react';

// Navigation ONLY - the logo, portal title, notifications, profile menu and
// logout all live in the global Navbar's "dashboard" bar (Navbar.tsx,
// isDashboardPage branch) — this sidebar used to duplicate that branding
// with its own logo header + bottom user-avatar block, which is why it's
// gone from here now. Keeping it in exactly one place.
const navItems = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard, path: '/admin/dashboard' },
  { id: 'applications', label: 'Applications', icon: ClipboardList, path: '/admin/applications' },
  { id: 'users', label: 'Users', icon: Users, path: '/admin/users' },
  { id: 'restaurants', label: 'Restaurants', icon: Store, path: '/admin/restaurants' },
  { id: 'orders', label: 'Orders', icon: Package, path: '/admin/orders' },
  { id: 'delivery-agents', label: 'Delivery Agents', icon: Truck, path: '/admin/delivery-agents' },
  { id: 'analytics', label: 'Analytics', icon: BarChart3, path: '/admin/analytics' },
  { id: 'activity', label: 'Activity Logs', icon: History, path: '/admin/activity' },
  { id: 'settings', label: 'Settings', icon: Settings, path: '/admin/settings' },
];

const reportSubItems = [
  { id: 'orders', label: 'Orders Report', icon: Package, path: '/admin/reports/orders' },
  { id: 'analytics', label: 'Revenue & Analytics', icon: BarChart3, path: '/admin/reports/analytics' },
  { id: 'users', label: 'Users Report', icon: Users, path: '/admin/reports/users' },
  { id: 'restaurants', label: 'Restaurants Report', icon: Store, path: '/admin/reports/restaurants' },
  { id: 'delivery-agents', label: 'Delivery Agents', icon: Truck, path: '/admin/reports/delivery-agents' },
  { id: 'applications', label: 'Applications', icon: ClipboardList, path: '/admin/reports/applications' },
];

// Height of the global dashboard Navbar (Navbar.tsx uses h-16 = 4rem in its
// isDashboardPage branch). The sidebar and its mobile toggle are offset by
// this so they sit below it instead of overlapping it.
const NAVBAR_HEIGHT = '4rem';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<any>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(
    () => pathname?.startsWith('/admin/reports') ?? false,
  );

  useEffect(() => {
    const syncSidebar = () => setSidebarOpen(window.innerWidth >= 1024);
    syncSidebar();
    window.addEventListener('resize', syncSidebar);
    return () => window.removeEventListener('resize', syncSidebar);
  }, []);

  const closeOnMobile = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  };

  useEffect(() => {
    const currentUser = auth.getCurrentUser();
    if (!currentUser || currentUser.role !== 'admin') {
      router.push('/');
      return;
    }
    setUser(currentUser);
  }, [router]);

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-orange-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Mobile Sidebar Toggle — offset below the Navbar instead of top-4,
          which used to sit inside the Navbar's own header band */}
      <button
        onClick={() => setSidebarOpen(!sidebarOpen)}
        style={{ top: `calc(${NAVBAR_HEIGHT} + 1rem)` }}
        className="lg:hidden fixed left-4 z-40 p-2.5 bg-white rounded-xl shadow-md shadow-black/5 border border-gray-100 active:scale-95 transition-transform"
        aria-label={sidebarOpen ? 'Close menu' : 'Open menu'}
      >
        {sidebarOpen ? <X className="w-5 h-5 text-gray-700" /> : <Menu className="w-5 h-5 text-gray-700" />}
      </button>

      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden fixed inset-0 bg-black/30 backdrop-blur-[1px] z-20"
          aria-hidden="true"
        />
      )}

      {/* Sidebar - Navigation ONLY. Starts below the global Navbar
          (top: NAVBAR_HEIGHT, not top-0) so it no longer overlaps it. */}
      <aside
        style={{ top: NAVBAR_HEIGHT, height: `calc(100vh - ${NAVBAR_HEIGHT})` }}
        className={`fixed left-0 bg-white border-r border-gray-100 z-30 transition-[width] duration-300 ease-out flex flex-col ${
          sidebarOpen ? 'w-64' : 'w-0 lg:w-20'
        } overflow-hidden`}
      >
        <nav className="p-3 space-y-0.5 flex-1 overflow-y-auto">
          {sidebarOpen && (
            <p className="px-3 pt-3 pb-1 text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
              Menu
            </p>
          )}
          {navItems.map((item) => {
            const isActive = pathname === item.path;
            return (
              <Link
                key={item.id}
                href={item.path}
                onClick={closeOnMobile}
                className={`group relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-150 ${
                  isActive
                    ? 'bg-orange-50 text-orange-600'
                    : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
                }`}
              >
                {isActive && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-orange-500" />
                )}
                <span
                  className={`flex items-center justify-center w-9 h-9 rounded-lg shrink-0 transition-colors ${
                    isActive ? 'bg-orange-500 text-white shadow-sm shadow-orange-200' : 'bg-gray-100 text-gray-500 group-hover:bg-white group-hover:text-gray-700'
                  }`}
                >
                  <item.icon className="w-4.5 h-4.5" />
                </span>
                {sidebarOpen && (
                  <span className="flex-1 text-left text-sm font-medium truncate">
                    {item.label}
                  </span>
                )}
              </Link>
            );
          })}

          {/* Expandable Reports Sub-Menu */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setReportsOpen((prev) => !prev)}
              className={`group relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-150 ${
                pathname?.startsWith('/admin/reports')
                  ? 'bg-orange-50 text-orange-600'
                  : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
              }`}
            >
              <span
                className={`flex items-center justify-center w-9 h-9 rounded-lg shrink-0 transition-colors ${
                  pathname?.startsWith('/admin/reports')
                    ? 'bg-orange-500 text-white shadow-sm shadow-orange-200'
                    : 'bg-gray-100 text-gray-500 group-hover:bg-white group-hover:text-gray-700'
                }`}
              >
                <FileSpreadsheet className="w-4.5 h-4.5" />
              </span>
              {sidebarOpen && (
                <>
                  <span className="flex-1 text-left text-sm font-medium truncate">
                    Reports
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${
                      reportsOpen ? 'rotate-180' : ''
                    }`}
                  />
                </>
              )}
            </button>
            {sidebarOpen && reportsOpen && (
              <div className="mt-1 ml-6 pl-3 border-l border-gray-200 space-y-0.5">
                {reportSubItems.map((sub) => {
                  const subActive = pathname === sub.path;
                  return (
                    <Link
                      key={sub.id}
                      href={sub.path}
                      onClick={closeOnMobile}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                        subActive
                          ? 'bg-orange-50 text-orange-600 font-semibold'
                          : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
                      }`}
                    >
                      <sub.icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{sub.label}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </nav>
      </aside>

      {/* Main Content */}
      <main
        className={`transition-[margin] duration-300 ease-out min-h-screen ${
          sidebarOpen ? 'lg:ml-64' : 'lg:ml-20'
        }`}
      >
        <div className="p-4 pt-16 sm:p-6 sm:pt-16 lg:pt-6">{children}</div>
      </main>
    </div>
  );
}