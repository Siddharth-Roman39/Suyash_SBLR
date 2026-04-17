import React from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Navbar from './Navbar';

/**
 * Root layout: Sidebar (fixed left) + Navbar (top) + scrollable page content.
 * All routes render their page via <Outlet />.
 */
export default function Layout() {
  return (
    <div className="flex h-screen bg-bgPrimary text-textPrimary overflow-hidden font-sans">
      <Sidebar />
      <div className="flex flex-col flex-1 overflow-hidden">
        <Navbar />
        <main className="flex-1 overflow-y-auto relative z-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
