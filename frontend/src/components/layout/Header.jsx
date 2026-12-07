import React from 'react';
import { Menu, Plus, LogOut, PanelLeftOpen } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function Header({
  onMenuClick,
  onNewOrderClick,
  title,
  subtitle,
  isSidebarCollapsed = false,
  onShowSidebar,
}) {
  const { user, isAdmin, logout } = useAuth();

  const getInitials = (name) => {
    if (!name) return 'DS';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-ups-gray-border px-4 sm:px-6 py-3.5 shadow-sm">
      <div className="flex items-center justify-between gap-4">
        {/* Left: Mobile Toggle, Desktop Revert Sidebar Toggle & Page Title */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onMenuClick}
            className="lg:hidden p-2 rounded-lg text-ups-text-muted hover:text-ups-brown hover:bg-ups-gray-hover transition-colors"
            aria-label="Open sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>
          {isSidebarCollapsed && onShowSidebar && (
            <button
              type="button"
              onClick={onShowSidebar}
              title="Show sidebar"
              aria-label="Show sidebar"
              className="hidden lg:inline-flex p-2 rounded-lg border border-ups-gray-border text-ups-brown bg-ups-gray-bg hover:bg-ups-gold/20 transition-colors"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-ups-brown leading-tight">
              {title || 'Dashboard'}
            </h1>
            {subtitle && (
              <p className="text-xs text-ups-text-muted hidden sm:block mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {/* Right: Actions and User Status */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* New Delivery Order CTA */}
          {onNewOrderClick && (
            <button
              type="button"
              onClick={onNewOrderClick}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-ups-gold hover:bg-ups-gold-hover text-ups-brown font-semibold text-xs sm:text-sm shadow-sm transition-all duration-150 active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden xs:inline">New Order</span>
              <span className="xs:hidden">New</span>
            </button>
          )}

          {/* User profile avatar & Logout */}
          <div className="flex items-center gap-2.5 pl-2 sm:pl-3 border-l border-ups-gray-border">
            {user?.pictureUrl ? (
              <img
                src={user.pictureUrl}
                alt={user.name || 'User'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-ups-gold"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-ups-brown text-ups-gold font-bold text-xs flex items-center justify-center border border-ups-gold">
                {getInitials(user?.name)}
              </div>
            )}
            <div className="hidden md:flex flex-col">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-ups-text-dark leading-tight">
                  {user?.name || 'Dispatcher'}
                </span>
                <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wide ${
                  isAdmin
                    ? 'bg-ups-brown text-ups-gold'
                    : 'bg-amber-100 text-ups-brown'
                }`}>
                  {isAdmin ? 'Admin' : 'Dispatcher'}
                </span>
              </div>
              <span className="text-[10px] text-ups-text-muted">
                {user?.authProvider === 'GOOGLE' ? 'Google Account' : 'Operations Center'}
              </span>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Sign Out"
              aria-label="Sign Out"
              className="p-1.5 rounded-lg text-ups-text-muted hover:text-red-600 hover:bg-red-50 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
